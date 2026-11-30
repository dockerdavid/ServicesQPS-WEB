<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import QIcon from './QIcon.vue';
import CameraCapture from './CameraCapture.vue';
import { t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import { useApplicantStore } from '../onboarding.store';
import type { FileKind } from '../onboarding.types';
import { MAX_UPLOAD_BYTES, formatBytes, isPdf, prepareImage } from '../utils/image';

/**
 * Casilla de archivo: cámara con guía o galería → compresión en el cliente →
 * subida con barra de progreso → vista previa / reintentar / cambiar / quitar.
 *
 * La API enlaza los archivos por `kind` (no hay campos fileId en los pasos):
 * la casilla muestra el archivo de ese tipo que hay en la solicitud, o el que
 * indique `fileId` cuando el tipo admite varios (permiso de trabajo).
 */
const props = withDefaults(
  defineProps<{
    id: string;
    /** Archivo concreto (tipos con varios archivos); si se omite, el primero del `kind`. */
    fileId?: string | null;
    kind: FileKind;
    label: string;
    guide?: 'face' | 'card';
    allowPdf?: boolean;
    invalid?: boolean;
    round?: boolean;
    describedBy?: string;
  }>(),
  { guide: 'card', fileId: undefined },
);
const store = useApplicantStore();

/** Tipos que la API reemplaza sola al subir otro (máximo 1 por solicitud). */
const SINGLE_KINDS: FileKind[] = ['profile_photo', 'id_front', 'id_back'];

const currentId = computed<string | null>(() => (props.fileId !== undefined ? props.fileId : store.fileOf(props.kind)?.fileId ?? null));

type Phase = 'empty' | 'processing' | 'uploading' | 'error' | 'done';
const phase = ref<Phase>(currentId.value ? 'done' : 'empty');
const progress = ref(0);
const localUrl = ref<string | null>(null);
const pdfName = ref<string | null>(null);
const errorMsg = ref<string | null>(null);
const warnings = ref<string[]>([]);
const imgBroken = ref(false);
const cameraOpen = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
let pendingBlob: { blob: Blob; name: string } | null = null;
let controller: AbortController | null = null;

const serverFile = computed(() => store.app?.files.find((f) => f.fileId === currentId.value) ?? null);
const previewSrc = computed(() => localUrl.value ?? serverFile.value?.previewUrl ?? null);
const isPdfFile = computed(() => !!pdfName.value || serverFile.value?.mime === 'application/pdf');

watch(
  currentId,
  (v) => {
    if (v && phase.value === 'empty') phase.value = 'done';
    if (!v && phase.value === 'done') phase.value = 'empty';
  },
);
watch(previewSrc, () => (imgBroken.value = false));

const setLocal = (blob: Blob | null) => {
  if (localUrl.value) URL.revokeObjectURL(localUrl.value);
  localUrl.value = blob ? URL.createObjectURL(blob) : null;
};
onBeforeUnmount(() => {
  setLocal(null);
  controller?.abort();
});

const upload = async () => {
  if (!pendingBlob) return;
  phase.value = 'uploading';
  progress.value = 0;
  errorMsg.value = null;
  controller = new AbortController();
  const previous = currentId.value;
  try {
    const res = await OnboardingServices.uploadFile(pendingBlob.blob, props.kind, pendingBlob.name, (p) => (progress.value = p), controller.signal);
    progress.value = 100;
    // En los tipos de un solo archivo la API ya borró el anterior; en los demás se reemplaza la casilla.
    if (previous && previous !== res.fileId && !SINGLE_KINDS.includes(props.kind)) await OnboardingServices.deleteFile(previous).catch(() => undefined);
    if (store.app) store.app.files = [...store.app.files.filter((f) => f.fileId !== previous && f.kind !== (SINGLE_KINDS.includes(props.kind) ? props.kind : '')), res];
    phase.value = 'done';
    pendingBlob = null;
    // La completitud de foto / ID / permiso depende de los archivos.
    void store.syncFiles();
  } catch (e) {
    const info = classifyError(e);
    phase.value = 'error';
    if (info.kind === 'network') errorMsg.value = t('errors.network');
    else if (info.status === 413) errorMsg.value = t('upload.tooLarge');
    else if (info.status === 415 || info.kind === 'validation') errorMsg.value = info.message && info.kind === 'validation' ? t('upload.unsupported') : t('upload.failed');
    else if (info.kind === 'rate_limited') errorMsg.value = t('errors.rateLimited', { s: info.retryAfterSec ?? 60 });
    else errorMsg.value = t('upload.failed');
    store.handleBlockingError(info);
  }
};

const handleFile = async (file: File) => {
  errorMsg.value = null;
  warnings.value = [];
  pdfName.value = null;
  if (isPdf(file)) {
    if (!props.allowPdf) {
      errorMsg.value = t('upload.unsupported');
      phase.value = currentId.value ? 'done' : 'empty';
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      errorMsg.value = t('upload.tooLarge');
      return;
    }
    pdfName.value = `${file.name} · ${formatBytes(file.size)}`;
    setLocal(null);
    pendingBlob = { blob: file, name: file.name.replace(/[^\w.-]/g, '_') };
    return upload();
  }
  if (!/^image\//.test(file.type) && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) {
    errorMsg.value = t('upload.unsupported');
    return;
  }
  phase.value = 'processing';
  try {
    const prepared = await prepareImage(file);
    setLocal(prepared.blob);
    const q = prepared.quality;
    warnings.value = [
      q.blurry && t('upload.blurry'),
      q.glare && props.guide === 'card' && t('upload.glare'),
      q.dark && t('upload.dark'),
    ].filter(Boolean) as string[];
    pendingBlob = { blob: prepared.blob, name: prepared.filename };
    await upload();
  } catch {
    phase.value = currentId.value ? 'done' : 'empty';
    errorMsg.value = t('upload.unreadable');
  }
};

const onPick = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void handleFile(file);
};

