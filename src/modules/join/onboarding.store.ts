import { defineStore } from 'pinia';
import { computed, reactive, ref, watch } from 'vue';
import { OnboardingServices, classifyError, setApplicantTokenProvider, type ApiErrorInfo } from './onboarding.services';
import type { ApplicationView, FileKind, Lang, StepKey, UploadedFile } from './onboarding.types';
import { ALL_STEPS, SENSITIVE_KEYS, WIZARD_STEPS, buildPayload, fromApiData, mapServerErrors, stripSensitive } from './onboarding.steps';
import { lang } from './onboarding.i18n';

/**
 * Estado del aspirante + autosave.
 *
 * Autosave:
 *  - cada cambio de un borrador programa un PATCH del paso con debounce 800 ms;
 *    el blur de un campo y el cambio de paso lo envían de inmediato (flush);
 *  - un solo PATCH en vuelo por paso; si el usuario sigue escribiendo, se
 *    reenvía al terminar el anterior;
 *  - sin red: estado "offline", reintento con backoff (2→30 s) y al volver el
 *    evento `online`; la cola pendiente se guarda en localStorage SIN campos
 *    sensibles para sobrevivir a una recarga;
 *  - 401 → pide re-verificar por OTP y reintenta; 409 → lleva al consentimiento;
 *    429 → cuenta regresiva; 503 → "registro no disponible".
 *
 * Varias pestañas: BroadcastChannel avisa "guardé" → las otras recargan
 * GET /me y refrescan los pasos que no se están editando; evento `storage`
 * sincroniza token/cierre de sesión. Se muestra aviso si hay otra pestaña.
 */

const LS_KEY = 'qps.applicant';
const LS_PENDING = 'qps.applicant.pending';
const DEBOUNCE_MS = 800;

type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'offline' | 'error';
export type Phase = 'boot' | 'landing' | 'account' | 'resume' | 'otp' | 'wizard' | 'status';

interface Persisted {
  token: string;
  phone?: string;
  lang?: Lang;
  applicationId?: string;
}

const readPersisted = (): Persisted | null => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    return null;
  }
};

const tabId = Math.random().toString(36).slice(2);

