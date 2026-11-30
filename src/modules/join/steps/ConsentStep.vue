<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import QField from '../components/QField.vue';
import QIcon from '../components/QIcon.vue';
import QModal from '../components/QModal.vue';
import SignatureField from '../components/SignatureField.vue';
import StepShell from '../components/StepShell.vue';
import { formatDate, lang, t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import SignedDocButton from '../components/SignedDocButton.vue';
import { useApplicantStore } from '../onboarding.store';
import { CONSENT_CODE, type LegalDocument, type SignaturePayload } from '../onboarding.types';
import { sanitizeLegalHtml } from '../utils/sanitize-html';

/**
 * Paso 2: QPS-LEGAL-001 completo (desde la API, saneado), lectura hasta el
 * final para habilitar las 3 declaraciones, firma dibujada o escrita,
 * confirmación y descarga de la copia firmada.
 */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; next: [] }>();
const store = useApplicantStore();

const LEGAL_CODE = CONSENT_CODE;
const doc = ref<LegalDocument | null>(null);
const html = ref('');
const loading = ref(true);
const loadError = ref<string | null>(null);

const scroller = ref<HTMLElement | null>(null);
const sentinel = ref<HTMLElement | null>(null);
const reachedEnd = ref(false);
const readPct = ref(0);
let io: IntersectionObserver | null = null;

const consents = reactive({ read: false, authorize: false, esign: false });
const account = computed(() => store.drafts.account ?? {});
const fullName = ref([account.value.firstName, account.value.lastName].filter(Boolean).join(' '));
const signature = ref<SignaturePayload | null>(null);
const showErrors = ref(false);
const confirmOpen = ref(false);
const signing = ref(false);
const signError = ref<string | null>(null);
const signedAt = ref<string | null>(store.app?.consent.signedAt ?? null);
/** Versión en inglés: la que se firma. */
const signDoc = ref<typeof doc.value>(null);

const signed = computed(() => !!store.app?.consent.signed);

const loadDoc = async () => {
  loading.value = true;
  loadError.value = null;
  reachedEnd.value = false;
  readPct.value = 0;
  try {
    // Se LEE en el idioma elegido, pero se FIRMA siempre la versión en inglés
    // (la oficial, cláusula 16). La API rechaza firmar la versión en español.
    const [d, en] = await Promise.all([
      OnboardingServices.getActiveLegal(LEGAL_CODE, lang.value),
      lang.value === 'en' ? Promise.resolve(null) : OnboardingServices.getActiveLegal(LEGAL_CODE, 'en'),
    ]);
    doc.value = d;
    signDoc.value = en ?? d;
    html.value = sanitizeLegalHtml(d.html);
  } catch (e) {
    const info = classifyError(e);
    if (info.kind === 'disabled') store.blocking.disabled = true;
    // Sin el documento oficial de la API no se puede firmar (se firma exactamente lo mostrado).
    loadError.value = info.kind === 'network' ? t('errors.network') : t('consent.loadError');
  } finally {
    loading.value = false;
    await nextTick();
    observe();
  }
};

const onScroll = () => {
  const el = scroller.value;
  if (!el) return;
  const max = el.scrollHeight - el.clientHeight;
  readPct.value = max <= 0 ? 100 : Math.min(100, Math.round((el.scrollTop / max) * 100));
  if (max - el.scrollTop < 24) reachedEnd.value = true;
};

const observe = () => {
  io?.disconnect();
  if (!scroller.value || !sentinel.value) return;
  io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        reachedEnd.value = true;
        readPct.value = 100;
      }
    },
    { root: scroller.value, threshold: 1 },
  );
  io.observe(sentinel.value);
};

const keepReading = () => {
  const el = scroller.value;
  if (!el) return;
  el.scrollBy({ top: el.clientHeight * 0.85, behavior: 'smooth' });
};

onMounted(() => {
  if (!signed.value) void loadDoc();
});
onBeforeUnmount(() => io?.disconnect());
watch(lang, () => {
  if (!signed.value) {
    consents.read = consents.authorize = consents.esign = false;
    void loadDoc();
  }
});

