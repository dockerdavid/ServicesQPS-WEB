<script setup lang="ts">
/**
 * Visor seguro de documentos del aspirante:
 * - descarga el archivo con el token (axios, responseType blob) — nunca un <img src>
 *   a la URL del API ni un iframe;
 * - imágenes por object URL dentro de <img> (no ejecuta nada), con zoom y giro;
 * - PDFs (y cualquier tipo no-imagen) SOLO se descargan: no se incrustan.
 * Los object URLs se revocan al cerrar / desmontar.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { Button, Dialog, ProgressSpinner, Message } from 'primevue';
import { OnboardingAdminServices, saveBlob } from '../onboarding-admin.services';
import { FILE_KIND_LABELS, formatBytes } from '../onboarding.constants';
import type { ApplicationFile } from '../onboarding.types';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ files: ApplicationFile[]; applicantName: string }>();
const visible = defineModel<boolean>('visible', { default: false });
const index = defineModel<number>('index', { default: 0 });

const cache = new Map<string, { url: string | null; blob: Blob }>();
const loading = ref(false);
const error = ref('');
const currentUrl = ref<string | null>(null);
const currentBlob = ref<Blob | null>(null);
const zoom = ref(1);
const rotation = ref(0);
/** Desplazamiento (arrastrar para mover la imagen ampliada). */
const pan = ref({ x: 0, y: 0 });
let drag: { x: number; y: number; px: number; py: number } | null = null;

const resetView = () => {
    zoom.value = 1;
    rotation.value = 0;
    pan.value = { x: 0, y: 0 };
};
const onPointerDown = (e: PointerEvent) => {
    if (!currentUrl.value || (e.target as HTMLElement).closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, px: pan.value.x, py: pan.value.y };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
};
const onPointerMove = (e: PointerEvent) => {
    if (!drag) return;
    pan.value = { x: drag.px + e.clientX - drag.x, y: drag.py + e.clientY - drag.y };
};
const onPointerUp = () => {
    drag = null;
};
const onWheel = (e: WheelEvent) => {
    if (!currentUrl.value) return;
    e.preventDefault();
    zoom.value = Math.min(5, Math.max(0.25, zoom.value + (e.deltaY < 0 ? 0.15 : -0.15)));
};

const current = computed(() => props.files[index.value]);
const isImage = (mime?: string) => Boolean(mime && /^image\/(jpeg|png|webp|gif)$/i.test(mime));

const extension = (mime: string) => (mime === 'application/pdf' ? 'pdf' : mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin');
const fileName = (file: ApplicationFile, mime: string) =>
    `${props.applicantName.replace(/[^\p{L}\d]+/gu, '_')}_${file.kind}.${extension(mime)}`;

const load = async () => {
    const file = current.value;
    resetView();
    error.value = '';
    currentUrl.value = null;
    currentBlob.value = null;
    if (!file) return;
    const cached = cache.get(file.fileId);
    if (cached) {
        currentUrl.value = cached.url;
        currentBlob.value = cached.blob;
        return;
    }
    if (!isImage(file.mime)) return; // PDF/otros: solo se descargan a pedido.
    loading.value = true;
    try {
        const blob = await OnboardingAdminServices.getFile(file.fileId);
        // Confía en el tipo real del blob, no en el declarado.
        const url = isImage(blob.type) ? URL.createObjectURL(blob) : null;
        cache.set(file.fileId, { url, blob });
        if (current.value?.fileId === file.fileId) {
            currentUrl.value = url;
            currentBlob.value = blob;
        }
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo cargar el archivo.');
    } finally {
        loading.value = false;
    }
};

const download = async () => {
    const file = current.value;
    if (!file) return;
    try {
        let blob = currentBlob.value;
        if (!blob) {
            loading.value = true;
            blob = await OnboardingAdminServices.getFile(file.fileId);
            cache.set(file.fileId, { url: null, blob });
        }
        saveBlob(blob, fileName(file, blob.type || file.mime));
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo descargar el archivo.');
    } finally {
        loading.value = false;
    }
};

const step = (delta: number) => {
    if (!props.files.length) return;
    index.value = (index.value + delta + props.files.length) % props.files.length;
};

const onKey = (e: KeyboardEvent) => {
    if (!visible.value) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === '+' || e.key === '=') zoom.value = Math.min(5, zoom.value + 0.25);
    else if (e.key === '-') zoom.value = Math.max(0.25, zoom.value - 0.25);
    else if (e.key.toLowerCase() === 'r') rotation.value = (rotation.value + 90) % 360;
};

