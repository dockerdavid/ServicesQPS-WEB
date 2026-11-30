<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
    Button, Checkbox, Column, DataTable, DatePicker, Dialog, IconField, InputIcon, InputText, Message,
    SelectButton, Tab, TabList, TabPanel, TabPanels, Tabs, Tag, Textarea, ToggleSwitch, useToast,
} from 'primevue';
import BaseLayout from '../../layouts/BaseLayout.vue';
import { LegalAdminServices } from './legal-admin.services';
import { saveBlob } from './onboarding-admin.services';
import { sanitizeHtml } from './sanitize-html';
import { formatDate, formatDateTime, LANG_LABELS } from './onboarding.constants';
import { ONBOARDING_MOCK } from './onboarding.flags';
import type { Lang, LegalDocument, LegalSignature } from './onboarding.types';
import { useOnboardingRole } from './useOnboardingRole';
import { getApiErrorMessage } from '../../utils/api-error-message';

const route = useRoute();
const toast = useToast();
const { canManage, isReadOnly } = useOnboardingRole();

const tab = ref<'versions' | 'signatures'>(route.query.userId || route.query.applicationId ? 'signatures' : 'versions');

/* ---------------- versiones ---------------- */
const docs = ref<LegalDocument[]>([]);
const loadingDocs = ref(false);

const loadDocs = async () => {
    loadingDocs.value = true;
    try {
        docs.value = await LegalAdminServices.listDocuments();
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudieron cargar los documentos', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        loadingDocs.value = false;
    }
};

/** Agrupado por código; dentro, idioma y versión más nueva primero. */
const groups = computed(() => {
    const map = new Map<string, LegalDocument[]>();
    for (const d of docs.value) map.set(d.code, [...(map.get(d.code) ?? []), d]);
    return [...map.entries()].map(([code, list]) => ({
        code,
        list: [...list].sort((a, b) => a.language.localeCompare(b.language) || compareVersions(b.version, a.version)),
    }));
});

const compareVersions = (a: string, b: string) => {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (d) return d;
    }
    return 0;
};

/* vista previa */
const previewDoc = ref<LegalDocument | null>(null);
const previewHtml = computed(() => sanitizeHtml(previewDoc.value?.html ?? ''));

/* activar */
const activateDoc = ref<LegalDocument | null>(null);
const activateAck = ref(false);
const activating = ref(false);
const askActivate = (doc: LegalDocument) => {
    activateAck.value = false;
    activateDoc.value = doc;
};
const confirmActivate = async () => {
    const doc = activateDoc.value;
    if (!doc || activating.value) return;
    activating.value = true;
    try {
        const res = await LegalAdminServices.activateDocument(doc.id);
        activateDoc.value = null;
        if (!res.pending) toast.add({ severity: 'success', summary: `Versión ${doc.version} (${doc.language.toUpperCase()}) activada`, life: 4000 });
        await loadDocs();
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo activar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        activating.value = false;
    }
};

/* nueva versión */
const LANG_OPTIONS = [{ label: 'Español', value: 'es' }, { label: 'English', value: 'en' }];
const createOpen = ref(false);
const saving = ref(false);
const form = ref({ code: 'QPS-LEGAL-001', title: '', language: 'es' as Lang, version: '', effectiveDate: null as Date | null, html: '', requiresReacceptance: false });
const formError = ref('');

const activeFor = (code: string, lang: Lang) => docs.value.find((d) => d.code === code && d.language === lang && d.isActive);

const suggestVersion = (code: string, lang: Lang) => {
    const versions = docs.value.filter((d) => d.code === code && d.language === lang).map((d) => d.version).sort(compareVersions);
    const last = versions[versions.length - 1];
    if (!last) return '1.0';
    const parts = last.split('.').map(Number);
    return `${parts[0] ?? 1}.${(parts[1] ?? 0) + 1}`;
};

const openCreate = (base?: LegalDocument) => {
    const code = base?.code ?? 'QPS-LEGAL-001';
    const language = (base?.language ?? 'es') as Lang;
    const source = base ?? activeFor(code, language);
    form.value = {
        code,
        title: source?.title ?? '',
        language,
        version: suggestVersion(code, language),
        effectiveDate: null,
        html: source?.html ?? '',
        requiresReacceptance: false,
    };
    formError.value = '';
    createOpen.value = true;
};

const copyFromActive = () => {
    const active = activeFor(form.value.code, form.value.language);
    if (active) {
        form.value.html = active.html ?? '';
        form.value.title = active.title;
    }
};

