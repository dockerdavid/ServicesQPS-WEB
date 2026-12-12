<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
    Breadcrumb, Button, Card, Column, DataTable, Message, ProgressBar, Skeleton,
    Tab, TabList, TabPanel, TabPanels, Tabs, Tag, useToast,
} from 'primevue';
import ApplicationStatusTag from './components/ApplicationStatusTag.vue';
import RevealValue from './components/RevealValue.vue';
import SecureFileViewer from './components/SecureFileViewer.vue';
import AndroidAccess from './components/AndroidAccess.vue';
import ApproveDialog from './components/ApproveDialog.vue';
import RejectDialog from './components/RejectDialog.vue';
import RequestChangesDialog from './components/RequestChangesDialog.vue';
import { OnboardingAdminServices, saveBlob } from './onboarding-admin.services';
import { LegalAdminServices } from './legal-admin.services';
import { computeChecks, computeDuplicateCheck, type CheckResult } from './onboarding-checks';
import {
    FILE_KIND_LABELS, FILE_KIND_ORDER, LANG_LABELS, REVIEW_SLA_HOURS, REVIEWABLE_STEPS, SLA_STATUSES, STEP_LABELS,
    applicantContact, applicantName, formatAge, formatBytes, formatDateTime, isOverSla, progressOf, signatureFileName,
} from './onboarding.constants';
import { W9_CODE, type AdminApplicationDetail, type ApplicationFile, type AuditEntry, type LegalSignature, type RevealField, type StepKey } from './onboarding.types';
import { apiServicesQps } from '../../api/api';
import { useOnboardingRole } from './useOnboardingRole';
import { useOnboardingBadgeStore } from '../../store/onboarding-badge.store';
import { getApiErrorMessage } from '../../utils/api-error-message';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const badge = useOnboardingBadgeStore();
const { isReadOnly, canManage } = useOnboardingRole();

const id = computed(() => String(route.params.id));
const app = ref<AdminApplicationDetail | null>(null);
const loading = ref(true);
const loadError = ref('');
const actionBusy = ref(false);

const name = computed(() => (app.value ? applicantName(app.value) : ''));
const contact = computed(() => (app.value ? applicantContact(app.value) : { email: '', phone: '' }));

/* ---------- carga ---------- */
const load = async () => {
    loading.value = true;
    loadError.value = '';
    try {
        app.value = await OnboardingAdminServices.getApplication(id.value);
        runChecks();
        loadAvatar();
        loadSignatures();
        if (activeTab.value === 'audit') loadAudit();
    } catch (e) {
        loadError.value = getApiErrorMessage(e, 'No se pudo cargar la solicitud.');
    } finally {
        loading.value = false;
    }
};

onMounted(load);
watch(id, load);

/* ---------- acciones ---------- */
const status = computed(() => app.value?.status);
const canStart = computed(() => status.value === 'submitted');
const canDecide = computed(() => status.value === 'submitted' || status.value === 'in_review');
const canReject = computed(() => canDecide.value || status.value === 'needs_changes');
/** Mientras espera correcciones del aspirante se pueden agregar o ajustar más. */
const canRequestChanges = computed(() => canDecide.value || status.value === 'needs_changes');

const approveOpen = ref(false);
const rejectOpen = ref(false);
const changesOpen = ref(false);

const afterAction = async (pending: boolean, message?: string) => {
    if (!pending && message) toast.add({ severity: 'success', summary: message, life: 3500 });
    badge.refresh();
    await load();
};

const startReview = async () => {
    actionBusy.value = true;
    try {
        const res = await OnboardingAdminServices.startReview(id.value);
        await afterAction(res.pending, 'Revisión iniciada');
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo iniciar la revisión', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        actionBusy.value = false;
    }
};

/** Pasos con chequeos en rojo: se sugieren al pedir correcciones. */
const suggestedSteps = computed<StepKey[]>(() => {
    const map: Record<string, StepKey> = { id_expiry: 'identity', age: 'identity', bank_name: 'banking', w9_name: 'w9', w9_tin: 'w9', permit: 'work_permit' };
    return [...new Set(checks.value.filter((c) => c.level === 'error' && map[c.key]).map((c) => map[c.key]))];
});

