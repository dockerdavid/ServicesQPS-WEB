<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import OtpInput from '../components/OtpInput.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import { useApplicantStore } from '../onboarding.store';
import { formatUsPhone } from '../utils/validators';
import { useCountdown } from '../useCountdown';

/** Verificación por SMS: 6 dígitos, pegar, reenvío con cuenta regresiva. */
const props = defineProps<{ phone: string; embedded?: boolean }>();
const emit = defineEmits<{ back: []; verified: [] }>();
const store = useApplicantStore();

const RESEND_SEC = 30;
const code = ref('');
const busy = ref(false);
const invalid = ref(false);
const error = ref<string | null>(null);
const info = ref<string | null>(null);
const resend = useCountdown();
const rate = useCountdown();
const otp = ref<InstanceType<typeof OtpInput> | null>(null);
let lastTried = '';

onMounted(() => {
  resend.start(RESEND_SEC);
  setTimeout(() => otp.value?.focus(), 350);
});

const pretty = computed(() => `+1 ${formatUsPhone(props.phone.replace(/^\+1/, ''))}`);

const verify = async (value = code.value) => {
  if (busy.value || rate.running.value) return;
  if (!/^\d{6}$/.test(value)) {
    invalid.value = true;
    error.value = t('errors.code');
    return;
  }
  if (value === lastTried && invalid.value) return;
  lastTried = value;
  busy.value = true;
  error.value = null;
  invalid.value = false;
  try {
    const res = await OnboardingServices.verify({ phone: props.phone, code: value });
    store.setSession(res.token, res.application, props.phone);
    emit('verified');
  } catch (e) {
    const i = classifyError(e);
    if (i.kind === 'rate_limited') {
      rate.start(i.retryAfterSec ?? 60);
      error.value = null;
    } else if (i.kind === 'validation' || i.status === 401 || i.status === 403) {
      invalid.value = true;
      error.value = t('otp.invalid');
      code.value = '';
      setTimeout(() => otp.value?.focus(), 50);
    } else if (i.status === 404) error.value = t('resume.notFound');
    else if (i.kind === 'disabled') store.blocking.disabled = true;
    else if (i.kind === 'network') error.value = t('errors.network');
    else error.value = t('errors.generic');
  } finally {
    busy.value = false;
  }
};

const doResend = async () => {
  if (resend.running.value) return;
  error.value = null;
  info.value = null;
  try {
    await OnboardingServices.resume({ phone: props.phone });
    info.value = t('otp.resent');
    resend.start(RESEND_SEC * 2);
  } catch (e) {
    const i = classifyError(e);
    if (i.kind === 'rate_limited') rate.start(i.retryAfterSec ?? 60);
    else error.value = i.kind === 'network' ? t('errors.network') : t('errors.generic');
  }
};

const shownError = computed(() => (rate.running.value ? t('errors.rateLimited', { s: rate.left.value }) : error.value));
</script>

<template>
  <StepShell
    :title="t('otp.title')"
    :subtitle="t('otp.sentTo', { phone: pretty })"
    :next-label="t('otp.verify')"
    :busy="busy"
    :next-disabled="code.length !== 6 || rate.running.value"
    :hide-back="embedded"
    @back="emit('back')"
    @next="verify()"
  >
    <OtpInput ref="otp" v-model="code" :invalid="invalid" :disabled="busy" described-by="otp-msg" @complete="verify" />
    <p id="otp-msg" class="qj-err" :style="{ minHeight: '22px', marginTop: '10px', visibility: shownError ? 'visible' : 'hidden' }" role="alert">
      <QIcon v-if="shownError" name="alert" :size="15" />{{ shownError }}
    </p>
    <p v-if="info && !shownError" class="qj-okmsg" role="status"><QIcon name="checkCircle" :size="15" />{{ info }}</p>

    <div class="qj-otp__links">
      <button type="button" class="qj-btn qj-btn--text qj-btn--sm" :disabled="resend.running.value" @click="doResend">
        <QIcon name="refresh" :size="15" />
        <span v-if="resend.running.value">{{ t('otp.resendIn', { s: resend.left.value }) }}</span>
        <span v-else>{{ t('otp.resend') }}</span>
      </button>
      <button v-if="!embedded" type="button" class="qj-btn qj-btn--text qj-btn--sm" @click="emit('back')">{{ t('otp.changeNumber') }}</button>
    </div>
    <p class="qj-hint" style="margin-top: 14px">{{ t('otp.tip') }}</p>
  </StepShell>
</template>

<style>
.qj-otp__links { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 6px; margin-left: -8px; }
</style>