const sanitizedFormHtml = computed(() => sanitizeHtml(form.value.html));
const htmlWasCleaned = computed(() => form.value.html.trim() !== '' && /<(script|iframe|object|embed|style)|\son\w+=|javascript:/i.test(form.value.html));

const duplicateVersion = computed(() =>
    docs.value.some((d) => d.code === form.value.code.trim() && d.language === form.value.language && d.version === form.value.version.trim()),
);

const formValid = computed(() =>
    form.value.code.trim() && form.value.title.trim() && /^\d+(\.\d+){0,2}$/.test(form.value.version.trim())
    && form.value.effectiveDate && sanitizedFormHtml.value.trim().length > 20 && !duplicateVersion.value,
);

const toIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const saveNew = async () => {
    if (!formValid.value || saving.value) return;
    saving.value = true;
    formError.value = '';
    try {
        const res = await LegalAdminServices.createDocument({
            code: form.value.code.trim(),
            title: form.value.title.trim(),
            language: form.value.language,
            version: form.value.version.trim(),
            effectiveDate: toIsoDate(form.value.effectiveDate!),
            html: sanitizedFormHtml.value,
            requiresReacceptance: form.value.requiresReacceptance,
        });
        createOpen.value = false;
        if (!res.pending) toast.add({ severity: 'success', summary: 'Versión creada', detail: 'Queda inactiva hasta que la actives.', life: 4000 });
        await loadDocs();
    } catch (e) {
        formError.value = getApiErrorMessage(e, 'No se pudo crear la versión.');
    } finally {
        saving.value = false;
    }
};

/* ---------------- firmas ---------------- */
const signatures = ref<LegalSignature[]>([]);
const loadingSigs = ref(false);
const filterUserId = ref(String(route.query.userId ?? ''));
const filterApplicationId = ref(String(route.query.applicationId ?? ''));
const filterText = ref('');
const downloadingSig = ref<string | null>(null);

const loadSignatures = async () => {
    loadingSigs.value = true;
    try {
        signatures.value = await LegalAdminServices.listSignatures({
            userId: filterUserId.value.trim() || undefined,
            applicationId: filterApplicationId.value.trim() || undefined,
        });
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo cargar el historial', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        loadingSigs.value = false;
    }
};

const visibleSignatures = computed(() => {
    const q = filterText.value.trim().toLowerCase();
    if (!q) return signatures.value;
    return signatures.value.filter((s) => `${s.fullName} ${s.user?.name ?? ''} ${s.code} ${s.version}`.toLowerCase().includes(q));
});

const downloadSignature = async (sig: LegalSignature) => {
    downloadingSig.value = sig.id;
    try {
        const blob = await LegalAdminServices.getSignaturePdf(sig.id);
        saveBlob(blob, `${sig.code}_v${sig.version}_${sig.language}_${sig.fullName.replace(/\s+/g, '_')}.pdf`);
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo descargar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        downloadingSig.value = null;
    }
};

watch(tab, (t) => t === 'signatures' && !signatures.value.length && loadSignatures());

onMounted(() => {
    loadDocs();
    if (tab.value === 'signatures') loadSignatures();
});

const breadcrumbRoutes = [{ label: 'Documentos legales', to: { name: 'legal-documents' } }];
</script>