/* ---------- foto de perfil (cabecera) ---------- */
const avatarUrl = ref<string | null>(null);
const loadAvatar = async () => {
    const photo = app.value?.files.find((f) => f.kind === 'profile_photo');
    if (!photo || avatarUrl.value) return;
    try {
        const blob = await OnboardingAdminServices.getFile(photo.fileId);
        if (/^image\//.test(blob.type)) avatarUrl.value = URL.createObjectURL(blob);
    } catch {
        avatarUrl.value = null;
    }
};
onBeforeUnmount(() => avatarUrl.value && URL.revokeObjectURL(avatarUrl.value));

/* ---------- galería ---------- */
const galleryFiles = computed<ApplicationFile[]>(() =>
    [...(app.value?.files ?? [])].sort((a, b) => FILE_KIND_ORDER.indexOf(a.kind) - FILE_KIND_ORDER.indexOf(b.kind)),
);
const viewerOpen = ref(false);
const viewerIndex = ref(0);
/** Solo los archivos que este rol puede ver (rol 9 no ve SSN/banco). */
const viewableFiles = computed(() => galleryFiles.value.filter((f) => !f.restricted));
const openFile = (file: ApplicationFile) => {
    if (file.restricted) return;
    viewerIndex.value = viewableFiles.value.findIndex((f) => f.fileId === file.fileId);
    viewerOpen.value = true;
};
const missingKinds = computed(() => {
    const has = new Set(galleryFiles.value.map((f) => f.kind));
    const idType = app.value?.steps.identity?.data?.idType;
    const permit = app.value?.steps.work_permit?.data?.needsWorkPermit === true;
    return FILE_KIND_ORDER.filter((k) => {
        if (has.has(k)) return false;
        if (k === 'id_back') return idType !== 'passport';
        if (k === 'work_permit') return Boolean(permit);
        return k === 'profile_photo' || k === 'id_front';
    });
});

/* ---------- documentos firmados ---------- */
const signatures = ref<LegalSignature[]>([]);
const signaturesLoading = ref(false);
const loadSignatures = async () => {
    signaturesLoading.value = true;
    try {
        signatures.value = await LegalAdminServices.listSignatures({ applicationId: id.value });
    } catch {
        signatures.value = [];
    } finally {
        signaturesLoading.value = false;
    }
};
/** Firma vigente de cada documento (la más reciente) y las anteriores como histórico. */
const consentSignature = computed(() => signatures.value.find((s) => s.code !== W9_CODE && String(s.id) === String(app.value?.consent.signatureId)) ?? signatures.value.find((s) => s.code !== W9_CODE));
const w9Signature = computed(() => signatures.value.find((s) => s.code === W9_CODE && String(s.id) === String(app.value?.w9.documentId)) ?? signatures.value.find((s) => s.code === W9_CODE));
const olderSignatures = computed(() => signatures.value.filter((s) => s.id !== consentSignature.value?.id && s.id !== w9Signature.value?.id));
const downloading = ref<string | null>(null);
const downloadSignature = async (sig?: LegalSignature) => {
    if (!sig) return;
    downloading.value = sig.id;
    try {
        const blob = await LegalAdminServices.getSignaturePdf(sig.id);
        saveBlob(blob, signatureFileName(sig));
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo descargar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        downloading.value = null;
    }
};

/* ---------- chequeos automáticos ---------- */
const checks = ref<CheckResult[]>([]);
const dupCheck = ref<CheckResult | null>(null);
const runChecks = async () => {
    if (!app.value) return;
    checks.value = computeChecks(app.value);
    dupCheck.value = { key: 'duplicates', label: 'Teléfono / email ya registrados', level: 'info', detail: 'Buscando…' };
    try {
        dupCheck.value = await computeDuplicateCheck(app.value, OnboardingAdminServices.findUsersMatching);
    } catch {
        dupCheck.value = { key: 'duplicates', label: 'Teléfono / email ya registrados', level: 'info', detail: 'No se pudo consultar.' };
    }
};
const allChecks = computed(() => (dupCheck.value ? [...checks.value, dupCheck.value] : checks.value));
const checkSummary = computed(() => ({
    error: allChecks.value.filter((c) => c.level === 'error').length,
    warn: allChecks.value.filter((c) => c.level === 'warn').length,
}));
const CHECK_ICON: Record<string, string> = { ok: 'pi pi-check-circle', warn: 'pi pi-exclamation-triangle', error: 'pi pi-times-circle', info: 'pi pi-info-circle' };

/* ---------- datos por paso ---------- */
const DATA_STEPS: StepKey[] = ['account', 'identity', 'ssn', 'work_permit', 'banking', 'w9'];

const FIELD_LABELS: Record<string, string> = {
    firstName: 'Nombre(s)', lastName: 'Apellido(s)', email: 'Email', phone: 'Teléfono (verificado por SMS)',
    idType: 'Tipo de ID', issuingState: 'Estado emisor', issuingCountry: 'País emisor', idExpiration: 'Vencimiento',
    dateOfBirthSet: 'Fecha de nacimiento', address: 'Dirección',
    taxIdType: 'Tipo', taxIdConfirmed: 'Confirmado dos veces',
    needsWorkPermit: '¿Requiere permiso?', permitType: 'Tipo de permiso', permitTypeOther: 'Tipo (otro)',
    permitNumberLast4: 'Número de permiso', permitExpiration: 'Vencimiento del permiso',
    bankName: 'Banco', accountHolderName: 'Titular (como aparece en la cuenta)', accountType: 'Tipo de cuenta',
    accountNumberConfirmed: 'Cuenta confirmada dos veces',
    name: 'Línea 1 · Nombre', businessName: 'Línea 2 · Negocio', taxClassification: 'Clasificación fiscal',
    llcClassification: 'Clasificación LLC', otherClassification: 'Clasificación (otra)', foreignPartners: 'Línea 3b · Socios extranjeros',
    exemptPayeeCode: 'Código de exención', fatcaCode: 'Código FATCA',
    tinType: 'Tipo de TIN', tinLast4: 'TIN', tinPrefilled: 'TIN tomado del paso SSN',
};

const VALUE_LABELS: Record<string, string> = {
    driver_license: 'Licencia de conducir', state_id: 'State ID', passport: 'Pasaporte',
    checking: 'Checking', savings: 'Savings', ead: 'EAD (Employment Authorization Document)', other: 'Otro',
    individual: 'Individual / sole proprietor', c_corporation: 'C corporation', s_corporation: 'S corporation',
    partnership: 'Partnership', trust_estate: 'Trust / estate', llc: 'LLC',
};
const LLC_LABELS: Record<string, string> = { C: 'C corporation', S: 'S corporation', P: 'Partnership' };

/** Campos que se pintan aparte (enmascarados con "Revelar") o que no aportan. */
const HIDDEN_FIELDS = new Set(['idNumberLast4', 'ssnLast4', 'routingLast4', 'accountLast4']);

const formatValue = (key: string, value: any): string => {
    if (key === 'dateOfBirthSet') {
        const age = app.value?.identityChecks?.age;
        if (!value) return '—';
        return age !== null && age !== undefined ? `Registrada (cifrada) · ${age} años` : 'Registrada (cifrada)';
    }
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (key === 'address' && typeof value === 'object') {
        return [value.street, value.apt && `Apt ${value.apt}`, value.city, [value.state, value.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—';
    }
    if (key === 'tinType' || key === 'taxIdType') return String(value).toUpperCase();
    if (key === 'llcClassification') return `${value} — ${LLC_LABELS[value] ?? ''}`;
    if (key === 'tinLast4' || key === 'permitNumberLast4') return `••••${value}`;
    if (typeof value === 'object') return JSON.stringify(value);
    return VALUE_LABELS[value] ?? String(value);
};

const stepFields = (step: StepKey) =>
    Object.entries(app.value?.steps[step]?.data ?? {})
        .filter(([key, value]) => !HIDDEN_FIELDS.has(key) && !(key === 'tinPrefilled' && !value))
        .map(([key, value]) => ({ key, label: FIELD_LABELS[key] ?? key, value: formatValue(key, value) }));

interface Sensitive { field: RevealField; label: string; masked: string }
const sensitiveFields = (step: StepKey): Sensitive[] => {
    const d = app.value?.steps[step]?.data ?? {};
    const out: Sensitive[] = [];
    if (step === 'identity' && d.idNumberLast4) out.push({ field: 'idNumber', label: 'Número de ID', masked: `••••••${d.idNumberLast4}` });
    if (step === 'ssn' && d.ssnLast4) {
        const t = String(d.taxIdType ?? 'ssn').toUpperCase();
        out.push({ field: 'ssn', label: t, masked: t === 'EIN' ? `••-•••${d.ssnLast4}` : `•••-••-${d.ssnLast4}` });
    }
    if (step === 'banking') {
        if (d.routingLast4) out.push({ field: 'routingNumber', label: 'Número de ruta (routing)', masked: `•••••${d.routingLast4}` });
        if (d.accountLast4) out.push({ field: 'accountNumber', label: 'Número de cuenta', masked: `••••••${d.accountLast4}` });
    }
    return out;
};

const changeNote = (step: StepKey) => app.value?.changeRequests?.find((c) => c.step === step)?.note;
const stepState = (step: StepKey) => {
    const s = app.value?.steps[step];
    if (step === 'work_permit' && s?.data?.needsWorkPermit === false) return 'na';
    return s?.complete ? 'done' : 'pending';
};
const stepFiles = (step: StepKey) => {
    const kinds: Record<string, string[]> = { photo: ['profile_photo'], identity: ['id_front', 'id_back'], ssn: ['ssn_card'], work_permit: ['work_permit'], banking: ['bank_proof'] };
    return galleryFiles.value.filter((f) => (kinds[step] ?? []).includes(f.kind));
};

const scrollToStep = (step: StepKey) => {
    document.getElementById(`step-${step}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/* ---------- audit ---------- */
const activeTab = ref<'review' | 'audit'>('review');
const audit = ref<AuditEntry[]>([]);
const auditLoading = ref(false);
const loadAudit = async () => {
    auditLoading.value = true;
    try {
        audit.value = await OnboardingAdminServices.getAudit(id.value);
        void resolveActors(audit.value);
    } catch {
        audit.value = [];
    } finally {
        auditLoading.value = false;
    }
};
watch(activeTab, (tab) => tab === 'audit' && loadAudit());

const AUDIT_LABELS: Record<string, string> = {
    application_created: 'Solicitud creada (teléfono verificado)', applicant_login: 'Ingreso del aspirante (código SMS)',
    step_saved: 'Paso guardado', file_uploaded: 'Archivo subido', file_deleted: 'Archivo eliminado',
    submitted: 'Enviada por el aspirante', resubmitted: 'Reenviada con correcciones', withdrawn: 'Retirada por el aspirante',
    start_review: 'Revisión iniciada', reveal: 'Dato sensible revelado', file_viewed: 'Archivo visto/descargado',
    approved: 'Aprobada', android_pending: 'Marcada como Android', android_added: 'Agregada a Google Play, link enviado', rejected: 'Rechazada', deleted: 'Eliminada por un admin', changes_requested: 'Correcciones pedidas', purged: 'Datos sensibles purgados (retención)',
};
const REVEAL_LABELS: Record<string, string> = { ssn: 'SSN / TIN', accountNumber: 'Número de cuenta', routingNumber: 'Routing', idNumber: 'Número de ID' };
const STATUS_ES: Record<string, string> = { draft: 'borrador', rejected: 'rechazada', withdrawn: 'retirada' };

/** Nombres de los admins que aparecen en el log (se consultan una vez). */
const actorNames = ref<Record<string, string>>({});
const resolveActors = async (entries: AuditEntry[]) => {
    const ids = [...new Set(entries.filter((e) => e.actorType === 'admin' && e.actorUserId).map((e) => String(e.actorUserId)))].filter((uid) => !actorNames.value[uid]);
    await Promise.all(ids.map(async (uid) => {
        try {
            const { data } = await apiServicesQps.get(`/users/${uid}`);
            actorNames.value = { ...actorNames.value, [uid]: data?.name ?? `Usuario #${uid}` };
        } catch {
            actorNames.value = { ...actorNames.value, [uid]: `Usuario #${uid}` };
        }
    }));
};
const actorLabel = (e: AuditEntry) => {
    if (e.actorType === 'applicant') return 'Aspirante';
    if (e.actorType === 'system') return 'Sistema';
    return e.actorUserId ? actorNames.value[String(e.actorUserId)] ?? `Usuario #${e.actorUserId}` : 'Admin';
};
const auditDetail = (e: AuditEntry) => {
    const d = e.detail ?? {};
    switch (e.action) {
        case 'reveal': return `${REVEAL_LABELS[d.field] ?? d.field ?? '—'} · motivo: ${d.reason ?? '—'}${d.found === false ? ' · (sin dato)' : ''}`;
        case 'step_saved': return `${STEP_LABELS[d.step as StepKey] ?? d.step ?? ''}${d.complete ? ' · completo' : ' · incompleto'}`;
        case 'file_uploaded': return `${FILE_KIND_LABELS[d.kind as keyof typeof FILE_KIND_LABELS] ?? d.kind ?? ''}${d.size ? ` · ${formatBytes(d.size)}` : ''}`;
        case 'file_deleted': case 'file_viewed': return FILE_KIND_LABELS[d.kind as keyof typeof FILE_KIND_LABELS] ?? d.kind ?? '—';
        case 'approved': return `Usuario ${d.username ?? ''}${d.userId ? ` (#${d.userId})` : ''}`;
        case 'rejected': return `Motivo: ${d.reason ?? '—'}`;
        case 'changes_requested': return (d.changeRequests ?? []).map((c: { step: StepKey; note: string }) => `${STEP_LABELS[c.step] ?? c.step}: ${c.note}`).join(' · ') || '—';
        case 'purged': return `Estado previo: ${STATUS_ES[d.previousStatus] ?? d.previousStatus ?? '—'} · ${d.files ?? 0} archivo(s)`;
        default: return Object.keys(d).length ? Object.entries(d).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ') : '—';
    }
};

const breadcrumb = computed(() => [
    { label: 'Registros', route: { name: 'registros-default' } },
    { label: name.value || 'Detalle' },
]);
</script>

<template>
    <div class="py-6 flex flex-col gap-3">
        <Breadcrumb :model="breadcrumb">
            <template #item="{ item }">
                <router-link v-if="item.route" :to="item.route" class="text-[var(--ink-700)] hover:underline">{{ item.label }}</router-link>
                <span v-else>{{ item.label }}</span>
            </template>
        </Breadcrumb>
    </div>

    <div v-if="loading && !app" class="flex flex-col gap-3">
        <Skeleton height="7rem" />
        <Skeleton height="20rem" />
    </div>

    <Message v-else-if="loadError" severity="error">
        {{ loadError }}
        <Button label="Volver al listado" text size="small" @click="router.push({ name: 'registros-default' })" />
    </Message>

    <template v-else-if="app">
        <!-- Cabecera -->
        <Card class="mb-4">
            <template #content>
                <div class="detail-head">
                    <div class="head-main">
                        <button type="button" class="avatar" :aria-label="`Ver foto de perfil de ${name}`"
                            @click="galleryFiles.find((f) => f.kind === 'profile_photo') && openFile(galleryFiles.find((f) => f.kind === 'profile_photo')!)">
                            <img v-if="avatarUrl" :src="avatarUrl" alt="" />
                            <span v-else>{{ name.split(' ').map((p) => p[0]).slice(0, 2).join('') }}</span>
                        </button>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h1 class="text-2xl font-semibold m-0 page-title">{{ name }}</h1>
                                <ApplicationStatusTag :status="app.status" />
                                <Tag :value="LANG_LABELS[app.language] ?? app.language" severity="secondary" />
                            </div>
                            <div class="text-sm text-gray-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                                <span><i class="pi pi-phone text-xs" /> {{ contact.phone || '—' }}</span>
                                <span><i class="pi pi-envelope text-xs" /> {{ contact.email || '—' }}</span>
                                <span>Enviada: {{ formatDateTime(app.submittedAt) }}</span>
                                <span v-if="app.submittedAt && SLA_STATUSES.includes(app.status)" :class="{ 'sla-late': isOverSla(app.status, app.submittedAt) }">
                                    Espera: {{ formatAge(app.submittedAt) }}
                                    <template v-if="isOverSla(app.status, app.submittedAt)">(pasó el SLA de {{ REVIEW_SLA_HOURS }} h)</template>
                                </span>
                            </div>
                            <div class="flex items-center gap-2 mt-2">
                                <ProgressBar :value="progressOf(app)" :show-value="false" style="height: 6px; width: 10rem" />
                                <span class="text-xs text-gray-500">{{ progressOf(app) }}% completo</span>
                            </div>
                        </div>
                    </div>

                    <div v-if="canManage" class="actions">
                        <Button v-if="canStart" label="Iniciar revisión" icon="pi pi-play" :loading="actionBusy" @click="startReview" />
                        <Button v-if="canRequestChanges" :label="status === 'needs_changes' ? 'Agregar / editar correcciones' : 'Pedir correcciones'" icon="pi pi-replay" severity="contrast" outlined @click="changesOpen = true" />
                        <Button v-if="canReject" label="Rechazar" icon="pi pi-times" severity="danger" outlined @click="rejectOpen = true" />
                        <Button v-if="canDecide" label="Aprobar" icon="pi pi-check" severity="success" @click="approveOpen = true" />
                    </div>
                    <Message v-else-if="isReadOnly" severity="info" size="small" class="self-start">Solo lectura</Message>
                </div>

                <Message v-if="app.status === 'needs_changes' && app.changeRequests.length" severity="warn" class="mt-4">
                    <b>Esperando correcciones del aspirante:</b>
                    <ul class="m-0 mt-1 pl-5">
                        <li v-for="cr in app.changeRequests" :key="cr.step"><b>{{ STEP_LABELS[cr.step] }}:</b> {{ cr.note }}</li>
                    </ul>
                </Message>
                <Message v-if="app.status === 'rejected'" severity="error" class="mt-4">
                    <b>Rechazada</b> el {{ formatDateTime(app.decidedAt) }}. Motivo: {{ app.rejectionReason || '—' }}
                </Message>
                <Message v-if="app.status === 'approved'" severity="success" class="mt-4">
                    Aprobada el {{ formatDateTime(app.decidedAt) }}.
                    <router-link v-if="app.userId" :to="{ name: 'users-edit', params: { id: app.userId } }" class="underline font-semibold">Ver usuario creado</router-link>
                </Message>
                <AndroidAccess v-if="app.status === 'approved'" :app="app" :name="name" :email="contact.email || ''" :phone="contact.phone || ''"
                    :can-manage="canManage" @done="(pending, message) => afterAction(pending, message)" />
                <Message v-if="checkSummary.error > 0 && canDecide" severity="error" size="small" class="mt-4">
                    Hay {{ checkSummary.error }} chequeo(s) automático(s) en rojo. Revísalos antes de aprobar.
                </Message>
            </template>
        </Card>

        <Tabs v-model:value="activeTab">
            <TabList>
                <Tab value="review"><i class="pi pi-list-check mr-2" />Revisión</Tab>
                <Tab value="audit"><i class="pi pi-history mr-2" />Audit log</Tab>
            </TabList>
            <TabPanels class="!px-0">
                <TabPanel value="review">
                    <div class="review-grid">
                        <!-- Columna principal -->
                        <div class="flex flex-col gap-4 min-w-0">
                            <!-- Galería -->
                            <section id="step-photo" class="panel">
                                <h2 class="panel__title"><i class="pi pi-images" /> Documentos subidos</h2>
                                <div class="gallery">
                                    <template v-for="file in galleryFiles" :key="file.fileId">
                                        <div v-if="file.restricted" class="doc doc--missing" :title="'Solo el Super Admin puede ver este archivo'">
                                            <i class="pi pi-lock doc__icon" />
                                            <span class="doc__label">{{ FILE_KIND_LABELS[file.kind] }}</span>
                                            <span class="doc__meta">Restringido</span>
                                        </div>
                                        <button v-else type="button" class="doc" @click="openFile(file)">
                                            <i :class="file.mime === 'application/pdf' ? 'pi pi-file-pdf doc__icon doc__icon--pdf' : 'pi pi-image doc__icon'" />
                                            <span class="doc__label">{{ FILE_KIND_LABELS[file.kind] }}</span>
                                            <span class="doc__meta">{{ file.mime === 'application/pdf' ? 'PDF · solo descarga' : 'Imagen' }} · {{ formatBytes(file.size) }}</span>
                                        </button>
                                    </template>
                                    <div v-for="kind in missingKinds" :key="kind" class="doc doc--missing">
                                        <i class="pi pi-ban doc__icon" />
                                        <span class="doc__label">{{ FILE_KIND_LABELS[kind] }}</span>
                                        <span class="doc__meta">Falta</span>
                                    </div>
                                </div>
                                <p class="text-xs text-gray-500 mt-2 mb-0">Cada vista o descarga queda en el audit log.</p>
                            </section>

                            <!-- Datos por paso -->
                            <section v-for="step in DATA_STEPS" :id="`step-${step}`" :key="step" class="panel"
                                :class="{ 'panel--flag': changeNote(step) }">
                                <h2 class="panel__title">
                                    <i :class="stepState(step) === 'done' ? 'pi pi-check-circle text-green-600' : stepState(step) === 'na' ? 'pi pi-minus-circle text-gray-400' : 'pi pi-circle text-gray-400'" />
                                    {{ STEP_LABELS[step] }}
                                    <Tag v-if="stepState(step) === 'na'" value="No aplica" severity="secondary" class="ml-2" />
                                    <Tag v-else-if="stepState(step) === 'pending'" value="Incompleto" severity="warn" class="ml-2" />
                                </h2>
                                <Message v-if="changeNote(step)" severity="warn" size="small" class="mb-3">Corrección pedida: {{ changeNote(step) }}</Message>
                                <dl v-if="stepFields(step).length || sensitiveFields(step).length" class="fields">
                                    <template v-for="f in sensitiveFields(step)" :key="f.field">
                                        <dt>{{ f.label }}</dt>
                                        <dd>
                                            <RevealValue :application-id="app.id" :field="f.field" :label="f.label" :masked="f.masked" :can-reveal="canManage" />
                                        </dd>
                                    </template>
                                    <template v-for="f in stepFields(step)" :key="f.key">
                                        <dt>{{ f.label }}</dt>
                                        <dd>{{ f.value }}</dd>
                                    </template>
                                </dl>
                                <p v-else class="text-sm text-gray-500 m-0">Sin datos todavía.</p>
                                <div v-if="stepFiles(step).length" class="flex flex-wrap gap-2 mt-3">
                                    <Button v-for="file in stepFiles(step)" :key="file.fileId" :label="FILE_KIND_LABELS[file.kind]" :disabled="file.restricted"
                                        :icon="file.mime === 'application/pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" size="small" severity="secondary" outlined
                                        @click="openFile(file)" />
                                </div>
                            </section>
                        </div>

                        <!-- Lateral -->
                        <aside class="flex flex-col gap-4 aside">
                            <section class="panel">
                                <h2 class="panel__title"><i class="pi pi-list-check" /> Pasos</h2>
                                <ul class="checklist">
                                    <li v-for="step in REVIEWABLE_STEPS" :key="step">
                                        <button type="button" @click="scrollToStep(step)">
                                            <i :class="{
                                                'pi pi-check-circle text-green-600': stepState(step) === 'done',
                                                'pi pi-minus-circle text-gray-400': stepState(step) === 'na',
                                                'pi pi-circle text-gray-400': stepState(step) === 'pending',
                                            }" />
                                            <span>{{ STEP_LABELS[step] }}</span>
                                            <i v-if="changeNote(step)" class="pi pi-flag-fill text-amber-500 ml-auto" v-tooltip.left="changeNote(step)" />
                                        </button>
                                    </li>
                                </ul>
                            </section>

                            <section class="panel">
                                <h2 class="panel__title">
                                    <i class="pi pi-shield" /> Chequeos automáticos
                                    <Tag v-if="checkSummary.error" :value="`${checkSummary.error}`" severity="danger" class="ml-auto" />
                                    <Tag v-if="checkSummary.warn" :value="`${checkSummary.warn}`" severity="warn" :class="checkSummary.error ? '' : 'ml-auto'" />
                                </h2>
                                <ul class="checks">
                                    <li v-for="c in allChecks" :key="c.key" :class="`check--${c.level}`">
                                        <i :class="CHECK_ICON[c.level]" />
                                        <div>
                                            <div class="font-medium text-sm">{{ c.label }}</div>
                                            <div class="text-xs text-gray-600">{{ c.detail }}</div>
                                        </div>
                                    </li>
                                </ul>
                                <p class="text-xs text-gray-500 mt-2 mb-0">Calculados en el navegador con los datos de la solicitud. No reemplazan la revisión visual.</p>
                            </section>

                            <section id="step-consent" class="panel">
                                <h2 class="panel__title"><i class="pi pi-file-check" /> Documentos firmados</h2>
                                <div class="signed">
                                    <div>
                                        <div class="font-medium text-sm">Consentimiento QPS-LEGAL-001</div>
                                        <div class="text-xs text-gray-500">
                                            <template v-if="consentSignature">
                                                v{{ consentSignature.version }} · {{ consentSignature.language.toUpperCase() }} · {{ formatDateTime(consentSignature.signedAt) }} ·
                                                firma {{ consentSignature.method === 'typed' ? 'escrita' : 'dibujada' }}
                                            </template>
                                            <template v-else-if="app.consent.signed">v{{ app.consent.version }} · {{ formatDateTime(app.consent.signedAt) }}</template>
                                            <template v-else>Sin firmar</template>
                                        </div>
                                    </div>
                                    <Button icon="pi pi-download" text rounded :disabled="!consentSignature?.pdfUrl" :loading="!!consentSignature && downloading === consentSignature.id"
                                        aria-label="Descargar consentimiento" title="Descargar PDF" @click="downloadSignature(consentSignature)" />
                                </div>
                                <div class="signed">
                                    <div>
                                        <div class="font-medium text-sm">Formulario W-9</div>
                                        <div class="text-xs text-gray-500">
                                            <template v-if="w9Signature">
                                                {{ w9Signature.version }} · {{ formatDateTime(w9Signature.signedAt) }} · firma {{ w9Signature.method === 'typed' ? 'escrita' : 'dibujada' }}
                                            </template>
                                            <template v-else>Sin firmar</template>
                                        </div>
                                    </div>
                                    <Button icon="pi pi-download" text rounded :disabled="!w9Signature?.pdfUrl" :loading="!!w9Signature && downloading === w9Signature.id"
                                        aria-label="Descargar W-9" title="Descargar PDF" @click="downloadSignature(w9Signature)" />
                                </div>
                                <details v-if="olderSignatures.length" class="mt-2">
                                    <summary class="text-xs text-gray-600 cursor-pointer">Firmas anteriores ({{ olderSignatures.length }})</summary>
                                    <div v-for="sig in olderSignatures" :key="sig.id" class="signed">
                                        <div class="text-xs text-gray-600">{{ sig.code === W9_CODE ? 'W-9' : `${sig.code} v${sig.version}` }} · {{ formatDateTime(sig.signedAt) }}</div>
                                        <Button icon="pi pi-download" text rounded size="small" :disabled="!sig.pdfUrl" :loading="downloading === sig.id"
                                            :aria-label="`Descargar firma ${sig.id}`" @click="downloadSignature(sig)" />
                                    </div>
                                </details>
                                <p v-if="signaturesLoading && !signatures.length" class="text-xs text-gray-500 m-0">Cargando…</p>
                            </section>
                        </aside>
                    </div>
                </TabPanel>

                <TabPanel value="audit">
                    <DataTable :value="audit" :loading="auditLoading" size="small" striped-rows scrollable>
                        <template #empty>Sin registros.</template>
                        <Column header="Fecha" style="min-width: 11rem">
                            <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
                        </Column>
                        <Column header="Quién" style="min-width: 10rem">
                            <template #body="{ data }">{{ actorLabel(data) }}</template>
                        </Column>
                        <Column header="Acción" style="min-width: 12rem">
                            <template #body="{ data }">
                                <span :class="{ 'font-semibold text-amber-700': data.action === 'reveal' }">{{ AUDIT_LABELS[data.action] ?? data.action }}</span>
                            </template>
                        </Column>
                        <Column header="Detalle" style="min-width: 14rem">
                            <template #body="{ data }"><span class="text-sm">{{ auditDetail(data) }}</span></template>
                        </Column>
                        <Column header="IP" style="width: 9rem">
                            <template #body="{ data }"><code class="text-xs">{{ data.ip ?? '—' }}</code></template>
                        </Column>
                    </DataTable>
                </TabPanel>
            </TabPanels>
        </Tabs>

        <SecureFileViewer v-model:visible="viewerOpen" v-model:index="viewerIndex" :files="viewableFiles" :applicant-name="name" />
        <ApproveDialog v-model:visible="approveOpen" :application-id="app.id" :default-username="contact.email"
            :applicant-name="name" :phone="contact.phone" :language="app.language" :detected-platform="app.detectedPlatform" :browser-platform="app.browserPlatform" @approved="afterAction(false)" @pending="afterAction(true)" />
        <RejectDialog v-model:visible="rejectOpen" :application-id="app.id" :applicant-name="name"
            @done="(pending) => afterAction(pending, 'Solicitud rechazada')" />
        <RequestChangesDialog v-model:visible="changesOpen" :application-id="app.id" :initial="status === 'needs_changes' ? app.changeRequests : []"
            :suggested="suggestedSteps" @done="(pending) => afterAction(pending, 'Correcciones enviadas al aspirante')" />
    </template>
