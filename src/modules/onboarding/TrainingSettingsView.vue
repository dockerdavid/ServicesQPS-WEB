<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Button, InputNumber, InputText, Message, Skeleton, Tag, ToggleSwitch, useToast } from 'primevue';
import BaseLayout from '../../layouts/BaseLayout.vue';
import { OnboardingAdminServices } from './onboarding-admin.services';
import type { TrainingKey, TrainingVideo } from './onboarding.types';
import { useOnboardingRole } from './useOnboardingRole';
import { getApiErrorMessage } from '../../utils/api-error-message';

const toast = useToast();
const { canManage, isReadOnly } = useOnboardingRole();

const KEYS: TrainingKey[] = ['app_usage', 'cleaning_tips'];
const KEY_INFO: Record<TrainingKey, { label: string; hint: string; icon: string }> = {
    app_usage: { label: 'Video 1 · Uso de la app', hint: 'Recorrido completo de la app: servicios, fotos, chat, finalizar.', icon: 'pi pi-mobile' },
    cleaning_tips: { label: 'Video 2 · Tips de limpieza', hint: 'Recomendaciones y estándares de limpieza de QPS.', icon: 'pi pi-sparkles' },
};

const blank = (key: TrainingKey, order: number): TrainingVideo => ({ key, title_es: '', title_en: '', videoUrl_es: '', videoUrl_en: '', required: true, order, durationSec: null });

const videos = ref<TrainingVideo[]>([]);
const original = ref('');
const loading = ref(true);
const saving = ref(false);
const preview = ref<Record<string, 'es' | 'en' | null>>({});

