<script setup lang="ts">
import { computed } from 'vue';
import AndroidEmailWarning from '../components/AndroidEmailWarning.vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { t } from '../onboarding.i18n';
import { useStepForm } from '../useStepForm';
import { detectDevice } from '../utils/device';
import { formatUsPhone, isValidEmail } from '../utils/validators';

/** Paso 1 ya verificado: nombre y email editables; el teléfono es la credencial. */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  if (!String(d.firstName ?? '').trim()) e.firstName = 'required';
  if (!String(d.lastName ?? '').trim()) e.lastName = 'required';
  if (!String(d.email ?? '').trim()) e.email = 'required';
  else if (!isValidEmail(d.email)) e.email = 'email';
  return e;
};
const { store, d, err, blur, focus, submit, busy, formError } = useStepForm('account', validate);
const isAndroid = computed(() => (store.app?.devicePlatform ?? detectDevice()) === 'android');
const next = async () => (await submit()) && emit('next');
</script>

<template>
  <StepShell :eyebrow="eyebrow" :title="t('account.title')" :subtitle="t('account.subtitle')" :busy="busy" :form-error="formError" @back="emit('back')" @next="next">
    <div class="qj-fields">
      <div class="qj-row qj-row--2">
        <QField id="account-firstName" :label="t('account.firstName')" :error="err('firstName')" v-slot="{ describedBy }">
          <input id="account-firstName" v-model="d.firstName" class="qj-input" autocomplete="given-name" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('firstName') || undefined" @focus="focus" @blur="blur('firstName')" />
        </QField>
        <QField id="account-lastName" :label="t('account.lastName')" :error="err('lastName')" v-slot="{ describedBy }">
          <input id="account-lastName" v-model="d.lastName" class="qj-input" autocomplete="family-name" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('lastName') || undefined" @focus="focus" @blur="blur('lastName')" />
        </QField>
      </div>
      <AndroidEmailWarning v-if="isAndroid" />
      <QField id="account-email" :label="t(isAndroid ? 'account.androidEmail' : 'account.email')" :error="err('email')" v-slot="{ describedBy }">
        <input id="account-email" v-model="d.email" class="qj-input" type="email" inputmode="email" autocomplete="email" maxlength="120" :aria-describedby="describedBy" :aria-invalid="!!err('email') || undefined" @focus="focus" @blur="blur('email')" />
      </QField>
      <QField id="account-phone" :label="t('account.phone')" v-slot="{ describedBy }">
        <div class="qj-inputwrap qj-inputwrap--prefix">
          <span class="qj-prefix" aria-hidden="true"><QIcon name="lock" :size="15" /></span>
          <input id="account-phone" :value="`+1 ${formatUsPhone(String(d.phone ?? '').replace(/^\+1/, ''))}`" class="qj-input" readonly :aria-describedby="describedBy" />
        </div>
      </QField>
    </div>
  </StepShell>
</template>