watch([visible, index], ([open]) => {
    if (open) load();
});

watch(visible, (open) => {
    if (open) window.addEventListener('keydown', onKey);
    else {
        window.removeEventListener('keydown', onKey);
        releaseAll();
    }
});

const releaseAll = () => {
    cache.forEach((entry) => entry.url && URL.revokeObjectURL(entry.url));
    cache.clear();
    currentUrl.value = null;
    currentBlob.value = null;
};

onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey);
    releaseAll();
});
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="current ? FILE_KIND_LABELS[current.kind] : 'Documento'"
        class="w-[96vw] lg:w-[64rem]" :content-style="{ padding: 0 }" :dismissable-mask="true">
        <template v-if="current">
            <div class="viewer-toolbar">
                <span class="text-sm text-gray-500">
                    {{ index + 1 }} / {{ files.length }} · {{ current.mime }} · {{ formatBytes(current.size) }}
                </span>
                <div class="flex items-center gap-1">
                    <template v-if="currentUrl">
                        <Button icon="pi pi-search-minus" text rounded aria-label="Alejar" @click="zoom = Math.max(0.25, zoom - 0.25)" />
                        <span class="text-xs tabular-nums w-10 text-center">{{ Math.round(zoom * 100) }}%</span>
                        <Button icon="pi pi-search-plus" text rounded aria-label="Acercar" @click="zoom = Math.min(5, zoom + 0.25)" />
                        <Button icon="pi pi-replay" text rounded aria-label="Girar a la izquierda" @click="rotation = (rotation + 270) % 360" />
                        <Button icon="pi pi-refresh" text rounded aria-label="Girar a la derecha" @click="rotation = (rotation + 90) % 360" />
                        <Button label="Ajustar" text size="small" @click="resetView" />
                    </template>
                    <Button icon="pi pi-download" label="Descargar" size="small" severity="secondary" outlined :loading="loading && !currentUrl && !isImage(current.mime)" @click="download" />
                </div>
            </div>

            <div class="viewer-stage" :class="{ 'viewer-stage--grab': !!currentUrl }" @pointerdown="onPointerDown"
                @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp" @wheel="onWheel">
                <Button v-if="files.length > 1" class="nav nav--prev" icon="pi pi-chevron-left" rounded severity="secondary" aria-label="Anterior" @click="step(-1)" />

                <ProgressSpinner v-if="loading && isImage(current.mime)" style="width: 48px; height: 48px" />
                <Message v-else-if="error" severity="error">{{ error }}</Message>
                <img v-else-if="currentUrl" :src="currentUrl" :alt="FILE_KIND_LABELS[current.kind]" draggable="false"
                    :style="{ transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom})` }" class="viewer-img" />
                <div v-else class="pdf-card">
                    <i class="pi pi-file-pdf" style="font-size: 3rem; color: #b42318" />
                    <p class="font-semibold m-0">{{ FILE_KIND_LABELS[current.kind] }}</p>
                    <p class="text-sm text-gray-500 m-0 max-w-sm text-center">
                        Por seguridad los PDF subidos por aspirantes no se abren dentro del panel.
                        Descárgalo y ábrelo con tu lector de PDF.
                    </p>
                    <Button icon="pi pi-download" label="Descargar PDF" :loading="loading" @click="download" />
                </div>

                <Button v-if="files.length > 1" class="nav nav--next" icon="pi pi-chevron-right" rounded severity="secondary" aria-label="Siguiente" @click="step(1)" />
            </div>
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.viewer-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid #eaecf0;
}

.viewer-stage {
    position: relative;
    height: min(72vh, 44rem);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    touch-action: none;
    background:
        repeating-conic-gradient(#f2f4f7 0% 25%, #fff 0% 50%) 50% / 24px 24px;

    &--grab { cursor: grab; }
    &--grab:active { cursor: grabbing; }
}

.viewer-img {
    max-width: 100%;
    max-height: 100%;
    transition: transform 0.08s ease-out;
    pointer-events: none;
    transform-origin: center center;
    user-select: none;
    box-shadow: 0 8px 30px rgba(16, 24, 40, 0.18);
}

.pdf-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 2rem;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 4px 16px rgba(16, 24, 40, 0.08);
}

.nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;

    &--prev { left: 0.75rem; }
    &--next { right: 0.75rem; }
}
</style>