export const useApplicantStore = defineStore('qps-applicant', () => {
  const token = ref<string | null>(null);
  const phone = ref<string | null>(null);
  const app = ref<ApplicationView | null>(null);
  const phase = ref<Phase>('boot');
  const currentStep = ref<StepKey>('consent');

  /** Borradores por paso (incluye sensibles en memoria). */
  const drafts = reactive<Record<string, Record<string, any>>>(
    Object.fromEntries(ALL_STEPS.map((k) => [k, {}])),
  );
  const serverErrors = reactive<Record<string, Record<string, string>>>({});

  const saveStatus = ref<SaveStatus>('idle');
  const savedAt = ref<number | null>(null);

  /** Bloqueos globales (modales). */
  const blocking = reactive<{
    disabled: boolean;
    reverify: boolean;
    rateUntil: number;
    consentRequired: boolean;
  }>({ disabled: false, reverify: false, rateUntil: 0, consentRequired: false });

  const otherTabActive = ref(false);

  setApplicantTokenProvider(() => token.value);

  // ------------------------------------------------------------------ token
  const persist = () => {
    try {
      if (!token.value) {
        localStorage.removeItem(LS_KEY);
        return;
      }
      const data: Persisted = {
        token: token.value,
        phone: phone.value ?? undefined,
        lang: lang.value,
        applicationId: app.value?.id,
      };
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch {
      /* modo privado: seguimos en memoria */
    }
  };

  watch(lang, () => token.value && persist());

  const signOut = () => {
    token.value = null;
    app.value = null;
    ALL_STEPS.forEach((k) => (drafts[k] = {}));
    pending.clear();
    try {
      localStorage.removeItem(LS_KEY);
      localStorage.removeItem(LS_PENDING);
    } catch {
      /* ignore */
    }
    blocking.reverify = false;
    phase.value = 'landing';
    channel?.postMessage({ type: 'signout', tabId });
  };

  // -------------------------------------------------------------- hydrate
  /** Pasos con cambios locales que no se deben pisar con datos del servidor. */
  const dirty = new Set<StepKey>();
  let focusedStep: StepKey | null = null;

  const hydrateDrafts = (view: ApplicationView, force = false) => {
    for (const key of ALL_STEPS) {
      if (!force && (dirty.has(key) || pending.has(key) || focusedStep === key)) continue;
      const data = fromApiData(key, view.steps[key]?.data ?? {});
      const current = drafts[key] ?? {};
      // conservar los sensibles escritos en esta sesión (el servidor solo da last4)
      const keepLocal = Object.fromEntries(Object.entries(current).filter(([k]) => SENSITIVE_KEYS.has(k)));
      drafts[key] = { ...data, ...keepLocal };
    }
  };

  const applyView = (view: ApplicationView, opts: { hydrate?: boolean; force?: boolean } = {}) => {
    app.value = view;
    for (const key of ALL_STEPS) {
      const errs = view.steps[key]?.errors;
      if (errs && Object.keys(errs).length) serverErrors[key] = mapServerErrors(errs);
      else delete serverErrors[key];
    }
    if (opts.hydrate) hydrateDrafts(view, opts.force);
  };

  // ---------------------------------------------------------------- errors
  const handleBlockingError = (info: ApiErrorInfo) => {
    if (info.kind === 'gone') signOut();
    else if (info.kind === 'unauthorized') blocking.reverify = true;
    else if (info.kind === 'disabled') blocking.disabled = true;
    else if (info.kind === 'rate_limited') blocking.rateUntil = Date.now() + (info.retryAfterSec ?? 60) * 1000;
    else if (info.kind === 'consent_required') {
      blocking.consentRequired = true;
      goTo('consent');
    }
  };

  // -------------------------------------------------------------- autosave
  const pending = new Map<StepKey, { complete: boolean }>();
  const timers = new Map<StepKey, ReturnType<typeof setTimeout>>();
  const inflight = new Map<StepKey, Promise<boolean>>();
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = 2000;

  const persistPending = () => {
    try {
      const out: Record<string, any> = {};
      // Borrador de la UI sin sensibles (se re-hidrata tal cual al recargar).
      pending.forEach((_v, k) => (out[k] = stripSensitive(drafts[k] ?? {})));
      if (Object.keys(out).length && token.value) localStorage.setItem(LS_PENDING, JSON.stringify({ appId: app.value?.id, steps: out }));
      else localStorage.removeItem(LS_PENDING);
    } catch {
      /* ignore */
    }
  };

  const restorePending = () => {
    try {
      const raw = localStorage.getItem(LS_PENDING);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.steps || (saved.appId && app.value && saved.appId !== app.value.id)) return;
      for (const [k, data] of Object.entries<Record<string, any>>(saved.steps)) {
        drafts[k] = { ...(drafts[k] ?? {}), ...data };
        pending.set(k as StepKey, { complete: false });
        dirty.add(k as StepKey);
      }
      scheduleRetry(300);
    } catch {
      /* ignore */
    }
  };

  const scheduleRetry = (ms = retryDelay) => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void flushAll();
    }, ms);
    retryDelay = Math.min(retryDelay * 2, 30_000);
  };

  const canSave = (step: StepKey) => {
    if (!token.value || step === 'review' || step === 'consent') return false;
    const st = app.value?.status;
    return !st || st === 'draft' || st === 'needs_changes';
  };

  /** Llamar cuando cambia un campo de un paso. */
  const touch = (step: StepKey) => {
    if (!canSave(step)) return;
    dirty.add(step);
    if (!pending.has(step)) pending.set(step, { complete: false });
    if (saveStatus.value !== 'offline') saveStatus.value = 'pending';
    const t = timers.get(step);
    if (t) clearTimeout(t);
    timers.set(
      step,
      setTimeout(() => {
        timers.delete(step);
        void flush(step);
      }, DEBOUNCE_MS),
    );
    persistPending();
  };

  /** Envía ya el paso (blur / cambio de paso). Devuelve true si quedó guardado. */
  const flush = async (step: StepKey): Promise<boolean> => {
    const t = timers.get(step);
    if (t) {
      clearTimeout(t);
      timers.delete(step);
    }
    if (inflight.has(step)) {
      await inflight.get(step);
      if (!pending.has(step)) return true;
    }
    const entry = pending.get(step);
    if (!entry || !canSave(step)) return true;
    pending.delete(step);

    const run = (async () => {
      saveStatus.value = 'saving';
      const payload = buildPayload(step, drafts[step] ?? {});
      try {
        const view = await OnboardingServices.patchStep(step, payload, entry.complete || undefined);
        applyView(view);
        retryDelay = 2000;
        if (!pending.has(step)) dirty.delete(step);
        savedAt.value = Date.now();
        saveStatus.value = pending.size ? 'pending' : 'saved';
        channel?.postMessage({ type: 'saved', tabId, step });
        persistPending();
        return true;
      } catch (e) {
        const info = classifyError(e);
        if (info.kind === 'network' || info.kind === 'server') {
          // volver a la cola (sin pisar cambios más nuevos)
          if (!pending.has(step)) pending.set(step, entry);
          saveStatus.value = info.kind === 'network' ? 'offline' : 'error';
          persistPending();
          scheduleRetry();
          return false;
        }
        if (info.kind === 'validation') {
          if (info.fieldErrors) serverErrors[step] = mapServerErrors(info.fieldErrors);
          saveStatus.value = 'saved';
          return false;
        }
        if (info.kind === 'unauthorized' || info.kind === 'rate_limited') {
          if (!pending.has(step)) pending.set(step, entry);
          persistPending();
        }
        saveStatus.value = 'error';
        handleBlockingError(info);
        return false;
      }
    })();
    inflight.set(step, run);
    try {
      return await run;
    } finally {
      inflight.delete(step);
    }
  };

  const flushAll = async () => {
    const steps = Array.from(new Set([...pending.keys(), ...timers.keys()]));
    const results = await Promise.all(steps.map((s) => flush(s)));
    return results.every(Boolean);
  };

  /**
   * Guarda y marca el paso como completo (validación del servidor).
   * Devuelve { ok, errors }.
   */
  const completeStep = async (step: StepKey): Promise<{ ok: boolean; errors?: Record<string, string>; info?: ApiErrorInfo }> => {
    if (!token.value) return { ok: false };
    const t = timers.get(step);
    if (t) clearTimeout(t);
    timers.delete(step);
    if (inflight.has(step)) await inflight.get(step);
    pending.delete(step);
    saveStatus.value = 'saving';
    try {
      const view = await OnboardingServices.patchStep(step, buildPayload(step, drafts[step] ?? {}), true);
      applyView(view);
      dirty.delete(step);
      savedAt.value = Date.now();
      saveStatus.value = 'saved';
      channel?.postMessage({ type: 'saved', tabId, step });
      persistPending();
      // La API responde 200 aunque el paso no quede completo: los errores vienen en steps[step].errors.
      if (!view.steps[step]?.complete) {
        const errors = mapServerErrors(view.steps[step]?.errors);
        serverErrors[step] = errors;
        return { ok: false, errors, info: { kind: 'validation', status: 200, fieldErrors: errors } };
      }
      delete serverErrors[step];
      return { ok: true };
    } catch (e) {
      const info = classifyError(e);
      if (info.kind === 'network') {
        pending.set(step, { complete: false });
        saveStatus.value = 'offline';
        persistPending();
        scheduleRetry();
      } else saveStatus.value = 'saved';
      if (info.kind === 'validation') {
        serverErrors[step] = mapServerErrors(info.fieldErrors);
        return { ok: false, errors: serverErrors[step], info };
      }
      handleBlockingError(info);
      return { ok: false, info };
    }
  };

  // ---------------------------------------------------------------- files
  /** Archivos vivos de un tipo (la API los enlaza por `kind`, no por campos del paso). */
  const filesOf = (kind: FileKind): UploadedFile[] => (app.value?.files ?? []).filter((f) => f.kind === kind);
  const fileOf = (kind: FileKind): UploadedFile | null => filesOf(kind)[0] ?? null;

  /** Tras subir/borrar: la completitud de photo/identity/work_permit depende de los archivos. */
  const syncFiles = async () => {
    if (!token.value) return;
    try {
      applyView(await OnboardingServices.me());
    } catch (e) {
      handleBlockingError(classifyError(e));
    }
  };

  const setFocused = (step: StepKey | null) => {
    focusedStep = step;
  };

  // ------------------------------------------------------------ navigation
  const isUnlocked = (step: StepKey) => {
    if (step === 'language' || step === 'account' || step === 'consent') return true;
    if (!app.value?.consent.signed) return false;
    const firstIncomplete = WIZARD_STEPS.find((k) => k !== 'review' && !isComplete(k));
    if (!firstIncomplete) return true;
    return WIZARD_STEPS.indexOf(step) <= WIZARD_STEPS.indexOf(firstIncomplete) || isComplete(step);
  };

  const isComplete = (step: StepKey) => {
    if (step === 'consent') return !!app.value?.consent.signed;
    if (step === 'language' || step === 'account') return true;
    return !!app.value?.steps[step]?.complete;
  };

  const firstIncompleteStep = (): StepKey => {
    if (!app.value?.consent.signed) return 'consent';
    return WIZARD_STEPS.find((k) => k !== 'review' && !isComplete(k)) ?? 'review';
  };

  const nextStep = (from: StepKey): StepKey => {
    const order = ALL_STEPS;
    const i = order.indexOf(from);
    return order[Math.min(i + 1, order.length - 1)];
  };
  const prevStep = (from: StepKey): StepKey | null => {
    const i = ALL_STEPS.indexOf(from);
    return i > 0 ? ALL_STEPS[i - 1] : null;
  };

  const goTo = (step: StepKey) => {
    if (step !== currentStep.value) void flush(currentStep.value);
    currentStep.value = isUnlocked(step) ? step : firstIncompleteStep();
  };

  const allComplete = computed(() => WIZARD_STEPS.every((k) => k === 'review' || isComplete(k)));

  // ------------------------------------------------------------- lifecycle
  const isWizardStatus = (s?: string) => !s || s === 'draft' || s === 'needs_changes';

  const enterApp = (view: ApplicationView, opts: { force?: boolean } = { force: true }) => {
    applyView(view, { hydrate: true, force: opts.force });
    if (!isWizardStatus(view.status)) phase.value = 'status';
    else if (view.status === 'needs_changes') phase.value = 'status';
    else {
      phase.value = 'wizard';
      currentStep.value = firstIncompleteStep();
    }
  };

  const boot = async () => {
    const saved = readPersisted();
    if (!saved?.token) {
      phase.value = 'landing';
      return;
    }
    token.value = saved.token;
    phone.value = saved.phone ?? null;
    try {
      const view = await OnboardingServices.me();
      enterApp(view);
      restorePending();
    } catch (e) {
      const info = classifyError(e);
      if (info.kind === 'gone') signOut();
      else if (info.kind === 'unauthorized') {
        // sesión vencida: re-verificar con el mismo teléfono
        if (phone.value) {
          phase.value = 'landing';
          blocking.reverify = true;
        } else signOut();
      } else if (info.kind === 'disabled') {
        blocking.disabled = true;
        phase.value = 'landing';
      } else {
        // sin red: mostramos el landing con opción de reintentar desde el modal offline
        phase.value = 'landing';
        bootError.value = info;
      }
    }
  };
  const bootError = ref<ApiErrorInfo | null>(null);

  const refresh = async () => {
    if (!token.value) return;
    try {
      const view = await OnboardingServices.me();
      applyView(view, { hydrate: true });
      if (!isWizardStatus(view.status) && phase.value === 'wizard') phase.value = 'status';
      return view;
    } catch (e) {
      handleBlockingError(classifyError(e));
    }
  };

  /** Tras verificar el OTP. */
  const setSession = (newToken: string, view: ApplicationView, phoneE164: string) => {
    token.value = newToken;
    phone.value = phoneE164;
    blocking.reverify = false;
    persist();
    channel?.postMessage({ type: 'token', tabId });
    const resuming = phase.value === 'wizard' || phase.value === 'status';
    if (resuming) {
      applyView(view, { hydrate: true });
      void flushAll();
    } else {
      enterApp(view);
      restorePending();
    }
    persist();
  };

  // ------------------------------------------------------------ multi-tab
  let channel: BroadcastChannel | null = null;
  const lastSeen = new Map<string, number>();
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;

  const setupTabs = () => {
    if (typeof window === 'undefined') return;
    try {
      channel = new BroadcastChannel('qps.applicant');
      channel.onmessage = (ev) => {
        const msg = ev.data ?? {};
        if (msg.tabId === tabId) return;
        lastSeen.set(msg.tabId, Date.now());
        otherTabActive.value = true;
        if (msg.type === 'hello') channel?.postMessage({ type: 'ping', tabId });
        if (msg.type === 'bye') {
          lastSeen.delete(msg.tabId);
          otherTabActive.value = lastSeen.size > 0;
        }
        if (msg.type === 'saved' && token.value) {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => void refresh(), 500);
        }
        if (msg.type === 'signout' && token.value) signOut();
        if (msg.type === 'token') {
          const saved = readPersisted();
          if (saved?.token && saved.token !== token.value) {
            token.value = saved.token;
            phone.value = saved.phone ?? phone.value;
            blocking.reverify = false;
            if (phase.value === 'landing' || phase.value === 'otp' || phase.value === 'account' || phase.value === 'resume') void boot();
            else void refresh();
          }
        }
      };
      channel.postMessage({ type: 'hello', tabId });
      setInterval(() => {
        channel?.postMessage({ type: 'ping', tabId });
        const now = Date.now();
        lastSeen.forEach((t, id) => now - t > 12_000 && lastSeen.delete(id));
        otherTabActive.value = lastSeen.size > 0;
      }, 5000);
      window.addEventListener('pagehide', () => channel?.postMessage({ type: 'bye', tabId }));
    } catch {
      /* navegador sin BroadcastChannel */
    }
    window.addEventListener('storage', (e) => {
      if (e.key !== LS_KEY) return;
      const saved = readPersisted();
      if (!saved?.token && token.value) signOut();
    });
    window.addEventListener('online', () => {
      if (pending.size) {
        retryDelay = 2000;
        void flushAll();
      }
    });
    window.addEventListener('offline', () => {
      if (pending.size) saveStatus.value = 'offline';
    });
    window.addEventListener('beforeunload', (e) => {
      if (pending.size || inflight.size) {
        void flushAll();
        e.preventDefault();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flushAll();
    });
  };
  setupTabs();

  return {
    // state
    token,
    phone,
    app,
    phase,
    currentStep,
    drafts,
    serverErrors,
    saveStatus,
    savedAt,
    blocking,
    otherTabActive,
    bootError,
    allComplete,
    // actions
    boot,
    refresh,
    setSession,
    signOut,
    touch,
    flush,
    flushAll,
    completeStep,
    setFocused,
    applyView,
    enterApp,
    goTo,
    isUnlocked,
    isComplete,
    firstIncompleteStep,
    nextStep,
    prevStep,
    handleBlockingError,
    hasPending: () => pending.size > 0 || inflight.size > 0,
    filesOf,
    fileOf,
    syncFiles,
  };
});
