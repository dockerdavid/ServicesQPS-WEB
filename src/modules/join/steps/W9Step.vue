<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import QModal from '../components/QModal.vue';
import SecretInput from '../components/SecretInput.vue';
import SignatureField from '../components/SignatureField.vue';
import StepShell from '../components/StepShell.vue';
import { t, tl } from '../onboarding.i18n';
import { OnboardingServices, absoluteApiUrl, classifyError } from '../onboarding.services';
import { useStepForm } from '../useStepForm';
import { US_STATES } from '../utils/us-states';
import { digits, formatTaxId, isValidEin, isValidItin, isValidSsn, isValidZip } from '../utils/validators';
import type { SignaturePayload } from '../onboarding.types';

/**
 * Paso 8: W-9 (Rev. March 2024) prellenado con los pasos anteriores.
 * Flujo: guardar datos → firmar (POST /me/w9/sign) → marcar completo.
 */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();

const CLASSES = ['individual', 'c_corp', 's_corp', 'partnership', 'trust', 'llc', 'other'] as const;

const validate = (d: Record<string, any>) => {
  const e: Record<string, string> = {};
  if (!String(d.name ?? '').trim()) e.name = 'required';
  if (!d.taxClassification) e.taxClassification = 'required';
  if (d.taxClassification === 'llc' && !d.llcClassification) e.llcClassification = 'required';
  if (d.taxClassification === 'other' && !String(d.otherClassification ?? '').trim()) e.otherClassification = 'required';
  if (!String(d.street ?? '').trim()) e.street = 'required';
  if (!String(d.city ?? '').trim()) e.city = 'required';
  if (!d.state) e.state = 'required';
  if (!isValidZip(String(d.zip ?? ''))) e.zip = d.zip ? 'zip' : 'required';
  if (d.useStepTin === false) {
    const v = String(d.tin ?? '');
    const ok = d.tinType === 'ein' ? isValidEin(v) : isValidSsn(v) || isValidItin(v);
    if (!v && !d.tinLast4) e.tin = 'required';
    else if (v && !ok) e.tin = d.tinType === 'ein' ? 'ein' : 'ssn';
  }
  return e;
};
const { store, d, err, blur, focus, submit, busy, formError } = useStepForm('w9', validate);

const ssn = computed(() => store.drafts.ssn ?? {});
const stepTinLast4 = computed(() => ssn.value.ssnLast4 ?? (ssn.value.taxId ? digits(ssn.value.taxId).slice(-4) : null));
const stepTinType = computed(() => String(ssn.value.taxIdType ?? 'ssn').toUpperCase());

onMounted(() => {
  const v = d.value;
  const acc = store.drafts.account ?? {};
  const idn = store.drafts.identity ?? {};
  const fill = (k: string, val: unknown) => {
    if ((v[k] === undefined || v[k] === '') && val !== undefined && val !== '') v[k] = val;
  };
  fill('name', [acc.firstName, acc.lastName].filter(Boolean).join(' '));
  fill('taxClassification', 'individual');
  fill('street', idn.street);
  fill('apt', idn.apt);
  fill('city', idn.city);
  fill('state', idn.state);
  fill('zip', idn.zip);
  if (v.useStepTin === undefined) v.useStepTin = true;
});

// ---- firma ----
const signature = ref<SignaturePayload | null>(null);
const signedServer = computed(() => !!store.app?.w9.signed);
const editedAfterSign = ref(false);
const signed = computed(() => signedServer.value && !editedAfterSign.value);
const pdfUrl = ref<string | null>(null);
const confirmOpen = ref(false);
const signing = ref(false);
const signError = ref<string | null>(null);
const sigMissing = ref(false);

watch(
  () => JSON.stringify({ ...d.value, tin: undefined }),
  (n, o) => {
    if (o && n !== o && signedServer.value && !busy.value && !signing.value) editedAfterSign.value = true;
  },
);

onMounted(async () => {
  if (!signedServer.value) return;
  try {
    const docs = await OnboardingServices.documents();
    const w = docs.find((x) => x.kind === 'w9');
    if (w) pdfUrl.value = absoluteApiUrl(w.pdfUrl);
  } catch {
    /* sin enlace */
  }
});

