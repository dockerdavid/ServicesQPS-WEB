<script setup lang="ts">
import { ref } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';

/**
 * Campo numérico enmascarado con Mostrar/Ocultar. No usa autocompletado ni
 * gestores de contraseñas y nunca se persiste (vive solo en memoria).
 */
const props = defineProps<{
  id: string;
  modelValue?: string | null;
  describedBy?: string;
  invalid?: boolean;
  valid?: boolean;
  placeholder?: string;
  maxlength?: number;
  format?: (v: string) => string;
}>();
const emit = defineEmits<{ 'update:modelValue': [string]; blur: [] }>();
const visible = ref(false);

const onInput = (e: Event) => {
  const el = e.target as HTMLInputElement;
  const v = props.format ? props.format(el.value) : el.value;
  if (v !== el.value) el.value = v;
  emit('update:modelValue', v);
};
</script>

<template>
  <div class="qj-inputwrap">
    <input
      :id="id"
      :value="modelValue ?? ''"
      class="qj-input qj-input--mono"
      :class="{ 'is-valid': valid }"
      :type="visible ? 'text' : 'password'"
      inputmode="numeric"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      data-1p-ignore
      data-lpignore="true"
      data-form-type="other"
      :maxlength="maxlength"
      :placeholder="placeholder"
      :aria-describedby="describedBy"
      :aria-invalid="invalid || undefined"
      @input="onInput"
      @blur="emit('blur')"
    />
    <button type="button" class="qj-inputwrap__btn" :aria-pressed="visible" :aria-controls="id" @click="visible = !visible">
      <QIcon :name="visible ? 'eyeOff' : 'eye'" :size="16" />{{ visible ? t('common.hide') : t('common.show') }}
    </button>
  </div>
</template>
