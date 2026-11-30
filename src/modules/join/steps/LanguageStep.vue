<script setup lang="ts">
import StepShell from '../components/StepShell.vue';
import { lang, setLang, t } from '../onboarding.i18n';
import { useApplicantStore } from '../onboarding.store';
import type { Lang } from '../onboarding.types';

defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();
const store = useApplicantStore();

const pick = (l: Lang) => {
  setLang(l);
  store.drafts.language = { ...store.drafts.language, language: l };
  store.touch('language');
};
const next = async () => {
  store.drafts.language = { ...store.drafts.language, language: lang.value };
  await store.completeStep('language');
  emit('next');
};
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('language.title')" :subtitle="t('language.subtitle')" hide-back @next="next">
    <div class="qj-choices qj-choices--2" role="radiogroup" :aria-label="t('language.title')">
      <label v-for="l in (['en', 'es'] as Lang[])" :key="l" class="qj-choice" :class="{ 'is-on': lang === l }">
        <input type="radio" name="qj-lang-step" :checked="lang === l" @change="pick(l)" />
        <span class="mark" />
        <span class="qj-choice__t">{{ l === 'en' ? 'English' : 'Español' }}</span>
      </label>
    </div>
  </StepShell>
</template>