const openCamera = () => {
  if (typeof navigator.mediaDevices?.getUserMedia === 'function') cameraOpen.value = true;
  else openPicker(true);
};
const openPicker = (capture = false) => {
  const el = fileInput.value;
  if (!el) return;
  if (capture) el.setAttribute('capture', props.guide === 'face' ? 'user' : 'environment');
  else el.removeAttribute('capture');
  el.click();
};

const remove = async () => {
  const id = currentId.value;
  setLocal(null);
  pdfName.value = null;
  warnings.value = [];
  phase.value = 'empty';
  if (id) {
    if (store.app) store.app.files = store.app.files.filter((f) => f.fileId !== id);
    await OnboardingServices.deleteFile(id).catch(() => undefined);
    void store.syncFiles();
  }
};

const accept = computed(() => (props.allowPdf ? 'image/*,.heic,.heif,application/pdf' : 'image/*,.heic,.heif'));
</script>

<template>
  <div class="qj-up" :class="[`is-${phase}`, { invalid, round }]">
    <input ref="fileInput" type="file" class="qj-sr" :accept="accept" tabindex="-1" aria-hidden="true" @change="onPick" />

    <div class="qj-up__frame" :class="guide">
      <!-- vista previa -->
      <template v-if="phase !== 'empty' && (previewSrc || isPdfFile)">
        <div v-if="isPdfFile" class="qj-up__pdf"><QIcon name="file" :size="34" /><span>{{ pdfName ?? t('upload.pdf') }}</span></div>
        <img v-else-if="previewSrc && !imgBroken" :src="previewSrc" :alt="label" class="qj-up__img" @error="imgBroken = true" />
        <div v-else class="qj-up__pdf"><QIcon name="checkCircle" :size="30" /><span>{{ t('upload.previewUnavailable') }}</span></div>
      </template>
      <div v-else-if="phase === 'done'" class="qj-up__pdf"><QIcon name="checkCircle" :size="30" /><span>{{ t('upload.previewUnavailable') }}</span></div>

      <!-- vacío -->
      <button v-if="phase === 'empty'" :id="id" type="button" class="qj-up__empty" :aria-describedby="describedBy" :aria-invalid="invalid || undefined" @click="openCamera">
        <span class="qj-up__art" aria-hidden="true">
          <svg v-if="guide === 'face'" viewBox="0 0 80 80" width="64" height="64"><circle cx="40" cy="40" r="38" fill="#eef2f7" /><circle cx="40" cy="33" r="13" fill="#c9d4e2" /><path d="M16 66c5-12 14-18 24-18s19 6 24 18" fill="#c9d4e2" /></svg>
          <svg v-else viewBox="0 0 100 64" width="86" height="56"><rect x="2" y="2" width="96" height="60" rx="8" fill="#eef2f7" stroke="#c9d4e2" stroke-width="2" stroke-dasharray="5 4" /><circle cx="26" cy="30" r="9" fill="#c9d4e2" /><path d="M14 50c2-6 7-9 12-9s10 3 12 9" fill="#c9d4e2" /><rect x="48" y="20" width="38" height="5" rx="2.5" fill="#c9d4e2" /><rect x="48" y="31" width="28" height="5" rx="2.5" fill="#d9e1ea" /><rect x="48" y="42" width="33" height="5" rx="2.5" fill="#d9e1ea" /></svg>
        </span>
        <span class="qj-up__lbl">{{ label }}</span>
        <span class="qj-up__cta"><QIcon name="camera" :size="16" />{{ t('upload.tapToAdd') }}</span>
      </button>

      <!-- progreso -->
      <div v-if="phase === 'processing' || phase === 'uploading'" class="qj-up__over" role="status" aria-live="polite">
        <span class="qj-up__ptext">{{ phase === 'processing' ? t('upload.processing') : t('upload.uploading', { p: progress }) }}</span>
        <div class="qj-up__bar" role="progressbar" :aria-valuenow="phase === 'processing' ? undefined : progress" aria-valuemin="0" aria-valuemax="100" :aria-label="label">
          <span :class="{ indet: phase === 'processing' }" :style="phase === 'uploading' ? { width: `${progress}%` } : undefined" />
        </div>
      </div>
      <div v-if="phase === 'error'" class="qj-up__over qj-up__over--err" role="alert">
        <QIcon name="alert" :size="22" />
        <span>{{ errorMsg }}</span>
        <button type="button" class="qj-btn qj-btn--sm qj-btn--primary" @click="upload"><QIcon name="refresh" :size="16" />{{ t('upload.retry') }}</button>
      </div>
      <span v-if="phase === 'done'" class="qj-up__badge"><QIcon name="check" :size="13" :stroke="3" />{{ t('upload.uploaded') }}</span>
    </div>

    <div class="qj-up__actions">
      <template v-if="phase === 'empty'">
        <button type="button" class="qj-btn qj-btn--ghost qj-btn--sm" @click="openCamera"><QIcon name="camera" :size="16" />{{ t('upload.camera') }}</button>
        <button type="button" class="qj-btn qj-btn--ghost qj-btn--sm" @click="openPicker()"><QIcon name="upload" :size="16" />{{ t('upload.file') }}</button>
      </template>
      <template v-else-if="phase === 'done' || phase === 'error'">
        <button type="button" class="qj-btn qj-btn--ghost qj-btn--sm" @click="openCamera"><QIcon name="refresh" :size="16" />{{ t('upload.replace') }}</button>
        <button type="button" class="qj-btn qj-btn--text qj-btn--sm" @click="remove"><QIcon name="trash" :size="16" />{{ t('common.remove') }}</button>
      </template>
    </div>

    <p v-if="errorMsg && phase !== 'error'" class="qj-err" role="alert"><QIcon name="alert" :size="15" />{{ errorMsg }}</p>
    <div v-if="warnings.length && phase === 'done'" class="qj-note qj-note--warn qj-up__warn" role="status">
      <QIcon name="warn" />
      <div>
        <p v-for="w in warnings" :key="w" style="margin: 0 0 4px">{{ w }}</p>
        <div style="display: flex; gap: 8px; margin-top: 6px; flex-wrap: wrap">
          <button type="button" class="qj-btn qj-btn--sm qj-btn--ghost" @click="openCamera">{{ t('camera.retake') }}</button>
          <button type="button" class="qj-btn qj-btn--sm qj-btn--text" @click="warnings = []">{{ t('upload.keep') }}</button>
        </div>
      </div>
    </div>

    <CameraCapture :open="cameraOpen" :mode="guide === 'face' ? 'face' : 'card'" @close="cameraOpen = false" @capture="handleFile" @fallback="openPicker()" />
  </div>
