<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, type Component } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import './onboarding.css';
import QIcon from './components/QIcon.vue';
import QModal from './components/QModal.vue';
import OtpInput from './components/OtpInput.vue';
import SaveIndicator from './components/SaveIndicator.vue';
import LandingView from './steps/LandingView.vue';
import AccountForm from './steps/AccountForm.vue';
import OtpForm from './steps/OtpForm.vue';
import LanguageStep from './steps/LanguageStep.vue';
import AccountStep from './steps/AccountStep.vue';
import ConsentStep from './steps/ConsentStep.vue';
import PhotoStep from './steps/PhotoStep.vue';
import IdentityStep from './steps/IdentityStep.vue';
import SsnStep from './steps/SsnStep.vue';
import WorkPermitStep from './steps/WorkPermitStep.vue';
import BankingStep from './steps/BankingStep.vue';
import W9Step from './steps/W9Step.vue';
import ReviewStep from './steps/ReviewStep.vue';
import StatusPanel from './steps/StatusPanel.vue';
import { detectLang, lang, setLang, t } from './onboarding.i18n';
import { OnboardingServices, classifyError } from './onboarding.services';
import { useApplicantStore } from './onboarding.store';
import { ALL_STEPS } from './onboarding.steps';
import type { Lang, StepKey } from './onboarding.types';
import { formatUsPhone } from './utils/validators';
import { useCountdown } from './useCountdown';

/**
 * Registro público de cleaners: /#/join y /#/join/:lang (en|es).
 * Fuera del authGuard (como /approve/:token) y con su propia instancia de axios.
 * El paso actual va en ?step= para que el botón Atrás del navegador funcione.
 */
const route = useRoute();
const router = useRouter();
const store = useApplicantStore();

const STEP_COMPONENTS: Record<StepKey, Component> = {
  language: LanguageStep,
  account: AccountStep,
  consent: ConsentStep,
  photo: PhotoStep,
  identity: IdentityStep,
  ssn: SsnStep,
  work_permit: WorkPermitStep,
  banking: BankingStep,
  w9: W9Step,
  review: ReviewStep,
};

// ------------------------------------------------------------------ idioma
const routeLang = (): Lang | null => {
  const l = String(route.params.lang ?? '').toLowerCase();
  return l === 'es' || l === 'en' ? l : null;
};
const savedLang = (): Lang | null => {
  try {
    const raw = localStorage.getItem('qps.applicant');
    const l = raw ? JSON.parse(raw)?.lang : null;
    return l === 'es' || l === 'en' ? l : null;
  } catch {
    return null;
  }
};
setLang(routeLang() ?? savedLang() ?? detectLang());

const switchLang = (l: Lang) => {
  if (l === lang.value) return;
  setLang(l);
  void router.replace({ name: 'join', params: { lang: l }, query: route.query });
  if (store.token && (store.phase === 'wizard' || store.phase === 'status')) {
    store.drafts.language = { ...store.drafts.language, language: l };
    store.touch('language');
  }
};

watch(
  () => route.params.lang,
  () => {
    const l = routeLang();
    if (l && l !== lang.value) setLang(l);
  },
);

// ---------------------------------------------------------------- fuentes
const loadFonts = () => {
  if (document.getElementById('qj-fonts')) return;
  const pre = document.createElement('link');
  pre.rel = 'preconnect';
  pre.href = 'https://fonts.gstatic.com';
  pre.crossOrigin = '';
  document.head.appendChild(pre);
  const link = document.createElement('link');
  link.id = 'qj-fonts';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Dancing+Script:wght@600&display=swap';
  document.head.appendChild(link);
};

// ------------------------------------------------------------- navegación
const direction = ref<'fwd' | 'back'>('fwd');
const pendingPhone = ref('');
const accountMode = ref<'start' | 'resume'>('start');
const accountInitial = ref<Record<string, string>>({});

