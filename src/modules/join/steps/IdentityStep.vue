<script setup lang="ts">
import { computed } from 'vue';
import ImageUpload from '../components/ImageUpload.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { t, tl } from '../onboarding.i18n';
import { useApplicantStore } from '../onboarding.store';
import { useStepForm } from '../useStepForm';
import { COUNTRIES, US_STATES } from '../utils/us-states';
import { ageFrom, isFutureDate, isValidDate, isValidZip } from '../utils/validators';

defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const store = useApplicantStore();
const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  if (!d.idType) e.idType = 'required';
  if (!String(d.idNumber ?? '').trim() && !d.idNumberLast4) e.idNumber = 'required';
  if (d.idType === 'passport') { if (!d.issuingCountry) e.issuingCountry = 'required'; }
  else if (!d.issuingState) e.issuingState = 'required';
  if (!d.idExpiration) e.idExpiration = 'required';
  else if (!isValidDate(d.idExpiration)) e.idExpiration = 'date';
  else if (!isFutureDate(d.idExpiration)) e.idExpiration = 'expired';
  if (!d.dateOfBirth) {
    if (!d.dateOfBirthSet) e.dateOfBirth = 'required';
  } else if (!isValidDate(d.dateOfBirth)) e.dateOfBirth = 'date';
  else if ((ageFrom(d.dateOfBirth) ?? 0) < 18) e.dateOfBirth = 'under18';
  if (!String(d.street ?? '').trim()) e.street = 'required';
  if (!String(d.city ?? '').trim()) e.city = 'required';
  if (!d.state) e.state = 'required';
  if (!String(d.zip ?? '').trim()) e.zip = 'required';
  else if (!isValidZip(d.zip)) e.zip = 'zip';
  if (!store.fileOf('id_front')) e.id_front = 'file';
  if (d.idType !== 'passport' && !store.fileOf('id_back')) e.id_back = 'file';
  return e;
};
const { d, err, blur, focus, submit, busy, formError } = useStepForm('identity', validate);
const next = async () => (await submit()) && emit('next');

const today = new Date();
const ymd = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
const maxDob = ymd(new Date(today.getFullYear() - 18, today.getMonth(), today.getDate()));
const minExpiry = ymd(new Date(today.getTime() + 86400000));
const isPassport = computed(() => d.value.idType === 'passport');

