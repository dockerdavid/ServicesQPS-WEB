<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SignaturePad from 'signature_pad';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';
import type { SignaturePayload } from '../onboarding.types';

/**
 * Firma con pestañas Dibujar / Escribir.
 * Dibujar: signature_pad (dedo, lápiz o mouse), lienzo en alta densidad
 * (devicePixelRatio), deshacer trazo y borrar; se conserva al rotar.
 * Escribir: nombre con tipografía cursiva (la API la renderiza en el PDF).
 */
const props = defineProps<{ modelValue: SignaturePayload | null; defaultName?: string; invalid?: boolean; idPrefix: string }>();
const emit = defineEmits<{ 'update:modelValue': [SignaturePayload | null] }>();

const mode = ref<'drawn' | 'typed'>(props.modelValue?.method ?? 'drawn');
const typed = ref(props.modelValue?.typedName ?? props.defaultName ?? '');
const canvas = ref<HTMLCanvasElement | null>(null);
const wrap = ref<HTMLElement | null>(null);
const hasInk = ref(false);
const strokes = ref(0);
let pad: SignaturePad | null = null;
let ro: ResizeObserver | null = null;
const touchDevice = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const emitDrawn = () => {
  if (!pad || pad.isEmpty()) {
    hasInk.value = false;
    emit('update:modelValue', null);
    return;
  }
  hasInk.value = true;
  emit('update:modelValue', { method: 'drawn', imageDataUrl: pad.toDataURL('image/png') });
};

const resize = () => {
  const c = canvas.value;
  if (!c || !pad) return;
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const w = c.offsetWidth, h = c.offsetHeight;
  if (!w || (c.width === Math.round(w * ratio) && c.height === Math.round(h * ratio))) return;
  const data = pad.toData();
  c.width = Math.round(w * ratio);
  c.height = Math.round(h * ratio);
  c.getContext('2d')?.scale(ratio, ratio);
  pad.clear();
  if (data.length) pad.fromData(data);
};

const initPad = async () => {
  await nextTick();
  if (!canvas.value || pad) return;
  pad = new SignaturePad(canvas.value, {
    penColor: '#0f2a4a',
    minWidth: 0.9,
    maxWidth: 2.8,
    velocityFilterWeight: 0.6,
    backgroundColor: 'rgba(255,255,255,0)',
  });
  pad.addEventListener('endStroke', () => {
    strokes.value = pad?.toData().length ?? 0;
    emitDrawn();
  });
  resize();
  if (props.modelValue?.method === 'drawn' && props.modelValue.imageDataUrl) {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    await pad.fromDataURL(props.modelValue.imageDataUrl, { ratio: 1, width: canvas.value.width / ratio, height: canvas.value.height / ratio });
    hasInk.value = true;
  }
  ro = new ResizeObserver(() => resize());
  if (wrap.value) ro.observe(wrap.value);
};

const destroyPad = () => {
  ro?.disconnect();
  ro = null;
  pad?.off();
  pad = null;
};

const clear = () => {
  pad?.clear();
  strokes.value = 0;
  emitDrawn();
};
const undo = () => {
  if (!pad) return;
  const data = pad.toData();
  data.pop();
  pad.fromData(data);
  strokes.value = data.length;
  emitDrawn();
};

const emitTyped = () => {
  const name = typed.value.trim().replace(/\s+/g, ' ');
  emit('update:modelValue', name.length >= 2 ? { method: 'typed', typedName: name } : null);
};

watch(mode, async (m) => {
  if (m === 'drawn') {
    await initPad();
    emitDrawn();
  } else {
    destroyPad();
    emitTyped();
  }
});
watch(typed, emitTyped);
watch(
  () => props.defaultName,
  (n) => {
    if (n && !typed.value) typed.value = n;
  },
);

onMounted(() => {
  if (mode.value === 'drawn') void initPad();
  else emitTyped();
});
onBeforeUnmount(destroyPad);

const tabs = computed(() => [
  { key: 'drawn' as const, label: t('signature.draw'), icon: 'pen' },
  { key: 'typed' as const, label: t('signature.type'), icon: 'type' },
]);
const onTabKey = (e: KeyboardEvent) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    mode.value = mode.value === 'drawn' ? 'typed' : 'drawn';
    nextTick(() => document.getElementById(`${props.idPrefix}-tab-${mode.value}`)?.focus());
  }
};
</script>

