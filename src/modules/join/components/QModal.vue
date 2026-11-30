<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';

/** Diálogo accesible propio (hoja inferior en celular, centrado en escritorio). */
const props = withDefaults(defineProps<{ open: boolean; title: string; dismissible?: boolean; wide?: boolean }>(), { dismissible: true });
const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
let lastFocus: HTMLElement | null = null;
const titleId = `qj-modal-${Math.random().toString(36).slice(2, 8)}`;

const focusables = () =>
  Array.from(panel.value?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? []).filter((el) => !el.hasAttribute('disabled'));

const onKey = (e: KeyboardEvent) => {
  if (!props.open) return;
  if (e.key === 'Escape' && props.dismissible) {
    e.stopPropagation();
    emit('close');
  }
  if (e.key === 'Tab') {
    const f = focusables();
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
};

watch(
  () => props.open,
  async (open) => {
    if (open) {
      lastFocus = document.activeElement as HTMLElement;
      document.addEventListener('keydown', onKey, true);
      document.body.style.overflow = 'hidden';
      await nextTick();
      (panel.value?.querySelector<HTMLElement>('[autofocus]') ?? focusables()[0] ?? panel.value)?.focus();
    } else {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = '';
      lastFocus?.focus?.();
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey, true);
  document.body.style.overflow = '';
});
</script>

<template>
  <Teleport to="body">
    <Transition name="qjm">
      <div v-if="open" class="qj qjm" @mousedown.self="dismissible && emit('close')">
        <div ref="panel" class="qjm__panel" :class="{ wide }" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <div class="qjm__grab" aria-hidden="true" />
          <header class="qjm__head">
            <h2 :id="titleId">{{ title }}</h2>
            <button v-if="dismissible" type="button" class="qjm__x" :aria-label="t('common.close')" @click="emit('close')"><QIcon name="x" :size="20" /></button>
          </header>
          <div class="qjm__body"><slot /></div>
          <footer v-if="$slots.footer" class="qjm__foot"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.qjm { position: fixed; inset: 0; z-index: 1000; min-height: 0; background: rgba(10, 24, 42, 0.5); display: flex; align-items: flex-end; justify-content: center; backdrop-filter: blur(2px); }
.qjm__panel { background: #fff; width: 100%; max-height: 92dvh; overflow: auto; border-radius: 22px 22px 0 0; padding: 8px 20px 20px; padding-bottom: max(20px, env(safe-area-inset-bottom)); box-shadow: var(--shadow-3); outline: none; }
.qjm__grab { width: 40px; height: 4px; border-radius: 9px; background: #d9d4c9; margin: 4px auto 10px; }
.qjm__head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 8px; }
.qjm__head h2 { font-family: var(--serif); font-size: 22px; font-weight: 600; line-height: 1.2; flex: 1; padding-top: 4px; }
.qjm__x { border: 0; background: var(--cream); width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; color: var(--navy); flex: none; }
.qjm__body { color: var(--ink-2); font-size: 15.5px; }
.qjm__foot { display: flex; flex-direction: column-reverse; gap: 10px; margin-top: 22px; }
@media (min-width: 640px) {
  .qjm { align-items: center; padding: 24px; }
  .qjm__panel { max-width: 460px; border-radius: 20px; padding: 26px 28px; }
  .qjm__panel.wide { max-width: 640px; }
  .qjm__grab { display: none; }
  .qjm__foot { flex-direction: row; justify-content: flex-end; }
}
.qjm-enter-active, .qjm-leave-active { transition: opacity .22s ease; }
.qjm-enter-active .qjm__panel, .qjm-leave-active .qjm__panel { transition: transform .3s cubic-bezier(.22,.8,.24,1); }
.qjm-enter-from, .qjm-leave-to { opacity: 0; }
.qjm-enter-from .qjm__panel, .qjm-leave-to .qjm__panel { transform: translateY(40px); }
</style>