const stepIndex = (k: StepKey) => ALL_STEPS.indexOf(k);
const eyebrow = computed(() => t('common.stepOf', { n: stepIndex(store.currentStep) + 1, total: ALL_STEPS.length }));

const scrollTop = () => window.scrollTo({ top: 0, behavior: 'auto' });

const go = (step: StepKey) => {
  direction.value = stepIndex(step) >= stepIndex(store.currentStep) ? 'fwd' : 'back';
  store.goTo(step);
  scrollTop();
};

const onNext = (from: StepKey) => {
  const app = store.app;
  if (app?.status === 'needs_changes') {
    const flagged = app.changeRequests.map((c) => c.step).filter((s) => s !== from && !store.isComplete(s));
    return go(flagged[0] ?? 'review');
  }
  go(store.nextStep(from));
};
const onBack = (from: StepKey) => {
  const prev = store.prevStep(from);
  if (prev) go(prev);
};

// ?step= ↔ store.currentStep
watch(
  () => store.currentStep,
  (s) => {
    if (store.phase === 'wizard' && route.query.step !== s) void router.push({ query: { ...route.query, step: s } });
  },
);
watch(
  () => route.query.step,
  (s) => {
    const key = String(s ?? '') as StepKey;
    if (store.phase === 'wizard' && ALL_STEPS.includes(key) && key !== store.currentStep) go(key);
  },
);
watch(
  () => store.phase,
  async (p, old) => {
    // idioma: el de la URL manda; si no hay, el guardado en la solicitud
    if (old === 'boot' && store.app?.language) {
      const l = routeLang();
      if (!l && store.app.language !== lang.value) setLang(store.app.language);
      else if (l && l !== store.app.language && store.token) {
        store.drafts.language = { ...store.drafts.language, language: l };
        store.touch('language');
      }
    }
    if (p === 'wizard') {
      const q = String(route.query.step ?? '') as StepKey;
      if (old === 'boot' && ALL_STEPS.includes(q) && store.isUnlocked(q)) store.goTo(q);
      void router.replace({ query: { ...route.query, step: store.currentStep } });
    } else if (route.query.step) void router.replace({ query: {} });
    await nextTick();
    scrollTop();
  },
);

const startApplication = () => {
  accountMode.value = 'start';
  store.phase = 'account';
  scrollTop();
};
const resumeApplication = () => {
  accountMode.value = 'resume';
  store.phase = 'resume';
  scrollTop();
};
const onCodeSent = (payload: { phone: string; form: Record<string, string> }) => {
  pendingPhone.value = payload.phone;
  accountInitial.value = payload.form;
  store.phase = 'otp';
};

const fixFromStatus = (step: StepKey) => {
  store.phase = 'wizard';
  nextTick(() => go(step));
};

// ----------------------------------------------------- re-verificación 401
const reCode = ref('');
const reSent = ref(false);
const reBusy = ref(false);
const reError = ref<string | null>(null);
const reCount = useCountdown();

const reverifySend = async () => {
  if (!store.phone || reBusy.value) return;
  reBusy.value = true;
  reError.value = null;
  try {
    await OnboardingServices.resume({ phone: store.phone });
    reSent.value = true;
    reCount.start(30);
  } catch (e) {
    const i = classifyError(e);
    reError.value = i.kind === 'rate_limited' ? t('errors.rateLimited', { s: i.retryAfterSec ?? 60 }) : i.kind === 'network' ? t('errors.network') : t('errors.generic');
  } finally {
    reBusy.value = false;
  }
};
const reverify = async (code = reCode.value) => {
  if (!store.phone || reBusy.value || code.length !== 6) return;
  reBusy.value = true;
  reError.value = null;
  try {
    const res = await OnboardingServices.verify({ phone: store.phone, code });
    const wasLanding = store.phase === 'landing';
    store.setSession(res.token, res.application, store.phone);
    if (wasLanding) store.enterApp(res.application);
    reCode.value = '';
    reSent.value = false;
  } catch (e) {
    const i = classifyError(e);
    reError.value = i.kind === 'rate_limited' ? t('errors.rateLimited', { s: i.retryAfterSec ?? 60 }) : i.kind === 'network' ? t('errors.network') : t('otp.invalid');
    reCode.value = '';
  } finally {
    reBusy.value = false;
  }
};
const reverifyCancel = () => {
  store.blocking.reverify = false;
  store.signOut();
};