<template>
  <div class="qj-sig" :class="{ invalid }">
    <div class="qj-sig__tabs" role="tablist" :aria-label="t('consent.signatureTitle')" @keydown="onTabKey">
      <button
        v-for="tab in tabs"
        :id="`${idPrefix}-tab-${tab.key}`"
        :key="tab.key"
        type="button"
        role="tab"
        :aria-selected="mode === tab.key"
        :aria-controls="`${idPrefix}-panel`"
        :tabindex="mode === tab.key ? 0 : -1"
        @click="mode = tab.key"
      >
        <QIcon :name="tab.icon" :size="16" />{{ tab.label }}
      </button>
    </div>

    <div :id="`${idPrefix}-panel`" role="tabpanel" :aria-labelledby="`${idPrefix}-tab-${mode}`" class="qj-sig__panel">
      <template v-if="mode === 'drawn'">
        <div ref="wrap" class="qj-sig__pad">
          <canvas ref="canvas" role="img" :aria-label="t('signature.padLabel')" />
          <div class="qj-sig__line" aria-hidden="true"><span>✕</span></div>
          <p v-if="!hasInk" class="qj-sig__ph" aria-hidden="true">{{ touchDevice ? t('signature.drawHere') : t('signature.drawHereDesktop') }}</p>
        </div>
        <div class="qj-sig__tools">
          <button type="button" class="qj-btn qj-btn--text qj-btn--sm" :disabled="!strokes" @click="undo"><QIcon name="undo" :size="16" />{{ t('signature.undo') }}</button>
          <button type="button" class="qj-btn qj-btn--text qj-btn--sm" :disabled="!hasInk" @click="clear"><QIcon name="trash" :size="16" />{{ t('signature.clear') }}</button>
        </div>
      </template>
      <template v-else>
        <label :for="`${idPrefix}-typed`" class="qj-label" style="margin-bottom: 6px">{{ t('signature.typeLabel') }}</label>
        <input :id="`${idPrefix}-typed`" v-model="typed" class="qj-input" autocomplete="name" maxlength="80" />
        <div class="qj-sig__typed" aria-live="polite">
          <span class="qj-sig__typedlbl">{{ t('signature.preview') }}</span>
          <span class="qj-sig__script">{{ typed || ' ' }}</span>
          <div class="qj-sig__line" aria-hidden="true"><span>✕</span></div>
        </div>
      </template>
    </div>
    <p class="qj-hint" style="margin-top: 8px; display: flex; gap: 6px; align-items: center"><QIcon name="lock" :size="13" />{{ t('signature.legal') }}</p>
  </div>
</template>

<style>
.qj-sig__tabs { display: inline-flex; background: var(--cream-2); border-radius: 12px; padding: 4px; margin-bottom: 12px; }
.qj-sig__tabs button { border: 0; background: none; padding: 8px 16px; border-radius: 9px; font-weight: 600; font-size: 14px; color: var(--muted); display: inline-flex; gap: 6px; align-items: center; cursor: pointer; min-height: 40px; transition: all .2s; }
.qj-sig__tabs button[aria-selected='true'] { background: #fff; color: var(--navy); box-shadow: var(--shadow-1); }
.qj-sig__pad { position: relative; height: 190px; border: 1.5px dashed var(--line-2); border-radius: 14px; background: linear-gradient(#fff, #fdfcf9); touch-action: none; overflow: hidden; }
.qj-sig.invalid .qj-sig__pad, .qj-sig.invalid .qj-sig__typed { border-color: var(--err); }
.qj-sig__pad canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; z-index: 2; }
.qj-sig__line { position: absolute; left: 22px; right: 22px; bottom: 44px; border-bottom: 1.5px solid #cfc8b8; z-index: 1; pointer-events: none; }
.qj-sig__line span { position: absolute; left: -2px; bottom: 2px; color: #b8ae98; font-size: 14px; }
.qj-sig__ph { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; color: var(--faint); font-size: 13.5px; margin: 0; z-index: 1; pointer-events: none; }
.qj-sig__tools { display: flex; justify-content: flex-end; gap: 4px; margin-top: 4px; }
.qj-sig__typed { position: relative; margin-top: 12px; height: 130px; border: 1.5px dashed var(--line-2); border-radius: 14px; background: linear-gradient(#fff, #fdfcf9); display: flex; align-items: flex-end; padding: 0 28px 48px; overflow: hidden; }
.qj-sig__typed .qj-sig__line { bottom: 44px; }
.qj-sig__typedlbl { position: absolute; top: 10px; left: 14px; font-size: 11px; text-transform: uppercase; letter-spacing: .1em; color: var(--faint); font-weight: 600; }
.qj-sig__script { font-family: var(--script); font-size: clamp(30px, 8vw, 44px); color: var(--navy); line-height: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; position: relative; z-index: 2; transform: translateY(6px); }
</style>
