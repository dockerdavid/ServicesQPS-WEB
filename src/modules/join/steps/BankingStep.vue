<script setup lang="ts">
import { computed } from 'vue';
import ImageUpload from '../components/ImageUpload.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import SecretInput from '../components/SecretInput.vue';
import StepShell from '../components/StepShell.vue';
import { t } from '../onboarding.i18n';
import { useStepForm } from '../useStepForm';
import { bankHintFor } from '../utils/bank-hints';
import { digits, isValidAba, isValidAccount } from '../utils/validators';

/** Paso 7: depósito directo. Routing con checksum ABA en vivo. */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  if (!String(d.bankName ?? '').trim()) e.bankName = 'required';
  if (!String(d.accountHolderName ?? '').trim()) e.accountHolderName = 'required';
  const r = String(d.routingNumber ?? '');
  if (!r && !d.routingLast4) e.routingNumber = 'required';
  else if (r && !isValidAba(r)) e.routingNumber = 'aba';
  const a = String(d.accountNumber ?? '');
  if (!a && !d.accountLast4) e.accountNumber = 'required';
  else if (a && !isValidAccount(a)) e.accountNumber = 'account';
  else if (a && digits(a) !== digits(d.accountNumberConfirm)) e.accountNumberConfirm = d.accountNumberConfirm ? 'mismatch' : 'required';
  if (!d.accountType) e.accountType = 'required';
  return e;
};
const { store, d, err, blur, focus, submit, busy, formError } = useStepForm('banking', validate);
const next = async () => (await submit()) && emit('next');

// prellenar titular con el nombre de la cuenta
if (!d.value.accountHolderName) {
  const acc = store.drafts.account ?? {};
  const name = [acc.firstName, acc.lastName].filter(Boolean).join(' ').trim();
  if (name) d.value.accountHolderName = name;
}

