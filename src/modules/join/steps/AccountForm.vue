<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import AndroidEmailWarning from '../components/AndroidEmailWarning.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { lang, t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import { useApplicantStore } from '../onboarding.store';
import { formatUsPhone, isValidEmail, toE164 } from '../utils/validators';
import { detectDevice } from '../utils/device';
import { errorText } from '../useStepForm';
import { useCountdown } from '../useCountdown';

/** Paso 1 (antes de tener token): datos de la cuenta o reanudar por teléfono. */
const props = defineProps<{ mode: 'start' | 'resume'; initial?: { firstName?: string; lastName?: string; email?: string; phone?: string } }>();
const emit = defineEmits<{ sent: [{ phone: string; form: Record<string, string> }]; back: []; switchMode: ['start' | 'resume'] }>();
const store = useApplicantStore();

const form = reactive({
  firstName: props.initial?.firstName ?? '',
  lastName: props.initial?.lastName ?? '',
  email: props.initial?.email ?? '',
  phone: props.initial?.phone ? formatUsPhone(props.initial.phone) : '',
});
/** Sin marcar a propósito: lo tiene que pulsar ella. */
const device = ref<'ios' | 'android' | null>(null);
/** Marcó un celular distinto al que tiene en la mano: no avanza hasta aclararlo. */
const real = detectDevice();
const keptOther = ref(false);
watch(device, () => (keptOther.value = false));
const nameOf = (p: 'ios' | 'android' | null) => (p === 'android' ? 'Android' : 'iPhone');
const mismatch = computed(() => props.mode === 'start' && !!real && !!device.value && device.value !== real && !keptOther.value);
const isAndroid = computed(() => props.mode === 'start' && device.value === 'android');
const emailAgain = ref('');
const googleConfirmed = ref(false);
const sameEmail = computed(() => emailAgain.value.trim().toLowerCase() === form.email.trim().toLowerCase());
const touched = reactive(new Set<string>());
const showAll = ref(false);
const busy = ref(false);
const formError = ref<string | null>(null);
const rate = useCountdown();

const errors = computed(() => {
  const e: Record<string, string> = {};
  if (props.mode === 'start') {
    if (form.firstName.trim().length < 1) e.firstName = 'required';
    if (form.lastName.trim().length < 1) e.lastName = 'required';
    if (!form.email.trim()) e.email = 'required';
    else if (!isValidEmail(form.email)) e.email = 'email';
    if (!device.value) e.device = 'required';
    if (mismatch.value) e.mismatch = 'required';
    if (isAndroid.value) {
      if (!emailAgain.value.trim()) e.emailAgain = 'required';
      else if (!sameEmail.value) e.emailAgain = 'emailMismatch';
      if (!googleConfirmed.value) e.googleConfirmed = 'androidConfirmError';
    }
  }
  if (!form.phone.trim()) e.phone = 'required';
  else if (!toE164(form.phone)) e.phone = 'phone';
  return e;
});
const OWN_ERRORS = ['emailMismatch', 'androidConfirmError'];
const err = (f: string) => {
  const code = errors.value[f];
  if (!code || !(showAll.value || touched.has(f))) return null;
  return OWN_ERRORS.includes(code) ? t(`account.${code}`) : errorText(code);
};

const onPhone = (e: Event) => {
  const el = e.target as HTMLInputElement;
  form.phone = formatUsPhone(el.value);
  el.value = form.phone;
};

const submit = async () => {
  showAll.value = true;
  formError.value = null;
  if (Object.keys(errors.value).length) {
    formError.value = t('errors.fixBelow');
    document.querySelector<HTMLElement>('.qj-step [aria-invalid="true"]')?.focus();
    return;
  }
  if (rate.running.value || busy.value) return;
  busy.value = true;
  const phone = toE164(form.phone)!;
  try {
    if (props.mode === 'start') {
      await OnboardingServices.start({
        phone,
        email: form.email.trim(),
        firstName: form.firstName.trim().replace(/\s+/g, ' '),
        lastName: form.lastName.trim().replace(/\s+/g, ' '),
        language: lang.value,
        devicePlatform: device.value ?? undefined,
      });
    } else {
      await OnboardingServices.resume({ phone });
    }
    emit('sent', { phone, form: { ...form } });
  } catch (e) {
    const info = classifyError(e);
    if (info.kind === 'rate_limited') rate.start(info.retryAfterSec ?? 60);
    else if (info.kind === 'disabled') store.blocking.disabled = true;
    else if (info.kind === 'network') formError.value = t('errors.network');
    else if (info.kind === 'validation' && info.fieldErrors?.phone) {
      touched.add('phone');
      formError.value = t('errors.phone');
    } else if (info.status === 404) formError.value = t('resume.notFound');
    else formError.value = t('errors.generic');
  } finally {
    busy.value = false;
  }
};

const rateMsg = computed(() => (rate.running.value ? t('errors.rateLimited', { s: rate.left.value }) : null));
</script>

