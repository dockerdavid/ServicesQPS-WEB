import axios, { type AxiosProgressEvent } from 'axios';
import type {
  ApplicationView,
  ConsentPayload,
  FileKind,
  Lang,
  LegalDocument,
  SignaturePayload,
  SignedDocument,
  StartPayload,
  StepKey,
  UploadedFile,
} from './onboarding.types';

/**
 * Único punto de contacto con la API de onboarding del aspirante.
 * Cada función corresponde 1:1 a un endpoint de docs/onboarding-spec.md.
 *
 * Instancia propia de axios (igual que ApprovalLinkView): sin los
 * interceptores del panel (token de usuario, gate de cambio de clave,
 * redirección a /auth). El token del aspirante lo inyecta el store.
 */
export const onboardingApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 30_000,
});

let tokenProvider: () => string | null = () => null;
export const setApplicantTokenProvider = (fn: () => string | null) => {
  tokenProvider = fn;
};

onboardingApi.interceptors.request.use((config) => {
  const token = tokenProvider();
  if (token && config.url?.startsWith('/onboarding/me')) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const call = async <T>(fn: () => Promise<{ data: T }>): Promise<T> => (await fn()).data;

export const OnboardingServices = {
  // ---- acceso público ----
  start: (body: StartPayload) =>
    call<{ otpSent: boolean; resumeHint?: string }>(() => onboardingApi.post('/onboarding/start', body)),

  verify: (body: { phone: string; code: string }) =>
    call<{ token: string; application: ApplicationView }>(() => onboardingApi.post('/onboarding/verify', body)),

  resume: (body: { phone: string }) =>
    call<{ otpSent: boolean; resumeHint?: string }>(() => onboardingApi.post('/onboarding/resume', body)),

  getActiveLegal: (code: string, lang: Lang) =>
    call<LegalDocument>(() =>
      onboardingApi.get(`/onboarding/legal/${encodeURIComponent(code)}/active`, { params: { lang } }),
    ),

  // ---- aspirante autenticado (Bearer applicantToken) ----
  me: () => call<ApplicationView>(() => onboardingApi.get('/onboarding/me')),

  patchStep: (step: StepKey, data: Record<string, unknown>, complete?: boolean) =>
    call<ApplicationView>(() =>
      onboardingApi.patch(`/onboarding/me/steps/${step}`, complete ? { data, complete: true } : { data }),
    ),

  uploadFile: (
    file: Blob,
    kind: FileKind,
    filename: string,
    onProgress?: (pct: number) => void,
    signal?: AbortSignal,
  ) => {
    const form = new FormData();
    form.append('file', file, filename);
    form.append('kind', kind);
    return call<UploadedFile>(() =>
      onboardingApi.post('/onboarding/me/files', form, {
        signal,
        timeout: 120_000,
        onUploadProgress: (e: AxiosProgressEvent) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      }),
    );
  },

  deleteFile: (fileId: string) =>
    call<void>(() => onboardingApi.delete(`/onboarding/me/files/${encodeURIComponent(fileId)}`)),

  signConsent: (body: ConsentPayload) =>
    call<{ signatureId: string; signedAt: string; pdfUrl: string }>(() =>
      onboardingApi.post('/onboarding/me/consent', body),
    ),

  signW9: (signature: SignaturePayload) =>
    call<{ w9DocumentId: string; pdfUrl: string }>(() => onboardingApi.post('/onboarding/me/w9/sign', { signature })),

  documents: () => call<SignedDocument[]>(() => onboardingApi.get('/onboarding/me/documents')),

  /**
   * Descarga la copia firmada más reciente de un documento (QPS-LEGAL-001 o W9).
   * Las URLs firmadas vencen en 5 minutos: siempre se pide una nueva. El PDF
   * llega como `attachment`, así que navegar a él descarga sin salir de la página.
   */
  downloadSigned: async (code: string): Promise<boolean> => {
    const docs = await OnboardingServices.documents();
    const doc = docs.find((d) => d.code === code && d.pdfUrl);
    if (!doc?.pdfUrl) return false;
    const a = document.createElement('a');
    a.href = absoluteApiUrl(doc.pdfUrl);
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  },

  submit: () => call<ApplicationView>(() => onboardingApi.post('/onboarding/me/submit')),

  withdraw: () => call<ApplicationView>(() => onboardingApi.post('/onboarding/me/withdraw')),
};

// ---------------------------------------------------------------------------
// Clasificación de errores para la UI
// ---------------------------------------------------------------------------

export type ApiErrorKind =
  | 'network'
  | 'unauthorized'
  /** La solicitud de esta sesión ya no existe: empezar de cero. */
  | 'gone'
  | 'consent_required'
  | 'rate_limited'
  | 'disabled'
  | 'validation'
  | 'conflict'
  | 'server';

export interface ApiErrorInfo {
  kind: ApiErrorKind;
  status?: number;
  message?: string;
  retryAfterSec?: number;
  fieldErrors?: Record<string, string>;
}

export const classifyError = (e: any): ApiErrorInfo => {
  if (axios.isCancel?.(e)) return { kind: 'network' };
  const res = e?.response;
  if (!res) return { kind: 'network' };
  const status: number = res.status;
  const body = res.data ?? {};
  const rawMsg = body.message;
  const message = Array.isArray(rawMsg) ? rawMsg.join(' ') : typeof rawMsg === 'string' ? rawMsg : undefined;
  const fieldErrors: Record<string, string> | undefined =
    body.errors && typeof body.errors === 'object' && !Array.isArray(body.errors) ? body.errors : undefined;

  if (status === 401 && body.code === 'APPLICATION_GONE') return { kind: 'gone', status, message };
  if (status === 401) return { kind: 'unauthorized', status, message };
  if (status === 409) {
    const code = String(body.code ?? body.error ?? message ?? '').toLowerCase();
    // Los pasos 3+ responden 409 si falta el consentimiento (contrato).
    if (code.includes('consent') || !code) return { kind: 'consent_required', status, message };
    return { kind: 'conflict', status, message };
  }
  if (status === 429) {
    const header = Number(res.headers?.['retry-after']);
    const retryAfterSec = Number.isFinite(header) && header > 0 ? header : Number(body.retryAfter) || 60;
    return { kind: 'rate_limited', status, message, retryAfterSec };
  }
  if (status === 503) return { kind: 'disabled', status, message };
  if (status === 400 || status === 422) return { kind: 'validation', status, message, fieldErrors };
  return { kind: 'server', status, message };
};

/** Las URLs firmadas pueden venir relativas a la API. */
export const absoluteApiUrl = (url?: string | null) => {
  if (!url) return '';
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  const base = String(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
};