</template>

<style scoped lang="scss">
.page-title {
    font-family: "Space Grotesk", "IBM Plex Sans", sans-serif;
}

.detail-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 1rem;
}

.head-main {
    display: flex;
    align-items: center;
    gap: 1rem;
    min-width: 0;

    @media (max-width: 640px) {
        align-items: flex-start;
        gap: 0.75rem;

        .avatar { width: 3.25rem; height: 3.25rem; font-size: 1rem; }
    }
}

.avatar {
    flex: none;
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 999px;
    overflow: hidden;
    border: 3px solid #fff;
    box-shadow: 0 0 0 1px #d0d5dd;
    background: #f2f4f7;
    color: #475467;
    font-weight: 700;
    font-size: 1.3rem;
    display: grid;
    place-items: center;
    cursor: pointer;

    img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
}

.actions {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.5rem;
}

.sla-late {
    color: #b42318;
    font-weight: 700;
}

.review-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;

    @media (min-width: 1100px) {
        grid-template-columns: minmax(0, 1fr) 22rem;

        .aside {
            position: sticky;
            top: 1rem;
            align-self: start;
        }
    }
}

.panel {
    background: #fff;
    border: 1px solid #eaecf0;
    border-radius: 14px;
    padding: 1rem 1.1rem;
    scroll-margin-top: 1rem;

    &--flag {
        border-color: #fdb022;
    }
}

