<script setup lang="ts">
import { onMounted, ref } from 'vue';
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';

/** Marco común de cada paso: encabezado, formulario y pie con Atrás / Continuar. */
withDefaults(
  defineProps<{
    eyebrow?: string;
    title: string;
    subtitle?: string;
    nextLabel?: string;
    busy?: boolean;
    nextDisabled?: boolean;
    hideBack?: boolean;
    hideNext?: boolean;
    formError?: string | null;
  }>(),
  { busy: false },
);
const emit = defineEmits<{ back: []; next: [] }>();

const heading = ref<HTMLElement | null>(null);
onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>

<template>
  <form class="qj-step" novalidate @submit.prevent="!busy && emit('next')">
    <p v-if="eyebrow" class="qj-step__eyebrow">{{ eyebrow }}</p>
    <h1 ref="heading" class="qj-step__title" tabindex="-1">{{ title }}</h1>
    <p v-if="subtitle" class="qj-step__sub">{{ subtitle }}</p>

    <slot />

    <Transition name="qj-pop">
      <div v-if="formError" class="qj-note qj-note--err" role="alert" style="margin-top: 20px">
        <QIcon name="alert" />
        <span>{{ formError }}</span>
      </div>
    </Transition>

    <div v-if="!hideNext || !hideBack" class="qj-footer">
      <button v-if="!hideBack" type="button" class="qj-btn qj-btn--ghost" :aria-label="t('common.back')" @click="emit('back')">
        <QIcon name="chevronLeft" /><span class="qj-backlbl">{{ t('common.back') }}</span>
      </button>
      <span v-else />
      <button v-if="!hideNext" type="submit" class="qj-btn qj-btn--primary" :disabled="busy || nextDisabled" :aria-busy="busy">
        <span v-if="busy" class="qj-spinner" aria-hidden="true" />
        {{ nextLabel ?? t('common.continue') }}
        <QIcon v-if="!busy" name="arrowRight" />
      </button>
    </div>
  </form>
</template>

<style>
@media (max-width: 719px) { .qj-backlbl { display: none; } .qj-footer > .qj-btn--ghost { width: 56px; padding: 0; flex: none; } }
</style>
