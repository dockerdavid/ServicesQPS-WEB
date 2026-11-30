<script setup lang="ts">
import { ref } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';

/**
 * Descarga la copia firmada (PDF) de un documento del aspirante. La URL
 * firmada vence a los 5 minutos, así que se pide una nueva en cada clic.
 */
const props = withDefaults(defineProps<{ code: string; label?: string; small?: boolean }>(), { label: undefined, small: false });

const busy = ref(false);
const error = ref<string | null>(null);

const download = async () => {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    if (!(await OnboardingServices.downloadSigned(props.code))) error.value = t('errors.docNotReady');
  } catch (e) {
    error.value = classifyError(e).kind === 'network' ? t('errors.network') : t('errors.generic');
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <span class="qj-docbtn">
    <button type="button" class="qj-btn qj-btn--ghost" :class="{ 'qj-btn--sm': small }" :disabled="busy" :aria-busy="busy || undefined" @click="download">
      <span v-if="busy" class="qj-spinner" /><QIcon v-else name="download" :size="16" />{{ label ?? t('common.download') }}
    </button>
    <small v-if="error" class="qj-err" role="alert">{{ error }}</small>
  </span>
</template>

<style>
.qj-docbtn { display: inline-flex; flex-direction: column; align-items: center; gap: 4px; }
</style>