const allConsents = computed(() => consents.read && consents.authorize && consents.esign);
const nameOk = computed(() => fullName.value.trim().split(/\s+/).length >= 2);
const missing = computed(() => {
  if (!reachedEnd.value) return t('consent.scrollHint');
  if (!allConsents.value) return t('consent.missingDecl');
  if (!nameOk.value) return t('errors.required');
  if (!signature.value) return t('consent.missingSignature');
  return null;
});

/** Lleva la página a lo que falta (las casillas y la firma están DEBAJO del
 *  documento y en el celular no se ven: antes el botón parecía no hacer nada). */
const declSection = ref<HTMLElement | null>(null);
const signSection = ref<HTMLElement | null>(null);
const goTo = (el: HTMLElement | null) => {
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.classList.remove('qj-attention');
  void el.offsetWidth;
  el.classList.add('qj-attention');
};

// Al terminar de leer, bajar sola a las casillas.
watch(reachedEnd, (v, old) => {
  if (v && !old && !signed.value) setTimeout(() => goTo(declSection.value), 450);
});

const onNext = () => {
  if (signed.value) return emit('next');
  showErrors.value = true;
  if (missing.value) {
    if (!reachedEnd.value) {
      scroller.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      keepReading();
      scroller.value?.focus();
    } else if (!allConsents.value) {
      goTo(declSection.value);
    } else {
      goTo(signSection.value);
    }
    return;
  }
  signError.value = null;
  confirmOpen.value = true;
};

const sign = async () => {
  if (signing.value || !doc.value || !signDoc.value || !signature.value) return;
  signing.value = true;
  signError.value = null;
  try {
    const res = await OnboardingServices.signConsent({
      legalDocumentId: signDoc.value.id,
      readingLanguage: lang.value === 'es' ? 'es' : 'en',
      consents: { read: true, authorize: true, esign: true },
      signature: signature.value,
      fullName: fullName.value.trim().replace(/\s+/g, ' '),
    });
    signedAt.value = res.signedAt;
    confirmOpen.value = false;
    store.blocking.consentRequired = false;
    await store.refresh();
    if (store.app && !store.app.consent.signed) store.app.consent = { signed: true, signatureId: res.signatureId, signedAt: res.signedAt, version: signDoc.value.version };
  } catch (e) {
    const info = classifyError(e);
    signError.value = info.kind === 'network' ? t('errors.network') : info.kind === 'rate_limited' ? t('errors.rateLimited', { s: info.retryAfterSec ?? 60 }) : t('errors.generic');
    store.handleBlockingError(info);
  } finally {
    signing.value = false;
  }
};

const confirmText = computed(() => {
  const p = { code: doc.value?.code ?? LEGAL_CODE, version: doc.value?.version ?? '1.0' };
  return t('consent.confirmBody', p);
});
</script>

