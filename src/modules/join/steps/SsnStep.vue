<script setup lang="ts">
import { computed } from 'vue';
import ImageUpload from '../components/ImageUpload.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import SecretInput from '../components/SecretInput.vue';
import StepShell from '../components/StepShell.vue';
import { t } from '../onboarding.i18n';
import { useStepForm } from '../useStepForm';
import { digits, formatTaxId, isValidEin, isValidItin, isValidSsn } from '../utils/validators';

/** Paso 5: SSN / ITIN / EIN. Solo en memoria; se envía cuando es válido y coincide. */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const checkNum = (type: string, v: string) => (type === 'itin' ? isValidItin(v) : type === 'ein' ? isValidEin(v) : isValidSsn(v));

const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  const type = d.taxIdType ?? 'ssn';
  const v = String(d.taxId ?? '');
  if (!v && d.ssnLast4) return e; // ya guardado en el servidor
  if (!v) e.taxId = 'required';
  else if (!checkNum(type, v)) e.taxId = type;
  if (!e.taxId && digits(d.taxIdConfirm) !== digits(v)) e.taxIdConfirm = d.taxIdConfirm ? 'mismatch' : 'required';
  return e;
};
const { d, err, blur, submit, busy, formError, touched } = useStepForm('ssn', validate);
if (!d.value.taxIdType) d.value.taxIdType = 'ssn';
const next = async () => (await submit()) && emit('next');

const type = computed<'ssn' | 'itin' | 'ein'>(() => d.value.taxIdType ?? 'ssn');
const fmt = (v: string) => formatTaxId(v, type.value);
const numberValid = computed(() => !!d.value.taxId && checkNum(type.value, d.value.taxId));
const confirmOk = computed(() => numberValid.value && digits(d.value.taxIdConfirm) === digits(d.value.taxId));
const setType = (k: string) => {
  d.value.taxIdType = k;
  d.value.taxId = d.value.taxId ? formatTaxId(d.value.taxId, k as any) : '';
  d.value.taxIdConfirm = d.value.taxIdConfirm ? formatTaxId(d.value.taxIdConfirm, k as any) : '';
  touched.delete('taxId');
};
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('ssn.title')" :subtitle="t('ssn.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-fields">
      <fieldset class="qj-fieldset">
        <legend class="qj-label">{{ t('ssn.type') }}</legend>
        <div class="qj-choices" role="radiogroup">
          <label v-for="k in ['ssn', 'itin', 'ein']" :key="k" class="qj-choice" :class="{ 'is-on': type === k }">
            <input type="radio" name="taxIdType" :value="k" :checked="type === k" @change="setType(k)" />
            <span class="mark" />
            <span>
              <span class="qj-choice__t">{{ t(`ssn.types.${k}`) }}</span>
              <span class="qj-choice__d">{{ t(`ssn.typeHelp.${k}`) }}</span>
            </span>
          </label>
        </div>
      </fieldset>

      <div v-if="d.ssnLast4 && !d.taxId" class="qj-note qj-note--secure">
        <QIcon name="lock" />
        <span>{{ t('ssn.savedNumber', { l4: d.ssnLast4 }) }}</span>
      </div>

      <div class="qj-row qj-row--2">
        <QField id="ssn-taxId" :label="t('ssn.number')" :error="err('taxId')" v-slot="{ describedBy }">
          <SecretInput id="ssn-taxId" v-model="d.taxId" :format="fmt" :maxlength="11" :placeholder="type === 'ein' ? '12-3456789' : d.ssnLast4 ? `•••-••-${d.ssnLast4}` : '123-45-6789'" :described-by="describedBy" :invalid="!!err('taxId')" :valid="numberValid" @blur="blur('taxId')" />
        </QField>
        <QField id="ssn-taxIdConfirm" :label="t('ssn.confirm')" :error="err('taxIdConfirm')" :ok="confirmOk ? t('common.match') : null" v-slot="{ describedBy }">
          <SecretInput id="ssn-taxIdConfirm" v-model="d.taxIdConfirm" :format="fmt" :maxlength="11" :described-by="describedBy" :invalid="!!err('taxIdConfirm')" :valid="confirmOk" @blur="blur('taxIdConfirm')" />
        </QField>
      </div>
      <p class="qj-lock"><QIcon name="shield" :size="14" />{{ t('ssn.notStored') }}</p>

      <details class="qj-details">
        <summary><QIcon name="info" :size="16" />{{ t('ssn.whyTitle') }}</summary>
        <p>{{ t('ssn.why') }}</p>
      </details>

      <section class="qj-section" style="margin-top: 4px">
        <h2 class="qj-section__title">{{ t('ssn.cardPhoto') }} <span class="qj-muted qj-small" style="font-weight: 400">({{ t('common.optional') }})</span></h2>
        <div style="max-width: 360px">
          <ImageUpload id="ssn-cardFileId" v-model="d.cardFileId" kind="ssn_card" :label="t('ssn.cardPhoto')" />
        </div>
      </section>
    </div>
  </StepShell>
</template>

<style>
.qj-details { border: 1px solid var(--line); border-radius: 12px; background: #fbfaf7; padding: 0 14px; }
.qj-details summary { cursor: pointer; padding: 12px 0; font-weight: 600; font-size: 14.5px; color: var(--navy); display: flex; gap: 8px; align-items: center; list-style: none; }
.qj-details summary::-webkit-details-marker { display: none; }
.qj-details summary::after { content: '+'; margin-left: auto; font-size: 18px; color: var(--muted); }
.qj-details[open] summary::after { content: '–'; }
.qj-details p { margin: 0 0 14px; font-size: 14px; color: var(--ink-2); }
</style>