const load = async () => {
    loading.value = true;
    try {
        const list = await OnboardingAdminServices.getTraining();
        videos.value = KEYS.map((key, i) => ({ ...blank(key, i + 1), ...(list.find((v) => v.key === key) ?? {}) }));
    } catch (e) {
        videos.value = KEYS.map((key, i) => blank(key, i + 1));
        toast.add({ severity: 'error', summary: 'No se pudo cargar la configuración', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        original.value = JSON.stringify(videos.value);
        loading.value = false;
    }
};

const dirty = computed(() => JSON.stringify(videos.value) !== original.value);
const isUrl = (v: string) => /^https:\/\/[^\s]+$/i.test(v.trim());
const errorsOf = (v: TrainingVideo) => {
    const errors: string[] = [];
    if (!v.title_es.trim() || !v.title_en.trim()) errors.push('Faltan títulos.');
    const urls = [v.videoUrl_es, v.videoUrl_en].map((u) => (u ?? '').trim());
    if (urls.some((u) => u && !isUrl(u))) errors.push('Las URLs deben empezar con https://');
    // Si falta un idioma, la app usa el video del otro.
    else if (v.required && urls.every((u) => !u)) errors.push('Falta el video (al menos en un idioma).');
    return errors;
};
const valid = computed(() => videos.value.every((v) => !errorsOf(v).length) && new Set(videos.value.map((v) => v.order)).size === videos.value.length);
const sorted = computed(() => [...videos.value].sort((a, b) => a.order - b.order));

const save = async () => {
    if (!valid.value || saving.value) return;
    saving.value = true;
    try {
        const payload = videos.value.map((v) => ({ ...v, title_es: v.title_es.trim(), title_en: v.title_en.trim(), videoUrl_es: (v.videoUrl_es ?? '').trim(), videoUrl_en: (v.videoUrl_en ?? '').trim() }));
        const res = await OnboardingAdminServices.saveTraining(payload);
        if (!res.pending) {
            toast.add({ severity: 'success', summary: 'Capacitación guardada', life: 3000 });
            await load();
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: 'No se pudo guardar', detail: getApiErrorMessage(e), life: 5000 });
    } finally {
        saving.value = false;
    }
};

const togglePreview = (key: string, lang: 'es' | 'en') => {
    preview.value[key] = preview.value[key] === lang ? null : lang;
};

onMounted(load);

const breadcrumbRoutes = [{ label: 'Capacitación', to: { name: 'training-settings' } }];
</script>

<template>
    <BaseLayout :breadcrumb-routes="breadcrumbRoutes">
        <template #view-title>Capacitación</template>
        <template #header-button>
            <div class="flex flex-wrap items-center justify-between gap-3 w-full">
                <div class="flex flex-col gap-2">
                    <Message v-if="isReadOnly" severity="info" size="small">Solo lectura.</Message>
                    <span class="text-sm text-gray-500">
                        Las cleaners aprobadas ven estos videos en la app, en este orden, sin poder adelantar. Al terminar todos los obligatorios quedan activas.
                    </span>
                </div>
                <Button v-if="canManage" label="Guardar" icon="pi pi-save" :disabled="!dirty || !valid" :loading="saving" @click="save" />
            </div>
        </template>
        <template #card-content>
            <div v-if="loading" class="grid gap-4 md:grid-cols-2">
                <Skeleton height="22rem" /><Skeleton height="22rem" />
            </div>
            <div v-else class="grid gap-4 md:grid-cols-2">
                <section v-for="v in sorted" :key="v.key" class="video-card">
                    <header class="flex items-start justify-between gap-2">
                        <div>
                            <h2 class="text-lg font-semibold m-0"><i :class="KEY_INFO[v.key].icon" /> {{ KEY_INFO[v.key].label }}</h2>
                            <p class="text-sm text-gray-500 m-0 mt-1">{{ KEY_INFO[v.key].hint }}</p>
                        </div>
                        <Tag :value="v.required ? 'Obligatorio' : 'Opcional'" :severity="v.required ? 'danger' : 'secondary'" />
                    </header>

                    <div v-for="lang in (['es', 'en'] as const)" :key="lang" class="lang-block">
                        <div class="text-xs font-bold uppercase tracking-wide text-gray-500">{{ lang === 'es' ? 'Español' : 'English' }}</div>
                        <label :for="`${v.key}-title-${lang}`" class="text-sm font-semibold">Título</label>
                        <InputText :id="`${v.key}-title-${lang}`" v-model="v[`title_${lang}`]" :disabled="!canManage" />
                        <label :for="`${v.key}-url-${lang}`" class="text-sm font-semibold">URL del video (MP4/HLS, https)</label>
                        <div class="flex gap-2">
                            <InputText :id="`${v.key}-url-${lang}`" v-model="v[`videoUrl_${lang}`]" class="flex-1 min-w-0" :disabled="!canManage"
                                :invalid="!!v[`videoUrl_${lang}`] && !isUrl(v[`videoUrl_${lang}`])" placeholder="https://…" />
                            <Button :icon="preview[v.key] === lang ? 'pi pi-eye-slash' : 'pi pi-play'" severity="secondary" outlined
                                :disabled="!isUrl(v[`videoUrl_${lang}`])" :aria-label="`Probar video ${lang}`" @click="togglePreview(v.key, lang)" />
                        </div>
                        <video v-if="preview[v.key] === lang" :src="v[`videoUrl_${lang}`]" controls preload="metadata" class="w-full rounded-lg bg-black mt-1" />
                    </div>

                    <div class="flex flex-wrap items-center gap-6 pt-1">
                        <div class="flex items-center gap-2">
                            <ToggleSwitch v-model="v.required" :input-id="`${v.key}-req`" :disabled="!canManage" />
                            <label :for="`${v.key}-req`" class="text-sm">Obligatorio para liberar la app</label>
                        </div>
                        <div class="flex items-center gap-2">
                            <label :for="`${v.key}-order`" class="text-sm">Orden</label>
                            <InputNumber v-model="v.order" :input-id="`${v.key}-order`" :min="1" :max="9" show-buttons input-class="w-12" :disabled="!canManage" />
                        </div>
                        <div class="flex items-center gap-2" v-tooltip.top="'Opcional. Si se indica, el anti-salto usa esta duración en vez de la que reporta el reproductor.'">
                            <label :for="`${v.key}-duration`" class="text-sm">Duración (s)</label>
                            <InputNumber v-model="v.durationSec" :input-id="`${v.key}-duration`" :min="1" :max="86400" :use-grouping="false" input-class="w-20" placeholder="auto" :disabled="!canManage" />
                        </div>
                    </div>
                    <Message v-for="err in errorsOf(v)" :key="err" severity="warn" size="small">{{ err }}</Message>
                </section>
            </div>
            <Message v-if="!loading && new Set(videos.map((v) => v.order)).size !== videos.length" severity="warn" class="mt-3">
                Los dos videos no pueden tener el mismo orden.
            </Message>

            <section class="report mt-6">
                <h2 class="text-lg font-semibold m-0"><i class="pi pi-chart-bar" /> Avance por usuario</h2>
                <p class="text-sm text-gray-600 mt-2 mb-0">
                    El contrato del API (v1) todavía no expone un reporte de quién terminó cada video. El progreso de cada cleaner
                    se guarda (<code>POST /me/training/:key/progress</code> y <code>/complete</code>), así que el reporte se puede agregar
                    con un endpoint como <code>GET /admin/onboarding/training/report</code>. Mientras tanto, el estado
                    <Tag value="Capacitación pendiente" severity="warn" class="mx-1" /> / <Tag value="Activa" severity="success" class="mx-1" />
                    de cada cleaner se ve en Usuarios → editar.
                </p>
            </section>
        </template>
    </BaseLayout>
</template>

<style scoped lang="scss">
.video-card {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 1.1rem;
    border: 1px solid #eaecf0;
    border-radius: 14px;
    background: #fff;
}

.lang-block {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding-top: 0.75rem;
    border-top: 1px solid #f2f4f7;
}

.report {
    padding: 1.1rem;
    border: 1px dashed #d0d5dd;
    border-radius: 14px;
    background: #fcfcfd;
}
</style>
