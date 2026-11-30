<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';

const props = defineProps<{ status: 'idle' | 'pending' | 'saving' | 'saved' | 'offline' | 'error'; savedAt: number | null }>();

const now = ref(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 5000);
onBeforeUnmount(() => clearInterval(timer));

const ago = computed(() => {
  if (!props.savedAt) return '';
  const s = Math.max(0, Math.round((now.value - props.savedAt) / 1000));
  if (s < 10) return t('save.justNow');
  if (s < 60) return t('save.secondsAgo', { n: s });
  return t('save.minutesAgo', { n: Math.round(s / 60) });
});

const label = computed(() => {
  switch (props.status) {
    case 'saving': return t('save.saving');
    case 'pending': return t('save.pending');
    case 'offline': return t('save.offline');
    case 'error': return t('save.error');
    case 'saved': return t('save.savedAgo', { t: ago.value });
    default: return '';
  }
});
</script>

<template>
  <span class="qj-save" :class="`is-${status}`" role="status" aria-live="polite">
    <template v-if="status !== 'idle'">
      <QIcon v-if="status === 'offline'" name="wifiOff" :size="14" />
      <QIcon v-else-if="status === 'saved'" name="check" :size="14" style="color: var(--ok)" />
      <span v-else class="dot" />
      <span>{{ label }}</span>
    </template>
  </span>
</template>
