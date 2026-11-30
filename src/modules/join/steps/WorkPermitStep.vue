<script setup lang="ts">
import { computed } from 'vue';
import ImageUpload from '../components/ImageUpload.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { t } from '../onboarding.i18n';
import { useStepForm } from '../useStepForm';
import { isFutureDate, isValidDate } from '../utils/validators';

/** Paso 6 (condicional): ciudadano/residente → no aplica; si no, EAD u otro. */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  if (d.needsPermit === undefined || d.needsPermit === null) {
    e.needsPermit = 'required';
    return e;
  }
  if (!d.needsPermit) return e;
  if (!d.permitType) e.permitType = 'required';
  if (d.permitType === 'other' && !String(d.permitTypeOther ?? '').trim()) e.permitTypeOther = 'required';
  if (!String(d.permitNumber ?? '').trim() && !d.permitNumberLast4) e.permitNumber = 'required';
  if (!d.permitExpiry) e.permitExpiry = 'required';
  else if (!isValidDate(d.permitExpiry)) e.permitExpiry = 'date';
  else if (!isFutureDate(d.permitExpiry)) e.permitExpiry = 'expired';
  if (!(d.fileIds ?? []).filter(Boolean).length) e.fileIds = 'file';
  return e;
};
const { d, err, blur, focus, submit, busy, formError } = useStepForm('work_permit', validate);
const next = async () => (await submit()) && emit('next');

// pregunta: ¿ciudadano o residente? Sí → needsPermit=false
const answer = computed(() => (d.value.needsPermit === undefined || d.value.needsPermit === null ? null : !d.value.needsPermit));
const setAnswer = (citizen: boolean) => {
  d.value.needsPermit = !citizen;
  if (!citizen && !d.value.permitType) d.value.permitType = 'ead';
};
const file = (i: number) => (d.value.fileIds ?? [])[i] ?? null;
const setFile = (i: number, id: string | null) => {
  const arr = [...(d.value.fileIds ?? [])];
  arr[i] = id;
  d.value.fileIds = arr.filter((x, idx) => x || idx < i);
};
const minExpiry = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('work_permit.title')" :subtitle="t('work_permit.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-fields">
      <fieldset class="qj-fieldset">
        <legend class="qj-label" style="font-size: 15.5px; line-height: 1.4">{{ t('work_permit.question') }}</legend>
        <div class="qj-choices qj-choices--2" role="radiogroup">
          <label v-for="opt in [true, false]" :key="String(opt)" class="qj-choice" :class="{ 'is-on': answer === opt }" :aria-invalid="!!err('needsPermit') || undefined">
            <input type="radio" name="citizen" :checked="answer === opt" @change="setAnswer(opt)" />
            <span class="mark" />
            <span>
              <span class="qj-choice__t">{{ opt ? t('common.yes') : t('common.no') }}</span>
              <span class="qj-choice__d">{{ opt ? t('work_permit.yesHelp') : t('work_permit.noHelp') }}</span>
            </span>
          </label>
        </div>
        <p v-if="err('needsPermit')" class="qj-err" style="margin-top: 6px"><QIcon name="alert" :size="15" />{{ err('needsPermit') }}</p>
      </fieldset>

      <Transition name="qj-pop" mode="out-in">
        <div v-if="answer === true" key="no" class="qj-note qj-note--secure"><QIcon name="checkCircle" /><span>{{ t('work_permit.notRequired') }}</span></div>
        <div v-else-if="answer === false" key="yes" class="qj-fields">
          <fieldset class="qj-fieldset">
            <legend class="qj-label">{{ t('work_permit.type') }}</legend>
            <div class="qj-choices">
              <label v-for="k in ['ead', 'other']" :key="k" class="qj-choice qj-choice--compact" :class="{ 'is-on': d.permitType === k }">
                <input v-model="d.permitType" type="radio" name="permitType" :value="k" />
                <span class="mark" />
                <span class="qj-choice__t">{{ t(`work_permit.types.${k}`) }}</span>
              </label>
            </div>
          </fieldset>
          <QField v-if="d.permitType === 'other'" id="work_permit-permitTypeOther" :label="t('work_permit.otherType')" :error="err('permitTypeOther')" v-slot="{ describedBy }">
            <input id="work_permit-permitTypeOther" v-model="d.permitTypeOther" class="qj-input" maxlength="80" :aria-describedby="describedBy" :aria-invalid="!!err('permitTypeOther') || undefined" @focus="focus" @blur="blur('permitTypeOther')" />
          </QField>
          <div class="qj-row qj-row--2">
            <QField id="work_permit-permitNumber" :label="t('work_permit.number')" :error="err('permitNumber')" :hint="d.permitNumberLast4 && !d.permitNumber ? t('identity.savedNumber', { l4: d.permitNumberLast4 }) : null" v-slot="{ describedBy }">
              <input id="work_permit-permitNumber" v-model="d.permitNumber" class="qj-input qj-input--mono" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" :aria-describedby="describedBy" :aria-invalid="!!err('permitNumber') || undefined" @focus="focus" @blur="blur('permitNumber')" />
            </QField>
            <QField id="work_permit-permitExpiry" :label="t('work_permit.expiry')" :error="err('permitExpiry')" v-slot="{ describedBy }">
              <input id="work_permit-permitExpiry" v-model="d.permitExpiry" type="date" class="qj-input" :min="minExpiry" :aria-describedby="describedBy" :aria-invalid="!!err('permitExpiry') || undefined" @focus="focus" @blur="blur('permitExpiry')" />
            </QField>
          </div>
          <div>
            <p class="qj-label" style="margin-bottom: 8px">{{ t('work_permit.files') }}</p>
            <div class="qj-row qj-row--2">
              <ImageUpload id="work_permit-fileIds" :model-value="file(0)" kind="work_permit" allow-pdf :label="t('work_permit.front')" :invalid="!!err('fileIds')" @update:model-value="setFile(0, $event)" />
              <ImageUpload v-if="file(0)" id="work_permit-file2" :model-value="file(1)" kind="work_permit" allow-pdf :label="t('work_permit.back')" @update:model-value="setFile(1, $event)" />
            </div>
            <p v-if="err('fileIds')" class="qj-err" style="margin-top: 8px"><QIcon name="alert" :size="15" />{{ err('fileIds') }}</p>
          </div>
        </div>
      </Transition>
    </div>
  </StepShell>
</template>