// ----------------------------------------------------------------- 429 / 503
const rate = useCountdown();
watch(
  () => store.blocking.rateUntil,
  (ts) => ts && rate.startUntil(ts),
);

const online = ref(navigator.onLine);
window.addEventListener('online', () => (online.value = true));
window.addEventListener('offline', () => (online.value = false));

const showSave = computed(() => store.phase === 'wizard' && store.saveStatus !== 'idle');
const stepDone = (k: StepKey) => store.isComplete(k) && k !== 'review';
const flaggedSteps = computed(() => new Set((store.app?.changeRequests ?? []).map((c) => c.step)));

onMounted(() => {
  loadFonts();
  document.title = 'QPS · Join our team';
  void store.boot();
});
watch(lang, (l) => (document.title = l === 'es' ? 'QPS · Únete a nuestro equipo' : 'QPS · Join our team'), { immediate: true });
</script>

<template>
  <div class="qj" :lang="lang">
    <a href="#qj-main" class="qj-skip" @click.prevent="($refs.main as HTMLElement)?.focus()">{{ t('common.skip') }}</a>

    <header class="qj-header">
      <div class="qj-header__in">
        <img src="/images/logoqps.png" alt="Quality Property Services FL" class="qj-logo" width="57" height="40" />
        <span class="qj-secure"><QIcon name="lock" :size="14" />{{ t('common.secure') }}</span>
        <div class="qj-header__right">
          <SaveIndicator v-if="showSave" :status="store.saveStatus" :saved-at="store.savedAt" />
          <div class="qj-lang" role="group" :aria-label="t('common.langLabel')">
            <button type="button" :aria-pressed="lang === 'en'" lang="en" @click="switchLang('en')">EN</button>
            <button type="button" :aria-pressed="lang === 'es'" lang="es" @click="switchLang('es')">ES</button>
          </div>
        </div>
      </div>
    </header>

    <div v-if="!online || (store.otherTabActive && store.phase === 'wizard')" class="qj-banner">
      <div v-if="!online" class="qj-note qj-note--warn" role="status"><QIcon name="wifiOff" /><span>{{ t('save.offline') }}</span></div>
      <div v-else-if="store.otherTabActive && store.phase === 'wizard'" class="qj-note qj-note--info" role="status"><QIcon name="info" /><span>{{ t('errors.multiTab') }}</span></div>
    </div>

    <main id="qj-main" ref="main" class="qj-main" tabindex="-1">
      <!-- carga inicial -->
      <div v-if="store.phase === 'boot'" class="qj-content" aria-busy="true">
        <div class="qj-card">
          <div class="qj-skel" style="height: 12px; width: 30%; margin-bottom: 14px" />
          <div class="qj-skel" style="height: 30px; width: 70%; margin-bottom: 12px" />
          <div class="qj-skel" style="height: 14px; width: 90%; margin-bottom: 26px" />
          <div v-for="i in 3" :key="i" class="qj-skel" style="height: 52px; margin-bottom: 14px; border-radius: 12px" />
        </div>
      </div>

      <Transition v-else name="qj-fade" mode="out-in">
        <LandingView v-if="store.phase === 'landing'" key="landing" @start="startApplication" @resume="resumeApplication" />

        <div v-else-if="store.phase === 'account' || store.phase === 'resume'" key="account" class="qj-content">
          <div class="qj-card">
            <AccountForm
              :key="accountMode"
              :mode="accountMode"
              :initial="accountInitial"
              @sent="onCodeSent"
              @back="store.phase = 'landing'"
              @switch-mode="(m) => { accountMode = m; store.phase = m === 'start' ? 'account' : 'resume'; }"
            />
          </div>
        </div>

        <div v-else-if="store.phase === 'otp'" key="otp" class="qj-content">
          <div class="qj-card">
            <OtpForm :phone="pendingPhone" @back="store.phase = accountMode === 'start' ? 'account' : 'resume'" />
          </div>
        </div>

        <div v-else-if="store.phase === 'status'" key="status" class="qj-content">
          <div class="qj-card"><StatusPanel @fix="fixFromStatus" /></div>
        </div>

        <div v-else key="wizard" class="qj-grid">
          <!-- progreso escritorio -->
          <nav class="qj-rail" :aria-label="t('common.stepOf', { n: stepIndex(store.currentStep) + 1, total: ALL_STEPS.length })">
            <p class="qj-rail__title">{{ t('common.yourApplication') }}</p>
            <ol>
              <li v-for="(k, i) in ALL_STEPS" :key="k" :class="{ 'is-current': store.currentStep === k, 'is-done': stepDone(k) && store.currentStep !== k, 'is-flag': flaggedSteps.has(k) && !store.isComplete(k) }">
                <button type="button" :disabled="!store.isUnlocked(k)" :aria-current="store.currentStep === k ? 'step' : undefined" @click="go(k)">
                  <span class="qj-bullet">
                    <QIcon v-if="stepDone(k) && store.currentStep !== k" name="check" :size="14" :stroke="3" />
                    <QIcon v-else-if="!store.isUnlocked(k)" name="lock" :size="13" />
                    <template v-else>{{ i + 1 }}</template>
                  </span>
                  {{ t(`steps.${k}`) }}
                </button>
              </li>
            </ol>
            <div class="qj-note qj-note--secure" style="margin-top: 24px; font-size: 13px">
              <QIcon name="shield" :size="18" /><span>{{ t('landing.secureShort') }}</span>
            </div>
          </nav>

          <div class="qj-content">
            <!-- progreso móvil -->
            <div class="qj-mprog">
              <div class="qj-mprog__row">
                <span>{{ eyebrow }}</span>
                <strong>{{ t(`steps.${store.currentStep}`) }}</strong>
              </div>
              <div class="qj-mprog__steps" role="progressbar" :aria-valuenow="stepIndex(store.currentStep) + 1" aria-valuemin="1" :aria-valuemax="ALL_STEPS.length" :aria-label="eyebrow">
                <span v-for="k in ALL_STEPS" :key="k" :class="{ done: stepDone(k) && k !== store.currentStep, cur: k === store.currentStep }" />
              </div>
            </div>

            <div v-if="store.blocking.consentRequired && store.currentStep === 'consent'" class="qj-note qj-note--warn" style="margin-bottom: 12px" role="alert">
              <QIcon name="lock" /><span>{{ t('errors.consentRequired') }}</span>
            </div>
            <div v-if="store.app?.status === 'needs_changes'" class="qj-note qj-note--warn" style="margin-bottom: 12px">
              <QIcon name="edit" />
              <span>
                <strong>{{ t('status.title.needs_changes') }}</strong>
                <template v-for="c in store.app.changeRequests" :key="c.step">
                  <span v-if="c.step === store.currentStep">“{{ c.note }}”</span>
                </template>
              </span>
            </div>

            <div class="qj-card qj-stepcard">
              <Transition :name="`qj-${direction}`" mode="out-in">
                <component
                  :is="STEP_COMPONENTS[store.currentStep]"
                  :key="store.currentStep"
                  :eyebrow="eyebrow"
                  @next="onNext(store.currentStep)"
                  @back="onBack(store.currentStep)"
                  @edit="go"
                  @submitted="store.phase = 'status'"
                />
              </Transition>
            </div>
            <p class="qj-center qj-small qj-muted qj-help">
              {{ t('common.help') }} <a href="mailto:info@qps1.net">info@qps1.net</a>
              · <button type="button" class="qj-linkbtn" @click="store.signOut()">{{ t('common.signOut') }}</button>
            </p>
          </div>
        </div>
      </Transition>
    </main>

    <!-- 503: registro deshabilitado -->
    <QModal :open="store.blocking.disabled" :title="t('errors.disabledTitle')" :dismissible="false">
      <div class="qj-center">
        <div class="qj-status__icon wait" style="margin: 6px auto 14px" aria-hidden="true"><QIcon name="clock" :size="30" /></div>
        <p>{{ t('errors.disabledBody') }}</p>
        <p class="qj-small qj-muted" style="margin-top: 10px">{{ t('status.contact') }} <a href="mailto:info@qps1.net">info@qps1.net</a></p>
      </div>
      <template #footer>
        <button type="button" class="qj-btn qj-btn--primary" @click="store.blocking.disabled = false; store.boot()"><QIcon name="refresh" />{{ t('common.retry') }}</button>
      </template>
    </QModal>

    <!-- 401: sesión vencida → OTP -->
    <QModal :open="store.blocking.reverify && !store.blocking.disabled" :title="t('errors.sessionTitle')" :dismissible="false">
      <p>{{ t('errors.sessionBody', { phone: `+1 ${formatUsPhone(String(store.phone ?? '').replace(/^\+1/, ''))}` }) }}</p>
      <div v-if="reSent" style="margin-top: 16px">
        <OtpInput v-model="reCode" :invalid="!!reError" :disabled="reBusy" @complete="reverify" />
        <button type="button" class="qj-btn qj-btn--text qj-btn--sm" style="margin-top: 6px; margin-left: -8px" :disabled="reCount.running.value" @click="reverifySend">
          {{ reCount.running.value ? t('otp.resendIn', { s: reCount.left.value }) : t('otp.resend') }}
        </button>
      </div>
      <p v-if="reError" class="qj-err" role="alert" style="margin-top: 8px"><QIcon name="alert" :size="15" />{{ reError }}</p>
      <template #footer>
        <button type="button" class="qj-btn qj-btn--ghost" :disabled="reBusy" @click="reverifyCancel">{{ t('common.signOut') }}</button>
        <button v-if="!reSent" type="button" class="qj-btn qj-btn--primary" :disabled="reBusy" @click="reverifySend"><span v-if="reBusy" class="qj-spinner" />{{ t('errors.sendNewCode') }}</button>
        <button v-else type="button" class="qj-btn qj-btn--primary" :disabled="reBusy || reCode.length !== 6" @click="reverify()"><span v-if="reBusy" class="qj-spinner" />{{ t('otp.verify') }}</button>
      </template>
    </QModal>

    <!-- 429 -->
    <Transition name="qj-pop">
      <div v-if="rate.running.value" class="qj-toast" role="status" aria-live="polite">
        <QIcon name="clock" />{{ t('errors.rateLimited', { s: rate.left.value }) }}
      </div>
    </Transition>
  </div>
</template>

<style>
.qj-stepcard { overflow: hidden; }
.qj-help { margin-top: 18px; }
.qj-linkbtn { border: 0; background: none; padding: 0; color: var(--navy-3); text-decoration: underline; cursor: pointer; font-size: inherit; }
.qj-toast { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(92px + env(safe-area-inset-bottom)); z-index: 40; background: var(--navy); color: #fff; padding: 10px 16px; border-radius: 12px; display: flex; gap: 8px; align-items: center; font-size: 14px; box-shadow: var(--shadow-3); max-width: calc(100% - 32px); }
@media (min-width: 720px) { .qj-toast { bottom: 24px; } }
</style>
