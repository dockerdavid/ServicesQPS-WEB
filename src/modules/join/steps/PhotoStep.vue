<script setup lang="ts">
import ImageUpload from '../components/ImageUpload.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { t, tl } from '../onboarding.i18n';
import { useStepForm } from '../useStepForm';

defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();
const { d, err, submit, busy, formError } = useStepForm('photo', (v): Record<string, string> => (v.fileId ? {} : { fileId: 'file' }));
const next = async () => (await submit()) && emit('next');
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('photo.title')" :subtitle="t('photo.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-photo">
      <ImageUpload id="photo-fileId" v-model="d.fileId" kind="profile_photo" guide="face" round :label="t('photo.take')" :invalid="!!err('fileId')" :described-by="err('fileId') ? 'photo-err' : 'photo-tips'" />
      <p v-if="err('fileId')" id="photo-err" class="qj-err qj-center" style="justify-content: center"><QIcon name="alert" :size="15" />{{ err('fileId') }}</p>
      <ul id="photo-tips" class="qj-tips qj-tips--2">
        <li v-for="tip in tl('photo.tips')" :key="tip"><QIcon name="check" :size="16" :stroke="2.5" />{{ tip }}</li>
      </ul>
    </div>
  </StepShell>
</template>

<style>
.qj-photo { display: grid; gap: 22px; }
.qj-photo .qj-tips { background: #fbfaf7; border: 1px solid var(--line); border-radius: 14px; padding: 16px; }
</style>
