<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';
import { analyzeQuality } from '../utils/image';

/**
 * Cámara a pantalla completa con guía (óvalo para selfie, marco de tarjeta
 * para ID). En modo tarjeta recorta la foto al marco. Si no hay cámara o se
 * niega el permiso, ofrece subir una foto (el padre abre el selector).
 */
const props = defineProps<{ open: boolean; mode: 'face' | 'card' }>();
const emit = defineEmits<{ close: []; capture: [File]; fallback: [] }>();

const video = ref<HTMLVideoElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const state = ref<'starting' | 'live' | 'preview' | 'denied' | 'unavailable'>('starting');
const facing = ref<'user' | 'environment'>(props.mode === 'face' ? 'user' : 'environment');
const previewUrl = ref<string | null>(null);
const quality = ref<{ blurry: boolean; glare: boolean; dark: boolean } | null>(null);
const canSwitch = ref(false);
let stream: MediaStream | null = null;
let captured: Blob | null = null;

const stop = () => {
  stream?.getTracks().forEach((tr) => tr.stop());
  stream = null;
};

const start = async () => {
  stop();
  state.value = 'starting';
  if (!navigator.mediaDevices?.getUserMedia) {
    state.value = 'unavailable';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing.value }, width: { ideal: 1920 }, height: { ideal: 1440 } },
      audio: false,
    });
    await nextTick();
    if (video.value) {
      video.value.srcObject = stream;
      await video.value.play().catch(() => undefined);
    }
    state.value = 'live';
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    canSwitch.value = devices.filter((d) => d.kind === 'videoinput').length > 1;
  } catch (e: any) {
    state.value = e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'unavailable';
  }
};

const mirrored = computed(() => facing.value === 'user');

const snap = () => {
  const v = video.value;
  const s = stage.value;
  if (!v || !s || !v.videoWidth) return;
  const vw = v.videoWidth, vh = v.videoHeight;
  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (props.mode === 'card') {
    // marco en coordenadas de pantalla → coordenadas del video (object-fit: cover)
    const cw = s.clientWidth, ch = s.clientHeight;
    const scale = Math.max(cw / vw, ch / vh);
    const ox = (cw - vw * scale) / 2, oy = (ch - vh * scale) / 2;
    const gw = Math.min(cw * 0.88, 560), gh = gw / 1.586;
    const gx = (cw - gw) / 2, gy = (ch - gh) / 2 - ch * 0.04;
    const m = 0.06;
    sx = Math.max(0, (gx - gw * m - ox) / scale);
    sy = Math.max(0, (gy - gh * m - oy) / scale);
    sw = Math.min(vw - sx, (gw * (1 + 2 * m)) / scale);
    sh = Math.min(vh - sy, (gh * (1 + 2 * m)) / scale);
  }
  const c = document.createElement('canvas');
  c.width = Math.round(sw);
  c.height = Math.round(sh);
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
  quality.value = analyzeQuality(c, c.width, c.height);
  c.toBlob(
    (b) => {
      if (!b) return;
      captured = b;
      if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
      previewUrl.value = URL.createObjectURL(b);
      state.value = 'preview';
    },
    'image/jpeg',
    0.92,
  );
};

const retake = () => {
  captured = null;
  quality.value = null;
  state.value = 'live';
};

const use = () => {
  if (!captured) return;
  emit('capture', new File([captured], props.mode === 'face' ? 'selfie.jpg' : 'document.jpg', { type: 'image/jpeg' }));
  close();
};

const close = () => {
  stop();
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = null;
  emit('close');
};

const switchCam = () => {
  facing.value = facing.value === 'user' ? 'environment' : 'user';
  void start();
};

const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();