<template>
    <BaseLayout :breadcrumb-routes="breadcrumbRoutes">
        <template #view-title>Documentos legales</template>

        <template #header-button>
            <div class="flex flex-wrap items-center justify-between gap-3 w-full">
                <div class="flex flex-col gap-2">
                    <Message v-if="ONBOARDING_MOCK" severity="warn" size="small">Modo simulado: datos de prueba.</Message>
                    <Message v-if="isReadOnly" severity="info" size="small">Solo lectura: crear o activar versiones lo hace un super admin.</Message>
                    <span class="text-sm text-gray-500">Cada idioma es una versión aparte. Solo una versión activa por código e idioma; es la que firman los aspirantes.</span>
                </div>
                <Button v-if="canManage" label="Nueva versión" icon="pi pi-plus" @click="openCreate()" />
            </div>
        </template>

        <template #card-content>
            <Tabs v-model:value="tab">
                <TabList>
                    <Tab value="versions"><i class="pi pi-book mr-2" />Versiones</Tab>
                    <Tab value="signatures"><i class="pi pi-pen-to-square mr-2" />Historial de firmas</Tab>
                </TabList>
                <TabPanels class="!px-0">
                    <TabPanel value="versions">
                        <p v-if="!loadingDocs && !groups.length" class="text-gray-500">No hay documentos todavía.</p>
                        <section v-for="g in groups" :key="g.code" class="mb-6">
                            <h3 class="text-lg font-semibold mb-2">{{ g.code }}</h3>
                            <DataTable :value="g.list" :loading="loadingDocs" size="small" scrollable data-key="id">
                                <Column header="Idioma" style="width: 7rem">
                                    <template #body="{ data }">{{ LANG_LABELS[data.language] ?? data.language }}</template>
                                </Column>
                                <Column header="Versión" style="width: 6rem">
                                    <template #body="{ data }"><b>{{ data.version }}</b></template>
                                </Column>
                                <Column header="Título" style="min-width: 16rem" field="title" />
                                <Column header="Vigencia" style="width: 9rem">
                                    <template #body="{ data }">{{ formatDate(data.effectiveDate) }}</template>
                                </Column>
                                <Column header="Estado" style="min-width: 12rem">
                                    <template #body="{ data }">
                                        <div class="flex flex-wrap gap-1">
                                            <Tag v-if="data.isActive" value="Activa" severity="success" />
                                            <Tag v-else value="Inactiva" severity="secondary" />
                                            <Tag v-if="data.requiresReacceptance" value="Re-aceptación" severity="danger" icon="pi pi-lock" />
                                        </div>
                                    </template>
                                </Column>
                                <Column header="" style="min-width: 15rem">
                                    <template #body="{ data }">
                                        <div class="flex flex-wrap gap-1 justify-end">
                                            <Button label="Ver" icon="pi pi-eye" size="small" text @click="previewDoc = data" />
                                            <Button v-if="canManage" label="Nueva desde esta" icon="pi pi-copy" size="small" text severity="secondary" @click="openCreate(data)" />
                                            <Button v-if="canManage && !data.isActive" label="Activar" icon="pi pi-power-off" size="small" severity="warn" outlined @click="askActivate(data)" />
                                        </div>
                                    </template>
                                </Column>
                            </DataTable>
                        </section>
                    </TabPanel>

                    <TabPanel value="signatures">
                        <div class="flex flex-wrap items-end gap-3 mb-4">
                            <div class="flex flex-col gap-1">
                                <label for="f-user" class="text-sm font-semibold">ID de usuario</label>
                                <InputText id="f-user" v-model="filterUserId" class="w-40" @keyup.enter="loadSignatures" />
                            </div>
                            <div class="flex flex-col gap-1">
                                <label for="f-app" class="text-sm font-semibold">ID de solicitud</label>
                                <InputText id="f-app" v-model="filterApplicationId" class="w-48" @keyup.enter="loadSignatures" />
                            </div>
                            <Button label="Buscar" icon="pi pi-search" :loading="loadingSigs" @click="loadSignatures" />
                            <IconField class="ml-auto">
                                <InputIcon class="pi pi-filter" />
                                <InputText v-model="filterText" placeholder="Filtrar por nombre" />
                            </IconField>
                        </div>
                        <DataTable :value="visibleSignatures" :loading="loadingSigs" size="small" paginator :rows="20" scrollable striped-rows>
                            <template #empty>Sin firmas para ese filtro.</template>
                            <Column header="Fecha (NY)" style="min-width: 11rem">
                                <template #body="{ data }">{{ formatDateTime(data.signedAt) }}</template>
                            </Column>
                            <Column header="Firmante" style="min-width: 12rem">
                                <template #body="{ data }">
                                    <div class="font-medium">{{ data.fullName }}</div>
                                    <div class="text-xs text-gray-500">
                                        <router-link v-if="data.userId" :to="{ name: 'users-edit', params: { id: data.userId } }" class="hover:underline">Usuario #{{ data.userId }}</router-link>
                                        <router-link v-else-if="data.applicationId" :to="{ name: 'registros-edit', params: { id: data.applicationId } }" class="hover:underline">Solicitud {{ data.applicationId }}</router-link>
                                    </div>
                                </template>
                            </Column>
                            <Column header="Documento" style="min-width: 10rem">
                                <template #body="{ data }">{{ data.code }} v{{ data.version }} · {{ data.language.toUpperCase() }}</template>
                            </Column>
                            <Column header="Firma" style="width: 7rem">
                                <template #body="{ data }">{{ data.method === 'typed' ? 'Escrita' : 'Dibujada' }}</template>
                            </Column>
                            <Column header="IP" style="width: 8rem">
                                <template #body="{ data }"><code class="text-xs">{{ data.ip ?? '—' }}</code></template>
                            </Column>
                            <Column header="" style="width: 8rem">
                                <template #body="{ data }">
                                    <Button label="PDF" icon="pi pi-download" size="small" text :loading="downloadingSig === data.id" @click="downloadSignature(data)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>
                </TabPanels>
            </Tabs>
        </template>
    </BaseLayout>

    <!-- Vista previa -->
    <Dialog :visible="!!previewDoc" modal :header="previewDoc ? `${previewDoc.code} v${previewDoc.version} · ${previewDoc.language.toUpperCase()}` : ''"
        class="w-[96vw] lg:w-[56rem]" @update:visible="(v: boolean) => !v && (previewDoc = null)">
        <div v-if="previewDoc" class="flex flex-col gap-2">
            <div class="text-sm text-gray-500">
                {{ previewDoc.title }} · Vigencia {{ formatDate(previewDoc.effectiveDate) }}
                <span v-if="previewDoc.sha256"> · SHA-256 <code class="text-xs break-all">{{ previewDoc.sha256 }}</code></span>
            </div>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div class="legal-preview" v-html="previewHtml" />
        </div>
    </Dialog>

    <!-- Activar -->
    <Dialog :visible="!!activateDoc" modal header="Activar versión" class="w-[95vw] sm:w-[34rem]" @update:visible="(v: boolean) => !v && (activateDoc = null)">
        <div v-if="activateDoc" class="flex flex-col gap-3">
            <p class="m-0">
                Vas a activar <b>{{ activateDoc.code }} v{{ activateDoc.version }}</b> en <b>{{ LANG_LABELS[activateDoc.language] }}</b>.
                Reemplaza a la versión activa de ese idioma; los nuevos aspirantes firmarán esta.
            </p>
            <Message v-if="activateDoc.requiresReacceptance" severity="error" :closable="false">
                <b>Esta versión pide RE-ACEPTACIÓN.</b> Al activarla, <b>todos los usuarios existentes</b> quedarán
                <b>bloqueados en la app</b> hasta que la lean y la firmen: no podrán ver ni trabajar sus servicios mientras tanto.
                Actívala en un horario sin servicios en curso y avisa al equipo antes.
            </Message>
            <div v-if="activateDoc.requiresReacceptance" class="flex items-center gap-2">
                <Checkbox v-model="activateAck" input-id="ack" binary />
                <label for="ack" class="text-sm">Entiendo que todos los usuarios quedarán bloqueados hasta firmar.</label>
            </div>
        </div>
        <template #footer>
            <Button label="Cancelar" text severity="secondary" @click="activateDoc = null" />
            <Button label="Activar" icon="pi pi-power-off" :severity="activateDoc?.requiresReacceptance ? 'danger' : 'warn'"
                :disabled="!!activateDoc?.requiresReacceptance && !activateAck" :loading="activating" @click="confirmActivate" />
        </template>
    </Dialog>

    <!-- Nueva versión -->
    <Dialog v-model:visible="createOpen" modal header="Nueva versión de documento legal" class="w-[98vw] xl:w-[80rem]" maximizable>
        <div class="create-grid">
            <div class="flex flex-col gap-3 min-w-0">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="flex flex-col gap-1">
                        <label for="ld-code" class="text-sm font-semibold">Código</label>
                        <InputText id="ld-code" v-model="form.code" />
                    </div>
                    <div class="flex flex-col gap-1">
                        <span class="text-sm font-semibold">Idioma</span>
                        <SelectButton v-model="form.language" :options="LANG_OPTIONS" option-label="label" option-value="value" :allow-empty="false" />
                    </div>
                    <div class="flex flex-col gap-1">
                        <label for="ld-version" class="text-sm font-semibold">Versión</label>
                        <InputText id="ld-version" v-model="form.version" placeholder="1.1" :invalid="duplicateVersion" />
                        <small v-if="duplicateVersion" class="text-red-600">Ya existe esa versión en este idioma.</small>
                    </div>
                    <div class="flex flex-col gap-1">
                        <label for="ld-date" class="text-sm font-semibold">Fecha de vigencia</label>
                        <DatePicker v-model="form.effectiveDate" input-id="ld-date" date-format="yy-mm-dd" show-icon />
                    </div>
                </div>
                <div class="flex flex-col gap-1">
                    <label for="ld-title" class="text-sm font-semibold">Título</label>
                    <InputText id="ld-title" v-model="form.title" />
                </div>
                <div class="flex flex-col gap-1">
                    <div class="flex items-center justify-between">
                        <label for="ld-html" class="text-sm font-semibold">Contenido (HTML)</label>
                        <Button v-if="activeFor(form.code, form.language)" label="Copiar de la versión activa" icon="pi pi-copy" size="small" text @click="copyFromActive" />
                    </div>
                    <Textarea id="ld-html" v-model="form.html" rows="18" class="font-mono text-xs w-full" spellcheck="false" />
                    <small v-if="htmlWasCleaned" class="text-amber-700">
                        Se quitarán scripts, estilos, iframes, eventos (on…) y enlaces javascript:. Se guarda lo que ves en la vista previa.
                    </small>
                </div>
                <div class="reaccept" :class="{ 'reaccept--on': form.requiresReacceptance }">
                    <div class="flex items-center gap-3">
                        <ToggleSwitch v-model="form.requiresReacceptance" input-id="ld-reaccept" />
                        <label for="ld-reaccept" class="font-semibold">Requiere re-aceptación de los usuarios existentes</label>
                    </div>
                    <p v-if="form.requiresReacceptance" class="m-0 mt-2 text-sm">
                        <i class="pi pi-exclamation-triangle" />
                        Cuando actives esta versión, <b>cada usuario existente quedará bloqueado en la app</b> hasta que la lea y la firme
                        (cláusula 15). Úsalo solo para cambios sustanciales.
                    </p>
                    <p v-else class="m-0 mt-2 text-sm text-gray-500">
                        Sin re-aceptación: solo la firman los nuevos aspirantes.
                    </p>
                </div>
                <Message v-if="formError" severity="error">{{ formError }}</Message>
            </div>
            <div class="flex flex-col gap-1 min-w-0">
                <span class="text-sm font-semibold">Vista previa (sanitizada)</span>
                <div class="legal-preview legal-preview--live">
                    <h2 v-if="form.title" class="!mt-0">{{ form.title }}</h2>
                    <!-- eslint-disable-next-line vue/no-v-html -->
                    <div v-html="sanitizedFormHtml" />
                    <p v-if="!sanitizedFormHtml" class="text-gray-400">Escribe el HTML a la izquierda.</p>
                </div>
            </div>
        </div>
        <template #footer>
            <span class="text-sm text-gray-500 mr-auto">Se crea inactiva; actívala desde la lista cuando corresponda.</span>
            <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="createOpen = false" />
            <Button label="Crear versión" icon="pi pi-save" :disabled="!formValid" :loading="saving" @click="saveNew" />
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.create-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;

    @media (min-width: 1024px) {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
}