const onlyDigits = (max: number) => (v: string) => digits(v).slice(0, max);
const routingValid = computed(() => digits(d.value.routingNumber).length === 9 && isValidAba(d.value.routingNumber));
// error del routing en vivo apenas se escriben los 9 dígitos
const routingErr = computed(() => (digits(d.value.routingNumber).length === 9 && !routingValid.value ? t('errors.aba') : err('routingNumber')));
const hint = computed(() => (routingValid.value ? bankHintFor(digits(d.value.routingNumber)) : null));
const showHint = computed(() => !!hint.value && String(d.value.bankName ?? '').trim().toLowerCase() !== hint.value!.toLowerCase());
const accountOk = computed(() => isValidAccount(d.value.accountNumber ?? '') && digits(d.value.accountNumber) === digits(d.value.accountNumberConfirm));
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('banking.title')" :subtitle="t('banking.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-note qj-note--warn" style="margin-bottom: 22px">
      <QIcon name="shield" :size="20" />
      <span><strong>{{ t('banking.warnTitle') }}</strong>{{ t('banking.warnBody') }}</span>
    </div>

    <div class="qj-fields">
      <div class="qj-row qj-row--2">
        <QField id="banking-routingNumber" :label="t('banking.routing')" :error="routingErr" :ok="routingValid ? t('banking.routingOk') : null" :hint="d.routingLast4 && !d.routingNumber ? t('banking.savedRouting', { l4: d.routingLast4 }) : t('banking.routingHint')" v-slot="{ describedBy }">
          <SecretInput id="banking-routingNumber" v-model="d.routingNumber" :format="onlyDigits(9)" :maxlength="9" :placeholder="d.routingLast4 ? `•••••${d.routingLast4}` : '000000000'" :described-by="describedBy" :invalid="!!routingErr" :valid="routingValid" @blur="blur('routingNumber')" />
        </QField>
        <QField id="banking-bankName" :label="t('banking.bankName')" :error="err('bankName')" v-slot="{ describedBy }">
          <input id="banking-bankName" v-model="d.bankName" class="qj-input" autocomplete="off" maxlength="80" :aria-describedby="[describedBy, showHint ? 'banking-hint' : ''].filter(Boolean).join(' ') || undefined" :aria-invalid="!!err('bankName') || undefined" @focus="focus" @blur="blur('bankName')" />
          <Transition name="qj-pop">
            <p v-if="showHint" id="banking-hint" class="qj-bankhint">
              <QIcon name="sparkle" :size="14" />{{ t('banking.bankHint', { bank: hint! }) }}
              <button type="button" class="qj-btn qj-btn--text qj-btn--sm" @click="d.bankName = hint">{{ t('banking.useHint') }}</button>
            </p>
          </Transition>
        </QField>
      </div>

      <div class="qj-row qj-row--2">
        <QField id="banking-accountNumber" :label="t('banking.account')" :error="err('accountNumber')" :hint="d.accountLast4 && !d.accountNumber ? t('banking.savedAccount', { l4: d.accountLast4 }) : null" v-slot="{ describedBy }">
          <SecretInput id="banking-accountNumber" v-model="d.accountNumber" :format="onlyDigits(17)" :maxlength="17" :placeholder="d.accountLast4 ? `••••${d.accountLast4}` : ''" :described-by="describedBy" :invalid="!!err('accountNumber')" @blur="blur('accountNumber')" />
        </QField>
        <QField id="banking-accountNumberConfirm" :label="t('banking.accountConfirm')" :error="err('accountNumberConfirm')" :ok="accountOk ? t('common.match') : null" v-slot="{ describedBy }">
          <SecretInput id="banking-accountNumberConfirm" v-model="d.accountNumberConfirm" :format="onlyDigits(17)" :maxlength="17" :described-by="describedBy" :invalid="!!err('accountNumberConfirm')" :valid="accountOk" @blur="blur('accountNumberConfirm')" />
        </QField>
      </div>

      <div class="qj-checkimg" aria-hidden="true">
        <svg viewBox="0 0 320 70" width="100%" height="70">
          <rect x="1" y="1" width="318" height="68" rx="8" fill="#fbfaf7" stroke="#e3dfd5" />
          <text x="16" y="50" font-family="monospace" font-size="14" fill="#0f2a4a">⑆<tspan fill="#b8860b" font-weight="700">123456789</tspan>⑆ <tspan fill="#24486e" font-weight="700">000123456789</tspan>⑈ 0101</text>
          <text x="16" y="24" font-family="sans-serif" font-size="10" fill="#8a93a1">{{ t('banking.routing') }} → </text>
          <text x="150" y="24" font-family="sans-serif" font-size="10" fill="#8a93a1">{{ t('banking.account') }} →</text>
        </svg>
      </div>

      <QField id="banking-accountHolderName" :label="t('banking.holder')" :error="err('accountHolderName')" :hint="t('banking.holderHint')" v-slot="{ describedBy }">
        <input id="banking-accountHolderName" v-model="d.accountHolderName" class="qj-input" autocomplete="name" maxlength="100" :aria-describedby="describedBy" :aria-invalid="!!err('accountHolderName') || undefined" @focus="focus" @blur="blur('accountHolderName')" />
      </QField>

      <fieldset class="qj-fieldset">
        <legend class="qj-label">{{ t('banking.accountType') }}</legend>
        <div class="qj-choices qj-choices--2">
          <label v-for="k in ['checking', 'savings']" :key="k" class="qj-choice qj-choice--compact" :class="{ 'is-on': d.accountType === k }" :aria-invalid="!!err('accountType') || undefined">
            <input v-model="d.accountType" type="radio" name="accountType" :value="k" />
            <span class="mark" />
            <span class="qj-choice__t">{{ t(`banking.types.${k}`) }}</span>
          </label>
        </div>
        <p v-if="err('accountType')" class="qj-err" style="margin-top: 6px"><QIcon name="alert" :size="15" />{{ err('accountType') }}</p>
      </fieldset>

      <p class="qj-lock"><QIcon name="lock" :size="14" />{{ t('ssn.notStored') }}</p>

      <section class="qj-section" style="margin-top: 4px">
        <h2 class="qj-section__title">{{ t('banking.proof') }} <span class="qj-muted qj-small" style="font-weight: 400">({{ t('common.optional') }})</span></h2>
        <p class="qj-muted qj-small" style="margin: 0 0 8px">{{ t('banking.proofHint') }}</p>
        <div style="max-width: 360px">
          <ImageUpload id="banking-proof" kind="bank_proof" allow-pdf :label="t('banking.proof')" />
        </div>
      </section>
    </div>
  </StepShell>
</template>

<style>
.qj-bankhint { display: flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--navy-3); margin: 0; flex-wrap: wrap; }
.qj-bankhint .qj-btn { min-height: 32px; padding: 0 6px; }
.qj-checkimg { border-radius: 10px; overflow: hidden; }
</style>