watch(
  () => props.open,
  (o) => {
    if (o) {
      facing.value = props.mode === 'face' ? 'user' : 'environment';
      document.addEventListener('keydown', onKey);
      document.body.style.overflow = 'hidden';
      void start();
    } else {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      stop();
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  stop();
  document.removeEventListener('keydown', onKey);
  document.body.style.overflow = '';
});

const warnings = computed(() => {
  const q = quality.value;
  if (!q) return [];
  return [q.blurry && t('upload.blurry'), q.glare && props.mode === 'card' && t('upload.glare'), q.dark && t('upload.dark')].filter(Boolean) as string[];
});
</script>

<template>
  <Teleport to="body">
    <Transition name="qj-fade">
      <div v-if="open" class="qj qjcam" role="dialog" aria-modal="true" :aria-label="t('camera.title')">
        <div ref="stage" class="qjcam__stage">
          <video v-show="state === 'live' || state === 'starting'" ref="video" playsinline muted autoplay :class="{ mirrored }" />
          <img v-if="state === 'preview' && previewUrl" :src="previewUrl" alt="" class="qjcam__preview" :class="{ card: mode === 'card' }" />

          <!-- guía -->
          <div v-if="state === 'live'" class="qjcam__guide" :class="mode" aria-hidden="true">
            <div class="qjcam__hole" />
          </div>
          <p v-if="state === 'live'" class="qjcam__tip">{{ mode === 'face' ? t('photo.faceGuide') : t('camera.cardGuide') }}</p>

          <div v-if="state === 'starting'" class="qjcam__msg"><span class="qj-spinner" />{{ t('camera.starting') }}</div>
          <div v-if="state === 'denied' || state === 'unavailable'" class="qjcam__msg qjcam__msg--box">
            <QIcon name="camera" :size="28" />
            <p>{{ state === 'denied' ? t('camera.denied') : t('camera.unavailable') }}</p>
            <button type="button" class="qj-btn qj-btn--gold" @click="emit('fallback'); close()"><QIcon name="upload" />{{ t('camera.useGallery') }}</button>
          </div>

          <div v-if="state === 'preview' && warnings.length" class="qjcam__warn" role="alert">
            <p v-for="w in warnings" :key="w"><QIcon name="warn" :size="16" />{{ w }}</p>
          </div>
        </div>

        <button type="button" class="qjcam__close" :aria-label="t('camera.close')" @click="close"><QIcon name="x" :size="22" /></button>

        <div class="qjcam__bar">
          <template v-if="state === 'preview'">
            <button type="button" class="qj-btn qj-btn--ghost" @click="retake"><QIcon name="refresh" />{{ t('camera.retake') }}</button>
            <button type="button" class="qj-btn qj-btn--gold" autofocus @click="use"><QIcon name="check" />{{ t('camera.usePhoto') }}</button>
          </template>
          <template v-else-if="state === 'live'">
            <button type="button" class="qjcam__side" :aria-label="t('camera.useGallery')" @click="emit('fallback'); close()"><QIcon name="image" :size="22" /></button>
            <button type="button" class="qjcam__shutter" :aria-label="t('camera.capture')" @click="snap"><span /></button>
            <button v-if="canSwitch" type="button" class="qjcam__side" :aria-label="t('camera.switch')" @click="switchCam"><QIcon name="switch" :size="22" /></button>
            <span v-else class="qjcam__side" style="visibility: hidden" />
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.qjcam { position: fixed; inset: 0; z-index: 1100; background: #05101d; min-height: 0; display: flex; flex-direction: column; color: #fff; }
.qjcam__stage { position: relative; flex: 1; overflow: hidden; }
.qjcam__stage video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.qjcam__stage video.mirrored { transform: scaleX(-1); }
.qjcam__preview { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #05101d; }
.qjcam__guide { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.qjcam__hole { box-shadow: 0 0 0 9999px rgba(5, 16, 29, .62); border: 3px solid rgba(255, 255, 255, .92); }
.qjcam__guide.face .qjcam__hole { width: min(64vw, 300px); aspect-ratio: 3 / 4; border-radius: 50%; transform: translateY(-4%); }
.qjcam__guide.card .qjcam__hole { width: min(88vw, 560px); aspect-ratio: 1.586; border-radius: 16px; transform: translateY(-4%); border-color: var(--gold); }
.qjcam__tip { position: absolute; left: 16px; right: 16px; top: max(70px, calc(env(safe-area-inset-top) + 60px)); text-align: center; font-weight: 600; font-size: 16px; text-shadow: 0 1px 8px rgba(0,0,0,.6); margin: 0; }
.qjcam__msg { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 12px; align-items: center; justify-content: center; text-align: center; padding: 24px; color: #dce4ee; }
.qjcam__msg--box p { max-width: 340px; margin: 0; }
.qjcam__warn { position: absolute; left: 16px; right: 16px; bottom: 16px; background: rgba(255, 246, 224, .96); color: #6b4700; border-radius: 12px; padding: 10px 14px; font-size: 14px; }
.qjcam__warn p { display: flex; gap: 8px; align-items: flex-start; margin: 4px 0; }
.qjcam__close { position: absolute; top: max(14px, env(safe-area-inset-top)); right: 14px; width: 44px; height: 44px; border-radius: 50%; border: 0; background: rgba(0,0,0,.45); color: #fff; display: grid; place-items: center; cursor: pointer; z-index: 3; }
.qjcam__bar { display: flex; align-items: center; justify-content: space-around; gap: 12px; padding: 18px 20px; padding-bottom: max(18px, env(safe-area-inset-bottom)); background: #05101d; }
.qjcam__bar .qj-btn { flex: 1; max-width: 240px; }
.qjcam__shutter { width: 76px; height: 76px; border-radius: 50%; border: 4px solid #fff; background: transparent; padding: 4px; cursor: pointer; }
.qjcam__shutter span { display: block; width: 100%; height: 100%; border-radius: 50%; background: #fff; transition: transform .1s; }
.qjcam__shutter:active span { transform: scale(.9); }
.qjcam__side { width: 52px; height: 52px; border-radius: 50%; border: 0; background: rgba(255,255,255,.12); color: #fff; display: grid; place-items: center; cursor: pointer; }
</style>
