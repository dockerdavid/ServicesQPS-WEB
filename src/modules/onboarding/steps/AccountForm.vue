<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { lang, t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import { useApplicantStore } from '../onboarding.store';
import { formatUsPhone, isValidEmail, toE164 } from '../utils/validators';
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
  }
  if (!form.phone.trim()) e.phone = 'required';
  else if (!toE164(form.phone)) e.phone = 'phone';
  return e;
});
const err = (f: string) => ((showAll.value || touched.has(f)) && errors.value[f] ? errorText(errors.value[f]) : null);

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
      <QField v-if="mode === 'start'" id="acc-email" :label="t('account.email')" :error="err('email')" v-slot="{ describedBy }">
        <input id="acc-email" v-model="form.email" class="qj-input" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="name@example.com" :aria-describedby="describedBy" :aria-invalid="!!err('email') || undefined" @blur="touched.add('email')" />
      </QField>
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