<template>
  <StepShell
    :eyebrow="eyebrow"
    :title="signed ? t('consent.signedTitle') : t('consent.title')"
    :subtitle="signed ? undefined : t('consent.subtitle')"
    :next-label="signed ? t('common.continue') : t('consent.sign')"
    :form-error="!signed && showErrors ? missing : null"
    @back="emit('back')"
    @next="onNext"
  >
    <!-- firmado -->
    <div v-if="signed" class="qj-signed">
      <div class="qj-signed__seal" aria-hidden="true"><QIcon name="checkCircle" :size="34" /></div>
      <p class="qj-signed__t">QPS-LEGAL-001 · v{{ store.app?.consent.version ?? '1.0' }}</p>
      <p v-if="signedAt" class="qj-muted qj-small">{{ t('consent.signedOn', { date: formatDate(signedAt, true) }) }}</p>
      <SignedDocButton :code="LEGAL_CODE" :label="t('consent.download')" style="margin-top: 14px" />
    </div>

    <template v-else>
      <!-- documento -->
      <div class="qj-doc">
        <div class="qj-doc__head">
          <QIcon name="doc" :size="18" />
          <span v-if="doc">{{ t('consent.meta', { code: doc.code, version: doc.version, date: doc.effectiveDate }) }}</span>
          <span v-else class="qj-skel" style="width: 60%; height: 14px" />
        </div>
        <div v-if="loading" class="qj-doc__body" aria-busy="true">
          <div v-for="i in 9" :key="i" class="qj-skel" :style="{ height: '12px', width: `${60 + ((i * 13) % 40)}%`, margin: '12px 0' }" />
        </div>
        <div v-else-if="loadError" class="qj-doc__body qj-center" style="padding: 40px 20px">
          <p class="qj-err" style="justify-content: center"><QIcon name="alert" :size="16" />{{ loadError }}</p>
          <button type="button" class="qj-btn qj-btn--ghost qj-btn--sm" style="margin-top: 12px" @click="loadDoc"><QIcon name="refresh" :size="16" />{{ t('common.retry') }}</button>
        </div>
        <div
          v-else
          ref="scroller"
          class="qj-doc__body qj-legal"
          tabindex="0"
          role="document"
          :aria-label="doc?.title || 'QPS-LEGAL-001'"
          :lang="doc?.language"
          @scroll.passive="onScroll"
        >
          <!-- HTML saneado con lista blanca (utils/sanitize-html.ts) -->
          <div v-html="html" />
          <div ref="sentinel" class="qj-doc__end" aria-hidden="true">— {{ doc?.code }} · v{{ doc?.version }} —</div>
        </div>
        <div v-if="!loading && !loadError" class="qj-doc__foot" :class="{ done: reachedEnd }">
          <div class="qj-doc__prog" aria-hidden="true"><span :style="{ width: `${readPct}%` }" /></div>
          <p class="qj-doc__status" role="status" aria-live="polite">
            <template v-if="reachedEnd"><QIcon name="checkCircle" :size="16" />{{ t('consent.reachedEnd') }}</template>
            <template v-else>{{ t('consent.scrollHint') }}</template>
          </p>
          <button v-if="!reachedEnd" type="button" class="qj-btn qj-btn--sm qj-btn--ghost" @click="keepReading"><QIcon name="scroll" :size="16" />{{ t('consent.keepReading') }}</button>
        </div>
      </div>

      <!-- declaraciones -->
      <section ref="declSection" class="qj-section" :aria-disabled="!reachedEnd">
        <h2 class="qj-section__title">{{ t('consent.declarationsTitle') }}</h2>
        <div class="qj-fields" style="gap: 10px">
          <label v-for="k in (['read', 'authorize', 'esign'] as const)" :key="k" class="qj-check" :class="{ 'is-on': consents[k], 'is-disabled': !reachedEnd }">
            <input v-model="consents[k]" type="checkbox" :disabled="!reachedEnd" :aria-describedby="!reachedEnd ? 'consent-locked' : undefined" :aria-invalid="(showErrors && reachedEnd && !consents[k]) || undefined" />
            <span class="box"><QIcon name="check" :size="15" :stroke="3" /></span>
            <span class="txt">{{ t(`consent.decl.${k}`) }}</span>
          </label>
        </div>
        <p v-if="!reachedEnd" id="consent-locked" class="qj-hint" style="margin-top: 8px; display: flex; gap: 6px; align-items: center"><QIcon name="lock" :size="13" />{{ t('consent.lockedHint') }}</p>
      </section>

      <!-- firma -->
      <section ref="signSection" class="qj-section">
        <h2 class="qj-section__title">{{ t('consent.signatureTitle') }}</h2>
        <p v-if="lang === 'es'" class="qj-muted qj-small" style="margin: 0 0 10px">{{ t('consent.signsEnglish') }}</p>
        <div class="qj-fields">
          <QField id="consent-fullName" :label="t('consent.fullName')" :error="showErrors && !nameOk ? t('errors.required') : null" v-slot="{ describedBy }">
            <input id="consent-fullName" v-model="fullName" class="qj-input" autocomplete="name" maxlength="120" :aria-describedby="describedBy" :aria-invalid="(showErrors && !nameOk) || undefined" />
          </QField>
          <SignatureField v-model="signature" id-prefix="consent-sig" :default-name="fullName" :invalid="showErrors && !signature" />
        </div>
      </section>
    </template>

    <QModal :open="confirmOpen" :title="t('consent.confirmTitle')" :dismissible="!signing" @close="confirmOpen = false">
      <p>{{ confirmText }}</p>
      <div class="qj-sigpreview">
        <img v-if="signature?.method === 'drawn'" :src="signature.imageDataUrl" alt="" />
        <span v-else class="qj-sig__script">{{ signature?.typedName }}</span>
        <small>{{ fullName }}</small>
      </div>
      <p v-if="signError" class="qj-err" role="alert" style="margin-top: 12px"><QIcon name="alert" :size="15" />{{ signError }}</p>
      <template #footer>
        <button type="button" class="qj-btn qj-btn--ghost" :disabled="signing" @click="confirmOpen = false">{{ t('common.cancel') }}</button>
        <button type="button" class="qj-btn qj-btn--primary" :disabled="signing" autofocus @click="sign">
          <span v-if="signing" class="qj-spinner" />{{ t('consent.sign') }}
        </button>
      </template>
    </QModal>
  </StepShell>
