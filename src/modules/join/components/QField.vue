<script setup lang="ts">
import { computed } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';

/**
 * Etiqueta + control + ayuda/error. El control (slot) recibe `describedBy`
 * para aria-describedby y debe usar :id="id" :aria-invalid="!!error".
 */
const props = defineProps<{ id: string; label: string; error?: string | null; hint?: string | null; ok?: string | null; optional?: boolean }>();
const describedBy = computed(
  () => [props.error ? `${props.id}-err` : '', props.ok && !props.error ? `${props.id}-ok` : '', props.hint ? `${props.id}-hint` : ''].filter(Boolean).join(' ') || undefined,
);
</script>

<template>
  <div class="qj-field">
    <label :for="id" class="qj-label">
      {{ label }}<span v-if="optional" class="opt">({{ t('common.optional') }})</span>
    </label>
    <slot :described-by="describedBy" />
    <Transition name="qj-pop">
      <p v-if="error" :id="`${id}-err`" class="qj-err"><QIcon name="alert" :size="15" />{{ error }}</p>
      <p v-else-if="ok" :id="`${id}-ok`" class="qj-okmsg"><QIcon name="checkCircle" :size="15" />{{ ok }}</p>
    </Transition>
    <p v-if="hint" :id="`${id}-hint`" class="qj-hint">{{ hint }}</p>
  </div>
</template>
