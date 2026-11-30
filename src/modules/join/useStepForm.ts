import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useApplicantStore } from './onboarding.store';
import type { StepKey } from './onboarding.types';
import { t } from './onboarding.i18n';

const KNOWN = new Set([
  'required', 'email', 'phone', 'zip', 'date', 'expired', 'under18', 'aba', 'account', 'mismatch', 'ssn', 'itin', 'ein', 'code', 'file',
]);

/** Códigos de la API (step-validation.ts) → claves de i18n. */
const SERVER_CODES: Record<string, string> = {
  underage: 'under18',
  file_required: 'file',
  phone_locked: 'phoneLocked',
  unknown_field: 'invalidServer',
};

/** `invalid` de la API: mensaje específico según el campo. */
const INVALID_BY_FIELD: Record<string, string> = {
  email: 'email',
  zip: 'zip',
  routingNumber: 'aba',
  accountNumber: 'account',
  idExpiration: 'date',
  permitExpiration: 'date',
  dateOfBirth: 'date',
  ein: 'ein',
};

/** Traduce un código de error (cliente o servidor) al idioma activo. */
export const errorText = (code?: string | null, field?: string, ctx: Record<string, any> = {}) => {
  if (!code) return null;
  if (KNOWN.has(code)) return t(`errors.${code}`);
  if (SERVER_CODES[code]) return t(`errors.${SERVER_CODES[code]}`);
  if (code === 'invalid' && field) {
    if (field === 'taxId') return t(`errors.${ctx.taxIdType === 'itin' ? 'itin' : ctx.taxIdType === 'ein' ? 'ein' : 'ssn'}`);
    if (field === 'tin') return t(`errors.${ctx.tinType === 'ein' ? 'ein' : 'ssn'}`);
    if (INVALID_BY_FIELD[field]) return t(`errors.${INVALID_BY_FIELD[field]}`);
  }
  return t('errors.invalidServer');
};

/**
 * Lógica común de un paso: borrador del store (autosave al cambiar,
 * guardado inmediato al salir del campo), errores en línea y "Continuar".
 */
export const useStepForm = (step: StepKey, validate: (d: Record<string, any>) => Record<string, string>) => {
  const store = useApplicantStore();
  const d = computed(() => store.drafts[step]);
  const touched = reactive(new Set<string>());
  const showAll = ref(false);
  const busy = ref(false);
  const formError = ref<string | null>(null);

  // Cambios del usuario (mutación del mismo objeto) → autosave con debounce.
  // Si el objeto se reemplaza (hidratación desde el servidor) no se guarda.
  watch(
    () => store.drafts[step],
    (n, o) => {
      if (n === o) {
        store.touch(step);
        if (formError.value && showAll.value) formError.value = null;
      }
    },
    { deep: true },
  );

  const clientErrors = computed(() => validate(d.value ?? {}));

  const err = (field: string): string | null => {
    const c = clientErrors.value[field];
    if (c && (showAll.value || touched.has(field))) return errorText(c);
    const s = store.serverErrors[step]?.[field];
    return s ? errorText(s, field, d.value ?? {}) : null;
  };

  const blur = (field: string) => {
    touched.add(field);
    store.setFocused(null);
    void store.flush(step);
  };
  const focus = () => store.setFocused(step);

  const focusFirstError = async () => {
    await nextTick();
    const el = document.querySelector<HTMLElement>('.qj-step [aria-invalid="true"]');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  /** Valida y marca completo. Devuelve true si se puede avanzar. */
  const submit = async (extra?: () => Promise<boolean> | boolean): Promise<boolean> => {
    if (busy.value) return false;
    showAll.value = true;
    formError.value = null;
    if (Object.keys(clientErrors.value).length) {
      formError.value = t('errors.fixBelow');
      await focusFirstError();
      return false;
    }
    busy.value = true;
    try {
      if (extra && !(await extra())) return false;
      const res = await store.completeStep(step);
      if (res.ok) return true;
      if (res.info?.kind === 'network') formError.value = t('errors.network');
      else if (res.info?.kind === 'validation') {
        formError.value = t('errors.fixBelow');
        await focusFirstError();
      } else if (res.info?.kind === 'rate_limited') formError.value = t('errors.rateLimited', { s: res.info.retryAfterSec ?? 60 });
      else if (res.info?.kind === 'server') formError.value = t('errors.generic');
      return false;
    } finally {
      busy.value = false;
    }
  };

  return { store, d, err, blur, focus, submit, busy, formError, showAll, touched };
};