</template>

<style>
.qj-up { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.qj-up__frame { position: relative; border-radius: 16px; overflow: hidden; background: #f9f8f5; border: 1.5px dashed var(--line-2); aspect-ratio: 1.586; transition: border-color .2s; }
.qj-up.round .qj-up__frame { aspect-ratio: 1; max-width: 260px; width: 100%; margin: 0 auto; border-radius: 50%; }
.qj-up.is-done .qj-up__frame, .qj-up.is-uploading .qj-up__frame { border-style: solid; border-color: var(--line); background: #0e1a28; }
.qj-up.invalid .qj-up__frame { border-color: var(--err); background: #fffafa; }
.qj-up__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.qj-up:not(.round) .qj-up__img { object-fit: contain; }
.qj-up__empty { position: absolute; inset: 0; width: 100%; border: 0; background: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; cursor: pointer; padding: 12px; }
.qj-up__empty:hover .qj-up__cta { background: var(--navy); color: #fff; }
.qj-up__lbl { font-weight: 600; color: var(--navy); font-size: 15px; }
.qj-up__cta { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; font-weight: 600; color: var(--navy-3); background: #fff; border: 1px solid var(--line); padding: 6px 12px; border-radius: 99px; transition: all .2s; }
.qj-up__pdf { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #dbe4ee; font-size: 14px; text-align: center; padding: 12px; background: #0e1a28; }
.qj-up__over { position: absolute; inset: 0; background: rgba(9, 20, 34, .72); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 16px; text-align: center; font-size: 14px; backdrop-filter: blur(2px); }
.qj-up__over--err { background: rgba(60, 12, 8, .82); }
.qj-up__ptext { font-weight: 600; }
.qj-up__bar { width: min(80%, 240px); height: 6px; border-radius: 99px; background: rgba(255,255,255,.2); overflow: hidden; }
.qj-up__bar span { display: block; height: 100%; background: var(--gold); border-radius: inherit; transition: width .25s; }
.qj-up__bar span.indet { width: 40%; animation: qj-indet 1.1s ease-in-out infinite; }
@keyframes qj-indet { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
.qj-up__badge { position: absolute; left: 10px; bottom: 10px; display: inline-flex; align-items: center; gap: 4px; background: rgba(13, 122, 95, .95); color: #fff; font-size: 12px; font-weight: 600; padding: 4px 9px; border-radius: 99px; }
.qj-up.round .qj-up__badge { left: 50%; transform: translateX(-50%); bottom: 14px; }
.qj-up__actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.qj-up__actions .qj-btn--ghost { flex: 1; max-width: 180px; }
.qj-up__warn { font-size: 13.5px; }
</style>