.legal-preview {
    max-height: 65vh;
    overflow: auto;
    padding: 1.25rem 1.5rem;
    border: 1px solid #eaecf0;
    border-radius: 12px;
    background: #fff;
    font-family: Georgia, 'Times New Roman', serif;
    line-height: 1.55;
    color: #1d2939;

    &--live {
        max-height: none;
        height: 100%;
        min-height: 24rem;
        background: #fcfcfd;
    }

    :deep(h1), :deep(h2), :deep(h3) {
        font-family: "Space Grotesk", "IBM Plex Sans", sans-serif;
        font-weight: 600;
        margin: 1rem 0 0.5rem;
    }

    :deep(h2) { font-size: 1.15rem; }
    :deep(h3) { font-size: 1rem; }
    :deep(p) { margin: 0 0 0.6rem; }
    :deep(ul), :deep(ol) { padding-left: 1.4rem; margin: 0 0 0.6rem; }
    :deep(ul) { list-style: disc; }
    :deep(ol) { list-style: decimal; }
    :deep(a) { color: #2563eb; text-decoration: underline; }
    :deep(table) { border-collapse: collapse; margin: 0.5rem 0; }
    :deep(td), :deep(th) { border: 1px solid #d0d5dd; padding: 0.3rem 0.5rem; }
}

.reaccept {
    padding: 0.85rem 1rem;
    border: 1px solid #eaecf0;
    border-radius: 12px;

    &--on {
        border-color: #f04438;
        background: #fef3f2;
        color: #912018;
    }
}
</style>
