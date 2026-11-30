<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { t } from '../onboarding.i18n';

/**
 * 6 casillas con soporte de pegado (en cualquier casilla), autocompletado
 * del SMS (autocomplete="one-time-code") y retroceso entre casillas.
 */
const props = defineProps<{ modelValue: string; invalid?: boolean; disabled?: boolean; describedBy?: string }>();
const emit = defineEmits<{ 'update:modelValue': [string]; complete: [string] }>();

const LEN = 6;
const cells = ref<HTMLInputElement[]>([]);
const digits = ref<string[]>(Array.from({ length: LEN }, (_, i) => props.modelValue[i] ?? ''));

watch(
  () => props.modelValue,
  (v) => {
    if (v !== digits.value.join('')) digits.value = Array.from({ length: LEN }, (_, i) => v[i] ?? '');
  },
);

const commit = () => {
  const v = digits.value.join('');
  emit('update:modelValue', v);
  if (v.length === LEN && /^\d{6}$/.test(v)) emit('complete', v);
};

const fillFrom = (start: number, text: string) => {
  const d = text.replace(/\D/g, '').slice(0, LEN);
  if (!d) return;
  // pegar el código completo siempre llena desde la primera casilla
  const from = d.length >= LEN ? 0 : start;
  d.split('').forEach((c, i) => {
    if (from + i < LEN) digits.value[from + i] = c;
  });
  commit();
  nextTick(() => cells.value[Math.min(from + d.length, LEN - 1)]?.focus());
};

const onInput = (i: number, e: Event) => {
  const el = e.target as HTMLInputElement;
  const val = el.value;
  if (val.length > 1) return fillFrom(i, val); // autocompletado iOS/Android llega aquí
  digits.value[i] = val.replace(/\D/g, '');
  el.value = digits.value[i];
  commit();
  if (digits.value[i] && i < LEN - 1) cells.value[i + 1]?.focus();
};

const onKey = (i: number, e: KeyboardEvent) => {
  if (e.key === 'Backspace' && !digits.value[i] && i > 0) {
    e.preventDefault();
    digits.value[i - 1] = '';
    commit();
    cells.value[i - 1]?.focus();
  } else if (e.key === 'ArrowLeft' && i > 0) cells.value[i - 1]?.focus();
  else if (e.key === 'ArrowRight' && i < LEN - 1) cells.value[i + 1]?.focus();
};

const onPaste = (i: number, e: ClipboardEvent) => {
  e.preventDefault();
  fillFrom(i, e.clipboardData?.getData('text') ?? '');
};

const focus = () => cells.value[Math.min(digits.value.join('').length, LEN - 1)]?.focus();
defineExpose({ focus });
</script>

<template>
  <div class="qj-otp" role="group" :aria-label="t('otp.label')" :aria-describedby="describedBy">
    <input
      v-for="(_, i) in LEN"
      :key="i"
      :ref="(el) => (cells[i] = el as HTMLInputElement)"
      :value="digits[i]"
      class="qj-otp__cell"
      :class="{ filled: !!digits[i] }"
      type="text"
      inputmode="numeric"
      pattern="[0-9]*"
      :maxlength="i === 0 ? LEN : 1"
      :autocomplete="i === 0 ? 'one-time-code' : 'off'"
      :aria-label="t('otp.digit', { n: i + 1 })"
      :aria-invalid="invalid || undefined"
      :disabled="disabled"
      @input="onInput(i, $event)"
      @keydown="onKey(i, $event)"
      @paste="onPaste(i, $event)"
      @focus="($event.target as HTMLInputElement).select()"
    />
  </div>
</template>

<style>
.qj-otp { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; max-width: 380px; }
.qj-otp__cell { width: 100%; aspect-ratio: 0.86; min-height: 54px; text-align: center; font-size: 26px; font-weight: 600; font-variant-numeric: tabular-nums; border: 1.5px solid var(--line-2); border-radius: 12px; background: #fff; color: var(--navy); transition: border-color .15s, box-shadow .15s, transform .15s; caret-color: var(--gold); }
.qj-otp__cell:focus { outline: none; border-color: var(--navy); box-shadow: 0 0 0 4px rgba(15, 42, 74, .1); }
.qj-otp__cell.filled { border-color: #9fb0c4; background: #fbfcfe; }
.qj-otp__cell[aria-invalid='true'] { border-color: var(--err); animation: qj-shake .35s; }
@keyframes qj-shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
</style>