.panel__title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.75rem;
    font-size: 1rem;
    font-weight: 600;
}

.gallery {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 0.6rem;
}

.doc {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    padding: 0.8rem;
    border: 1px solid #eaecf0;
    border-radius: 12px;
    background: #f9fafb;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease;

    &:hover:not(.doc--missing) {
        border-color: #2563eb;
        background: #eff4ff;
    }

    &--missing {
        cursor: default;
        border-style: dashed;
        background: #fff;
        color: #98a2b3;
    }
}

.doc__icon {
    font-size: 1.4rem;
    color: #2563eb;

    &--pdf { color: #b42318; }
}

.doc--missing .doc__icon { color: #d0d5dd; }
.doc__label { font-weight: 600; font-size: 0.9rem; }
.doc__meta { font-size: 0.72rem; color: #667085; }

.fields {
    display: grid;
    grid-template-columns: minmax(9rem, 14rem) minmax(0, 1fr);
    gap: 0.45rem 1rem;
    margin: 0;

    dt {
        color: #667085;
        font-size: 0.85rem;
    }

    dd {
        margin: 0;
        font-size: 0.92rem;
        word-break: break-word;
    }

    @media (max-width: 640px) {
        grid-template-columns: 1fr;

        dd { margin-bottom: 0.4rem; }
    }
}

.checklist {
    list-style: none;
    margin: 0;
    padding: 0;

    button {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        width: 100%;
        padding: 0.4rem 0.3rem;
        border-radius: 8px;
        background: none;
        border: 0;
        text-align: left;
        cursor: pointer;
        font-size: 0.9rem;

        &:hover:not(:disabled) { background: #f2f4f7; }
        &:disabled { cursor: default; }
    }
}

.checks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    li {
        display: flex;
        gap: 0.6rem;
        padding: 0.5rem 0.6rem;
        border-radius: 10px;
        background: #f9fafb;

        > i { margin-top: 0.15rem; }
    }

    .check--ok > i { color: #079455; }
    .check--warn { background: #fffaeb; > i { color: #dc6803; } }
    .check--error { background: #fef3f2; > i { color: #d92d20; } }
    .check--info > i { color: #667085; }
}

.signed {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 0;

    & + & { border-top: 1px solid #f2f4f7; }
}
</style>