<template>
  <StepShell
    :eyebrow="mode === 'start' ? t('common.stepOf', { n: 2, total: 10 }) : undefined"
    :title="mode === 'start' ? t('account.title') : t('resume.title')"
    :subtitle="mode === 'start' ? t('account.subtitle') : t('resume.subtitle')"
    :next-label="mode === 'start' ? t('account.sendCode') : t('resume.sendCode')"
    :busy="busy"
    :next-disabled="rate.running.value"
    :form-error="rateMsg ?? formError"
    @back="emit('back')"
    @next="submit"
  >
    <div class="qj-fields">
      <div v-if="mode === 'start'" class="qj-row qj-row--2">
        <QField id="acc-first" :label="t('account.firstName')" :error="err('firstName')" v-slot="{ describedBy }">
          <input id="acc-first" v-model="form.firstName" class="qj-input" autocomplete="given-name" autocapitalize="words" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('firstName') || undefined" @blur="touched.add('firstName')" />
        </QField>
        <QField id="acc-last" :label="t('account.lastName')" :error="err('lastName')" v-slot="{ describedBy }">
          <input id="acc-last" v-model="form.lastName" class="qj-input" autocomplete="family-name" autocapitalize="words" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('lastName') || undefined" @blur="touched.add('lastName')" />
        </QField>
      </div>
      <div v-if="mode === 'start'" role="radiogroup" :aria-label="t('account.device')">
        <p class="qj-device__label">{{ t('account.device') }}</p>
        <div class="qj-choices qj-choices--2">
          <label v-for="o in (['ios', 'android'] as const)" :key="o" class="qj-choice" :class="{ 'is-on': device === o }">
            <input v-model="device" type="radio" name="qj-device" :value="o" :aria-invalid="!!err('device') || undefined" />
            <span class="mark" />
            <span class="qj-choice__t">{{ o === 'ios' ? 'iPhone' : 'Android' }}</span>
          </label>
        </div>
        <p v-if="err('device')" class="qj-device__err" role="alert">{{ err('device') }}</p>
      </div>
      <div v-if="mismatch" class="qj-androidwarn" role="alert">
        <QIcon name="phone" :size="26" />
        <div style="flex: 1; min-width: 0">
          <strong>{{ t('account.mismatchTitle', { real: nameOf(real), chosen: nameOf(device) }) }}</strong>
          <p>{{ t('account.mismatchBody') }}</p>
          <button type="button" class="qj-btn qj-btn--primary qj-btn--block" style="margin-top: 12px" @click="device = real">{{ t('account.mismatchFix', { real: nameOf(real) }) }}</button>
          <button type="button" class="qj-btn qj-btn--text qj-btn--block" style="margin-top: 6px; white-space: normal" @click="keptOther = true">{{ t('account.mismatchKeep', { chosen: nameOf(device) }) }}</button>
        </div>
      </div>
      <AndroidEmailWarning v-if="isAndroid && !mismatch" />
      <QField v-if="mode === 'start'" id="acc-email" :label="t(isAndroid ? 'account.androidEmail' : 'account.email')" :error="err('email')" v-slot="{ describedBy }">
        <input id="acc-email" v-model="form.email" class="qj-input" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="name@example.com" :aria-describedby="describedBy" :aria-invalid="!!err('email') || undefined" @blur="touched.add('email')" />
      </QField>
      <QField v-if="isAndroid" id="acc-email2" :label="t('account.androidEmailAgain')" :error="err('emailAgain')" v-slot="{ describedBy }">
        <input id="acc-email2" v-model="emailAgain" class="qj-input" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" :aria-describedby="describedBy" :aria-invalid="!!err('emailAgain') || undefined" @paste.prevent @blur="touched.add('emailAgain')" />
      </QField>
      <div v-if="isAndroid">
        <label class="qj-device__check">
          <input v-model="googleConfirmed" type="checkbox" :aria-invalid="!!err('googleConfirmed') || undefined" />
          <span>{{ t('account.androidConfirm') }}</span>
        </label>
        <p v-if="err('googleConfirmed')" class="qj-device__err" role="alert">{{ err('googleConfirmed') }}</p>
      </div>
      <QField id="acc-phone" :label="t('account.phone')" :error="err('phone')" :hint="t('account.phoneHint')" v-slot="{ describedBy }">
        <div class="qj-inputwrap qj-inputwrap--prefix">
          <span class="qj-prefix" aria-hidden="true">+1</span>
          <input id="acc-phone" :value="form.phone" class="qj-input qj-input--mono" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(305) 555-0123" maxlength="16" :aria-describedby="describedBy" :aria-invalid="!!err('phone') || undefined" @input="onPhone" @blur="touched.add('phone')" />
        </div>
      </QField>
    </div>

    <p v-if="mode === 'start'" class="qj-hint" style="margin-top: 16px; display: flex; gap: 8px"><QIcon name="lock" :size="14" style="flex: none; margin-top: 3px" />{{ t('account.smsNote') }}</p>
    <p class="qj-center" style="margin-top: 14px">
      <button v-if="mode === 'start'" type="button" class="qj-btn qj-btn--text" @click="emit('switchMode', 'resume')">{{ t('landing.resume') }}</button>
      <button v-else type="button" class="qj-btn qj-btn--text" @click="emit('switchMode', 'start')">{{ t('resume.newInstead') }}</button>
    </p>
  </StepShell>
</template>

<style>
.qj-device__label { margin: 0 0 8px; font-weight: 600; font-size: 15px; }
.qj-device__check { display: flex; gap: 10px; align-items: flex-start; font-weight: 600; font-size: 15px; cursor: pointer; }
.qj-device__check input { width: 22px; height: 22px; flex: none; accent-color: var(--navy); }
.qj-device__err { margin: 8px 0 0; color: #8f1c13; font-weight: 600; font-size: 14px; }
</style>