const setType = (v: string) => {
  d.value.idType = v;
  if (v === 'passport' && !d.value.issuingCountry) d.value.issuingCountry = 'United States';
};
const onZip = (e: Event) => {
  const el = e.target as HTMLInputElement;
  d.value.zip = el.value.replace(/[^\d-]/g, '').slice(0, 10);
  el.value = d.value.zip;
};
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('identity.title')" :subtitle="t('identity.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-fields">
      <fieldset class="qj-fieldset">
        <legend class="qj-label">{{ t('identity.docType') }}</legend>
        <div class="qj-choices qj-choices--3" role="radiogroup">
          <label v-for="k in ['driver_license', 'state_id', 'passport']" :key="k" class="qj-choice qj-choice--compact" :class="{ 'is-on': d.idType === k }" :aria-invalid="!!err('idType') || undefined">
            <input type="radio" name="idType" :value="k" :checked="d.idType === k" @change="setType(k)" />
            <span class="mark" />
            <span class="qj-choice__t">{{ t(`identity.types.${k}`) }}</span>
          </label>
        </div>
        <p v-if="err('idType')" class="qj-err" style="margin-top: 6px"><QIcon name="alert" :size="15" />{{ err('idType') }}</p>
      </fieldset>

      <template v-if="d.idType">
        <div class="qj-row qj-row--2">
          <QField id="identity-idNumber" :label="t('identity.idNumber')" :error="err('idNumber')" :hint="d.idNumberLast4 && !d.idNumber ? t('identity.savedNumber', { l4: d.idNumberLast4 }) : null" v-slot="{ describedBy }">
            <div class="qj-inputwrap qj-inputwrap--prefix">
              <span class="qj-prefix" aria-hidden="true"><QIcon name="lock" :size="15" /></span>
              <input id="identity-idNumber" v-model="d.idNumber" class="qj-input qj-input--mono" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" :placeholder="d.idNumberLast4 ? `•••• ${d.idNumberLast4}` : ''" :aria-describedby="describedBy" :aria-invalid="!!err('idNumber') || undefined" @focus="focus" @blur="blur('idNumber')" />
            </div>
          </QField>
          <QField v-if="!isPassport" id="identity-issuingState" :label="t('identity.issuingState')" :error="err('issuingState')" v-slot="{ describedBy }">
            <select id="identity-issuingState" v-model="d.issuingState" class="qj-select" :aria-describedby="describedBy" :aria-invalid="!!err('issuingState') || undefined" @blur="blur('issuingState')">
              <option value="" disabled>{{ t('common.select') }}</option>
              <option v-for="s in US_STATES" :key="s.code" :value="s.code">{{ s.name }}</option>
            </select>
          </QField>
          <QField v-else id="identity-issuingCountry" :label="t('identity.issuingCountry')" :error="err('issuingCountry')" v-slot="{ describedBy }">
            <input id="identity-issuingCountry" v-model="d.issuingCountry" class="qj-input" list="qj-countries" autocomplete="country-name" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('issuingCountry') || undefined" @focus="focus" @blur="blur('issuingCountry')" />
            <datalist id="qj-countries"><option v-for="c in COUNTRIES" :key="c" :value="c" /></datalist>
          </QField>
        </div>
        <div class="qj-row qj-row--2">
          <QField id="identity-idExpiration" :label="t('identity.expiry')" :error="err('idExpiration')" v-slot="{ describedBy }">
            <input id="identity-idExpiration" v-model="d.idExpiration" type="date" class="qj-input" :min="minExpiry" max="2100-12-31" :aria-describedby="describedBy" :aria-invalid="!!err('idExpiration') || undefined" @focus="focus" @blur="blur('idExpiration')" />
          </QField>
          <QField id="identity-dateOfBirth" :label="t('identity.dob')" :error="err('dateOfBirth')" :hint="d.dateOfBirthSet && !d.dateOfBirth ? t('identity.savedDob') : null" v-slot="{ describedBy }">
            <input id="identity-dateOfBirth" v-model="d.dateOfBirth" type="date" class="qj-input" autocomplete="bday" min="1920-01-01" :max="maxDob" :aria-describedby="describedBy" :aria-invalid="!!err('dateOfBirth') || undefined" @focus="focus" @blur="blur('dateOfBirth')" />
          </QField>
        </div>

        <section class="qj-section" style="margin-top: 8px">
          <h2 class="qj-section__title"><QIcon name="camera" :size="17" />{{ t('identity.photosTitle') }}</h2>
          <div class="qj-row" :class="{ 'qj-row--2': !isPassport }">
            <ImageUpload id="identity-id_front" kind="id_front" :label="isPassport ? t('identity.passportPage') : t('identity.front')" :invalid="!!err('id_front')" />
            <ImageUpload v-if="!isPassport" id="identity-id_back" kind="id_back" :label="t('identity.back')" :invalid="!!err('id_back')" />
          </div>
          <p v-if="err('id_front') || err('id_back')" class="qj-err" style="margin-top: 8px"><QIcon name="alert" :size="15" />{{ err('id_front') || err('id_back') }}</p>
          <ul class="qj-tips qj-tips--2 qj-tipbox">
            <li v-for="tip in tl('identity.tips')" :key="tip"><QIcon name="check" :size="16" :stroke="2.5" />{{ tip }}</li>
          </ul>
        </section>
      </template>

      <section class="qj-section" style="margin-top: 8px">
        <h2 class="qj-section__title"><QIcon name="user" :size="17" />{{ t('identity.addressTitle') }}</h2>
        <div class="qj-fields">
          <QField id="identity-street" :label="t('identity.street')" :error="err('street')" v-slot="{ describedBy }">
            <input id="identity-street" v-model="d.street" class="qj-input" autocomplete="address-line1" maxlength="120" :aria-describedby="describedBy" :aria-invalid="!!err('street') || undefined" @focus="focus" @blur="blur('street')" />
          </QField>
          <QField id="identity-apt" :label="t('identity.apt')" optional v-slot="{ describedBy }">
            <input id="identity-apt" v-model="d.apt" class="qj-input" autocomplete="address-line2" maxlength="40" :aria-describedby="describedBy" @focus="focus" @blur="blur('apt')" />
          </QField>
          <div class="qj-row qj-row--3">
            <QField id="identity-city" :label="t('identity.city')" :error="err('city')" v-slot="{ describedBy }">
              <input id="identity-city" v-model="d.city" class="qj-input" autocomplete="address-level2" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('city') || undefined" @focus="focus" @blur="blur('city')" />
            </QField>
            <QField id="identity-state" :label="t('identity.state')" :error="err('state')" v-slot="{ describedBy }">
              <select id="identity-state" v-model="d.state" class="qj-select" autocomplete="address-level1" :aria-describedby="describedBy" :aria-invalid="!!err('state') || undefined" @blur="blur('state')">
                <option value="" disabled>{{ t('common.select') }}</option>
                <option v-for="s in US_STATES" :key="s.code" :value="s.code">{{ s.name }}</option>
              </select>
            </QField>
            <QField id="identity-zip" :label="t('identity.zip')" :error="err('zip')" v-slot="{ describedBy }">
              <input id="identity-zip" :value="d.zip" class="qj-input qj-input--mono" inputmode="numeric" autocomplete="postal-code" maxlength="10" :aria-describedby="describedBy" :aria-invalid="!!err('zip') || undefined" @input="onZip" @focus="focus" @blur="blur('zip')" />
            </QField>
          </div>
        </div>
      </section>
    </div>
  </StepShell>
</template>

<style>
.qj-fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.qj-fieldset > legend { margin-bottom: 8px; padding: 0; }
.qj-choices--3 { grid-template-columns: 1fr; }
@media (min-width: 560px) { .qj-choices--3 { grid-template-columns: repeat(3, 1fr); } }
.qj-choice--compact { align-items: center; padding: 12px 14px; }
.qj-tipbox { margin-top: 14px; background: #fbfaf7; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; }
</style>