const onNext = async () => {
  if (signed.value) {
    if (await submit()) emit('next');
    return;
  }
  // validar campos y firma antes de abrir la confirmación
  const ok = await submit(async () => {
    if (!signature.value) {
      sigMissing.value = true;
      formError.value = t('w9.mustSign');
      document.getElementById('w9-sig-tab-drawn')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    sigMissing.value = false;
    // guardar los datos antes de firmar (el PDF se genera con lo guardado)
    await store.flush('w9');
    signError.value = null;
    confirmOpen.value = true;
    return false; // completar después de firmar
  });
  if (ok) emit('next');
};

const sign = async () => {
  if (signing.value || !signature.value) return;
  signing.value = true;
  signError.value = null;
  try {
    const res = await OnboardingServices.signW9(signature.value);
    pdfUrl.value = absoluteApiUrl(res.pdfUrl);
    if (store.app) store.app.w9 = { signed: true, documentId: res.w9DocumentId };
    editedAfterSign.value = false;
    confirmOpen.value = false;
    const done = await store.completeStep('w9');
    if (done.ok) emit('next');
    else formError.value = t('errors.fixBelow');
  } catch (e) {
    const info = classifyError(e);
    signError.value = info.kind === 'network' ? t('errors.network') : info.kind === 'validation' ? t('errors.fixBelow') : t('errors.generic');
    store.handleBlockingError(info);
  } finally {
    signing.value = false;
  }
};

const onZip = (e: Event) => {
  const el = e.target as HTMLInputElement;
  d.value.zip = el.value.replace(/[^\d-]/g, '').slice(0, 10);
  el.value = d.value.zip;
};
const tinFmt = (v: string) => formatTaxId(v, d.value.tinType === 'ein' ? 'ein' : 'ssn');
</script>

<template>
  <StepShell
    :eyebrow="eyebrow"
    :title="t('w9.title')"
    :subtitle="t('w9.subtitle')"
    :busy="busy || signing"
    :next-label="signed ? t('common.continue') : t('w9.sign')"
    :form-error="formError"
    @back="emit('back')"
    @next="onNext"
  >
    <div class="qj-note qj-note--info" style="margin-bottom: 22px"><QIcon name="info" :size="20" /><span>{{ t('w9.plain') }}</span></div>

    <div class="qj-w9">
      <div class="qj-w9__badge" aria-hidden="true"><span>Form <b>W-9</b></span><small>Rev. March 2024</small></div>
      <div class="qj-fields">
        <QField id="w9-name" :label="t('w9.line1')" :error="err('name')" v-slot="{ describedBy }">
          <input id="w9-name" v-model="d.name" class="qj-input" autocomplete="name" maxlength="100" :aria-describedby="describedBy" :aria-invalid="!!err('name') || undefined" @focus="focus" @blur="blur('name')" />
        </QField>
        <QField id="w9-businessName" :label="t('w9.line2')" :hint="t('w9.line2Hint')" optional v-slot="{ describedBy }">
          <input id="w9-businessName" v-model="d.businessName" class="qj-input" autocomplete="organization" maxlength="100" :aria-describedby="describedBy" @focus="focus" @blur="blur('businessName')" />
        </QField>

        <fieldset class="qj-fieldset">
          <legend class="qj-label">{{ t('w9.classTitle') }}</legend>
          <div class="qj-choices qj-choices--w9">
            <label v-for="k in CLASSES" :key="k" class="qj-choice" :class="{ 'is-on': d.taxClassification === k }" :aria-invalid="!!err('taxClassification') || undefined">
              <input v-model="d.taxClassification" type="radio" name="taxClassification" :value="k" />
              <span class="mark" />
              <span>
                <span class="qj-choice__t">{{ t(`w9.classes.${k}`) }}</span>
                <span class="qj-choice__d">{{ t(`w9.classHelp.${k}`) }}</span>
              </span>
            </label>
          </div>
        </fieldset>
        <QField v-if="d.taxClassification === 'llc'" id="w9-llcClassification" :label="t('w9.llcClass')" :error="err('llcClassification')" v-slot="{ describedBy }">
          <select id="w9-llcClassification" v-model="d.llcClassification" class="qj-select" :aria-describedby="describedBy" :aria-invalid="!!err('llcClassification') || undefined">
            <option value="" disabled>{{ t('common.select') }}</option>
            <option v-for="c in ['C', 'S', 'P']" :key="c" :value="c">{{ c }} — {{ t(`w9.llcClasses.${c}`) }}</option>
          </select>
        </QField>
        <QField v-if="d.taxClassification === 'other'" id="w9-otherClassification" :label="t('w9.otherClass')" :error="err('otherClassification')" v-slot="{ describedBy }">
          <input id="w9-otherClassification" v-model="d.otherClassification" class="qj-input" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('otherClassification') || undefined" @focus="focus" @blur="blur('otherClassification')" />
        </QField>
        <label v-if="['partnership', 'trust', 'llc'].includes(d.taxClassification)" class="qj-check" :class="{ 'is-on': d.foreignPartners }">
          <input v-model="d.foreignPartners" type="checkbox" />
          <span class="box"><QIcon name="check" :size="15" :stroke="3" /></span>
          <span class="txt">{{ t('w9.foreignPartners') }}</span>
        </label>

        <details class="qj-details">
          <summary>{{ t('w9.exemptions') }}</summary>
          <div class="qj-row qj-row--2" style="padding-bottom: 14px">
            <QField id="w9-exemptPayeeCode" :label="t('w9.exemptPayee')" optional v-slot="{ describedBy }">
              <input id="w9-exemptPayeeCode" v-model="d.exemptPayeeCode" class="qj-input" maxlength="4" :aria-describedby="describedBy" @blur="blur('exemptPayeeCode')" />
            </QField>
            <QField id="w9-fatcaCode" :label="t('w9.fatca')" optional v-slot="{ describedBy }">
              <input id="w9-fatcaCode" v-model="d.fatcaCode" class="qj-input" maxlength="4" :aria-describedby="describedBy" @blur="blur('fatcaCode')" />
            </QField>
          </div>
        </details>

        <div>
          <p class="qj-label" style="margin-bottom: 8px">{{ t('w9.address') }}</p>
          <div class="qj-fields" style="gap: 12px">
            <QField id="w9-street" :label="t('identity.street')" :error="err('street')" v-slot="{ describedBy }">
              <input id="w9-street" v-model="d.street" class="qj-input" autocomplete="address-line1" maxlength="120" :aria-describedby="describedBy" :aria-invalid="!!err('street') || undefined" @focus="focus" @blur="blur('street')" />
            </QField>
            <QField id="w9-apt" :label="t('identity.apt')" optional v-slot="{ describedBy }">
              <input id="w9-apt" v-model="d.apt" class="qj-input" autocomplete="address-line2" maxlength="40" :aria-describedby="describedBy" @blur="blur('apt')" />
            </QField>
            <div class="qj-row qj-row--3">
              <QField id="w9-city" :label="t('identity.city')" :error="err('city')" v-slot="{ describedBy }">
                <input id="w9-city" v-model="d.city" class="qj-input" autocomplete="address-level2" maxlength="60" :aria-describedby="describedBy" :aria-invalid="!!err('city') || undefined" @focus="focus" @blur="blur('city')" />
              </QField>
              <QField id="w9-state" :label="t('identity.state')" :error="err('state')" v-slot="{ describedBy }">
                <select id="w9-state" v-model="d.state" class="qj-select" :aria-describedby="describedBy" :aria-invalid="!!err('state') || undefined">
                  <option value="" disabled>{{ t('common.select') }}</option>
                  <option v-for="s in US_STATES" :key="s.code" :value="s.code">{{ s.name }}</option>
                </select>
              </QField>
              <QField id="w9-zip" :label="t('identity.zip')" :error="err('zip')" v-slot="{ describedBy }">
                <input id="w9-zip" :value="d.zip" class="qj-input qj-input--mono" inputmode="numeric" autocomplete="postal-code" maxlength="10" :aria-describedby="describedBy" :aria-invalid="!!err('zip') || undefined" @input="onZip" @blur="blur('zip')" />
              </QField>
            </div>
          </div>
        </div>

        <div class="qj-w9__tin">
          <p class="qj-label" style="margin-bottom: 8px">{{ t('w9.tin') }}</p>
          <div v-if="d.useStepTin !== false" class="qj-tinrow">
            <QIcon name="lock" :size="16" />
            <span v-if="stepTinLast4">{{ t('w9.tinFromStep', { type: stepTinType, l4: stepTinLast4 }) }}</span>
            <span v-else class="qj-err">{{ t('w9.tinMissing') }}</span>
            <button type="button" class="qj-btn qj-btn--text qj-btn--sm" @click="d.useStepTin = false; d.tinType = d.tinType || 'ssn'">{{ t('w9.tinChange') }}</button>
          </div>
          <div v-else class="qj-row qj-row--2">
            <QField id="w9-tinType" :label="t('ssn.type')" v-slot="{ describedBy }">
              <select id="w9-tinType" v-model="d.tinType" class="qj-select" :aria-describedby="describedBy">
                <option value="ssn">SSN / ITIN</option>
                <option value="ein">EIN</option>
              </select>
            </QField>
            <QField id="w9-tin" :label="t('ssn.number')" :error="err('tin')" v-slot="{ describedBy }">
              <SecretInput id="w9-tin" v-model="d.tin" :format="tinFmt" :maxlength="11" :described-by="describedBy" :invalid="!!err('tin')" @blur="blur('tin')" />
            </QField>
          </div>
        </div>

        <section class="qj-w9__cert" aria-labelledby="w9-cert-title">
          <h2 id="w9-cert-title" class="qj-section__title">{{ t('w9.certTitle') }}</h2>
          <p class="qj-small" style="margin: 0 0 8px">{{ t('w9.certIntro') }}</p>
          <ol>
            <li v-for="(c, i) in tl('w9.cert')" :key="i" :class="{ struck: i === 1 && d.backupWithholding }">{{ c }}</li>
          </ol>
          <label class="qj-check" :class="{ 'is-on': d.backupWithholding }" style="margin-top: 10px">
            <input v-model="d.backupWithholding" type="checkbox" />
            <span class="box"><QIcon name="check" :size="15" :stroke="3" /></span>
            <span class="txt qj-small">{{ t('w9.backupWithholding') }}</span>
          </label>
          <p class="qj-hint" style="margin-top: 8px">{{ t('w9.certNote') }}</p>
        </section>

        <section>
          <h2 class="qj-section__title">{{ t('consent.signatureTitle') }}</h2>
          <div v-if="signed" class="qj-signedrow">
            <QIcon name="checkCircle" :size="22" />
            <span><strong>{{ t('w9.signed') }}</strong></span>
            <a v-if="pdfUrl" :href="pdfUrl" target="_blank" rel="noopener" download="W-9.pdf" class="qj-btn qj-btn--ghost qj-btn--sm"><QIcon name="download" :size="16" />{{ t('w9.download') }}</a>
          </div>
          <template v-else>
            <p v-if="editedAfterSign" class="qj-note qj-note--warn" style="margin-bottom: 12px"><QIcon name="info" />{{ t('w9.resign') }}</p>
            <SignatureField v-model="signature" id-prefix="w9-sig" :default-name="d.name" :invalid="sigMissing && !signature" />
          </template>
        </section>
      </div>
    </div>

    <QModal :open="confirmOpen" :title="t('w9.confirmTitle')" :dismissible="!signing" @close="confirmOpen = false">
      <p>{{ t('w9.confirmBody') }}</p>
      <div class="qj-sigpreview">
        <img v-if="signature?.method === 'drawn'" :src="signature.imageDataUrl" alt="" />
        <span v-else class="qj-sig__script">{{ signature?.typedName }}</span>
        <small>{{ d.name }}</small>
      </div>
      <p v-if="signError" class="qj-err" role="alert" style="margin-top: 12px"><QIcon name="alert" :size="15" />{{ signError }}</p>
      <template #footer>
        <button type="button" class="qj-btn qj-btn--ghost" :disabled="signing" @click="confirmOpen = false">{{ t('common.cancel') }}</button>
        <button type="button" class="qj-btn qj-btn--primary" :disabled="signing" autofocus @click="sign"><span v-if="signing" class="qj-spinner" />{{ t('w9.sign') }}</button>
      </template>
    </QModal>
  </StepShell>
</template>

<style>
.qj-w9 { position: relative; }
@media (min-width: 560px) { .qj-choices--w9 { grid-template-columns: 1fr 1fr; } .qj-choices--w9 > :first-child { grid-column: 1 / -1; } }
.qj-w9__badge { display: flex; align-items: baseline; gap: 10px; padding: 10px 14px; border: 1px solid var(--line); border-left: 4px solid var(--navy); border-radius: 10px; background: #fbfaf7; margin-bottom: 20px; }
.qj-w9__badge span { font-family: var(--serif); font-size: 18px; color: var(--navy); }
.qj-w9__badge b { font-weight: 700; }
.qj-w9__badge small { color: var(--muted); font-size: 12.5px; }
.qj-tinrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; background: var(--ok-soft); color: #0b5a47; border-radius: 12px; padding: 10px 12px; font-size: 14.5px; }
.qj-tinrow .qj-btn { margin-left: auto; }
.qj-w9__cert { background: #fbfaf7; border: 1px solid var(--line); border-radius: 14px; padding: 16px; }
.qj-w9__cert ol { margin: 0; padding-left: 20px; font-size: 13.5px; color: var(--ink-2); display: grid; gap: 6px; }
.qj-w9__cert li.struck { text-decoration: line-through; color: var(--faint); }
.qj-signedrow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 14px 16px; border-radius: 12px; background: var(--ok-soft); color: var(--ok); }
.qj-signedrow strong { color: #0b5a47; }
.qj-signedrow .qj-btn { margin-left: auto; }
</style>