</template>

<style>
.qj-doc { border: 1px solid var(--line); border-radius: 16px; background: #fff; overflow: hidden; box-shadow: var(--shadow-1); }
.qj-doc__head { display: flex; gap: 8px; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--line); background: #fbfaf7; font-size: 13px; color: var(--muted); font-weight: 500; }
.qj-doc__head svg { color: var(--gold-2); flex: none; }
.qj-doc__body { max-height: min(56vh, 520px); overflow-y: auto; padding: 4px 18px 18px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scroll-behavior: smooth; }
.qj-doc__body:focus-visible { box-shadow: inset 0 0 0 3px rgba(184, 134, 11, .35); }
.qj-legal { font-size: 15px; line-height: 1.65; color: #26313f; }
.qj-legal h1 { font-family: var(--serif); font-size: 20px; line-height: 1.3; font-weight: 600; margin: 14px 0 8px; }
.qj-legal h2 { font-family: var(--sans); font-size: 15.5px; font-weight: 700; color: var(--navy); margin: 22px 0 6px; letter-spacing: 0; }
.qj-legal p { margin: 8px 0; }
.qj-legal ul, .qj-legal ol { padding-left: 20px; margin: 8px 0; }
.qj-legal li { margin: 4px 0; }
.qj-legal strong { color: var(--navy); }
.qj-doc__end { text-align: center; color: var(--faint); font-size: 12px; padding: 16px 0 4px; letter-spacing: .08em; }
.qj-doc__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 14px 12px; border-top: 1px solid var(--line); background: #fbfaf7; position: relative; }
.qj-doc__prog { position: absolute; left: 0; right: 0; top: -1px; height: 3px; background: transparent; }
.qj-doc__prog span { display: block; height: 100%; background: var(--gold); transition: width .2s; }
.qj-doc__foot.done .qj-doc__prog span { background: var(--ok); }
.qj-doc__status { margin: 0; font-size: 13.5px; color: var(--muted); flex: 1; display: flex; align-items: center; gap: 6px; min-width: 180px; }
.qj-doc__foot.done .qj-doc__status { color: var(--ok); font-weight: 600; }
.qj-signed { text-align: center; padding: 18px 8px 6px; display: flex; flex-direction: column; align-items: center; }
.qj-signed__seal { width: 76px; height: 76px; border-radius: 50%; background: var(--ok-soft); color: var(--ok); display: grid; place-items: center; margin-bottom: 12px; box-shadow: 0 0 0 8px rgba(13, 122, 95, .06); }
.qj-signed__t { font-weight: 600; color: var(--navy); margin: 0 0 2px; }
.qj-sigpreview { margin-top: 14px; border: 1px dashed var(--line-2); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 4px; background: #fdfcf9; }
.qj-sigpreview img { max-width: 100%; height: 90px; object-fit: contain; }
.qj-sigpreview small { color: var(--muted); border-top: 1px solid var(--line-2); padding-top: 4px; min-width: 60%; text-align: center; }

.qj-attention {
  animation: qj-attention 1.6s ease-out;
  border-radius: 14px;
}
@keyframes qj-attention {
  0% { box-shadow: 0 0 0 0 rgba(184, 134, 11, 0.55); }
  40% { box-shadow: 0 0 0 8px rgba(184, 134, 11, 0.25); }
  100% { box-shadow: 0 0 0 0 rgba(184, 134, 11, 0); }
}
</style>
