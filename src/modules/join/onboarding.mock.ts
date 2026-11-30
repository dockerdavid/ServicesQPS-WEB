import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { ApplicationView, FileKind, Lang, StepKey, UploadedFile } from './onboarding.types';
import { STEP_KEYS } from './onboarding.types';
import legalEs from './legal/QPS-LEGAL-001-es.html?raw';
import legalEn from './legal/QPS-LEGAL-001-en.html?raw';

/**
 * Adaptador axios en memoria que implementa el contrato del aspirante
 * (solo para desarrollo, VITE_ONBOARDING_MOCK=true). OTP: 123456.
 * Como el servidor real, guarda los datos sensibles solo como last4.
 * Ayudas de prueba en window.__qpsOnboardingMock.
 */

interface MockDb {
  apps: Record<string, ApplicationView & { phone: string }>;
  tokens: Record<string, string>; // token -> appId
}

const DB_KEY = 'qps.onboarding.mock.db';
const OTP = '123456';

const load = (): MockDb => {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return { apps: {}, tokens: {} };
};
const db: MockDb = load();
const save = () => {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* ignore */
  }
};

const flags = {
  offline: false,
  disabled: false,
  rateLimitNext: false,
  latency: 350,
  expireTokens: false,
};

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const SENSITIVE: Record<string, string> = {
  taxId: 'ssnLast4',
  accountNumber: 'accountLast4',
  routingNumber: 'routingLast4',
  idNumber: 'idNumberLast4',
  permitNumber: 'permitNumberLast4',
  tin: 'tinLast4',
};

const REQUIRED: Partial<Record<StepKey, string[]>> = {
  account: ['firstName', 'lastName', 'email', 'phone'],
  photo: ['fileId'],
  identity: ['idType', 'idNumberLast4', 'idExpiry', 'dateOfBirth', 'frontFileId', 'street', 'city', 'state', 'zip'],
  ssn: ['taxIdType', 'ssnLast4'],
  banking: ['bankName', 'accountHolderName', 'routingLast4', 'accountLast4', 'accountType'],
  w9: ['name', 'taxClassification', 'street', 'city', 'state', 'zip'],
};

const reply = (config: InternalAxiosRequestConfig, status: number, data: any, headers: Record<string, string> = {}) =>
  new Promise<AxiosResponse>((resolve, reject) => {
    setTimeout(() => {
      const response: AxiosResponse = {
        data,
        status,
        statusText: String(status),
        headers: new AxiosHeaders(headers),
        config,
      };
      if (status >= 400) {
        reject(new AxiosError(data?.message ?? `HTTP ${status}`, 'ERR_BAD_REQUEST', config, {}, response));
      } else resolve(response);
    }, flags.latency * (0.6 + Math.random() * 0.8));
  });

const freshApp = (phone: string, body: any): ApplicationView & { phone: string } => {
  const steps: ApplicationView['steps'] = {};
  STEP_KEYS.forEach((k) => (steps[k] = { complete: false, data: {} }));
  steps.language = { complete: true, data: { language: body.language ?? 'en' } };
  steps.account = {
    complete: true,
    data: { firstName: body.firstName, lastName: body.lastName, email: body.email, phone },
  };
  return {
    id: uid(),
    phone,
    status: 'draft',
    language: body.language ?? 'en',
    currentStep: 'consent',
    steps,
    files: [],
    consent: { signed: false },
    w9: { signed: false },
    changeRequests: [],
  };
};

const view = (app: ApplicationView & { phone: string }): ApplicationView => {
  const { phone: _phone, ...rest } = app;
  return JSON.parse(JSON.stringify(rest));
};

const pendingOtp: Record<string, { tries: number }> = {};

const tinyPdf = (title: string) => {
  const text = `${title} - MOCK signed copy ${new Date().toISOString()}`.replace(/[()\\]/g, '');
  const stream = `BT /F1 14 Tf 60 750 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => (pdf += `${String(o).padStart(10, '0')} 00000 n \n`));
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
};

const findApp = (config: InternalAxiosRequestConfig) => {
  const auth = String(config.headers?.Authorization ?? '');
  const token = auth.replace(/^Bearer\s+/i, '');
  if (flags.expireTokens) return null;
  const id = db.tokens[token];
  return id ? db.apps[id] ?? null : null;
};

const parseBody = (config: InternalAxiosRequestConfig) => {
  if (!config.data || config.data instanceof FormData) return config.data ?? {};
  try {
    return typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  } catch {
    return {};
  }
};

const simulateUpload = async (config: InternalAxiosRequestConfig, size: number) => {
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 120));
    config.onUploadProgress?.({ loaded: (size * i) / steps, total: size, bytes: size / steps, lengthComputable: true } as any);
  }
};

export const mockAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const url = (config.url ?? '').replace(/^https?:\/\/[^/]+/, '');
  const method = (config.method ?? 'get').toLowerCase();
  const body = parseBody(config);

  if (flags.offline) {
    await new Promise((r) => setTimeout(r, 300));
    throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  }
  if (flags.disabled) return reply(config, 503, { message: 'Onboarding disabled' });
  if (flags.rateLimitNext && (url.endsWith('/start') || url.endsWith('/resume'))) {
    flags.rateLimitNext = false;
    return reply(config, 429, { message: 'Too many requests' }, { 'retry-after': '45' });
  }

  // ---- públicos ----
  const legal = url.match(/^\/onboarding\/legal\/([^/]+)\/active$/);
  if (legal && method === 'get') {
    const lang: Lang = config.params?.lang === 'es' ? 'es' : 'en';
    return reply(config, 200, {
      id: `legal-${lang}-1`,
      code: decodeURIComponent(legal[1]),
      version: '1.0',
      language: lang,
      title:
        lang === 'es'
          ? 'QPS APP – Protección de datos personales y consentimiento'
          : 'QPS APP – Personal Data Protection & Consent Agreement',
      html: (lang === 'es' ? legalEs : legalEn) + '<script>alert(1)</script>',
      effectiveDate: '2026-12-01',
      sha256: 'mock',
    });
  }

  if (url === '/onboarding/start' && method === 'post') {
    const phone = String(body.phone ?? '');
    if (!/^\+1\d{10}$/.test(phone)) return reply(config, 400, { message: 'Invalid phone', errors: { phone: 'invalid' } });
    const existing = Object.values(db.apps).find((a) => a.phone === phone && !['approved', 'rejected', 'withdrawn'].includes(a.status));
    if (!existing) {
      const app = freshApp(phone, body);
      db.apps[app.id] = app;
      save();
    }
    pendingOtp[phone] = { tries: 0 };
    return reply(config, 200, { otpSent: true, resumeHint: existing ? 'existing' : undefined });
  }

  if (url === '/onboarding/resume' && method === 'post') {
    const phone = String(body.phone ?? '');
    const existing = Object.values(db.apps).find((a) => a.phone === phone);
    pendingOtp[phone] = { tries: 0 };
    return reply(config, 200, { otpSent: true, resumeHint: existing ? 'existing' : 'none' });
  }

  if (url === '/onboarding/verify' && method === 'post') {
    const phone = String(body.phone ?? '');
    const p = pendingOtp[phone] ?? { tries: 0 };
    p.tries += 1;
    pendingOtp[phone] = p;
    if (p.tries > 5) return reply(config, 429, { message: 'Too many attempts' }, { 'retry-after': '60' });
    if (body.code !== OTP) return reply(config, 400, { message: 'Invalid code', errors: { code: 'invalid' } });
    const app = Object.values(db.apps).find((a) => a.phone === phone);
    if (!app) return reply(config, 404, { message: 'No application for this phone' });
    flags.expireTokens = false;
    const token = `mock.${uid()}`;
    db.tokens[token] = app.id;
    save();
    return reply(config, 200, { token, application: view(app) });
  }

  // ---- aspirante ----
  if (!url.startsWith('/onboarding/me')) return reply(config, 404, { message: 'Not found' });
  const app = findApp(config);
  if (!app) return reply(config, 401, { message: 'Unauthorized' });

  if (url === '/onboarding/me' && method === 'get') return reply(config, 200, view(app));

  const stepMatch = url.match(/^\/onboarding\/me\/steps\/([a-z0-9_]+)$/);
  if (stepMatch && method === 'patch') {
    const key = stepMatch[1] as StepKey;
    if (!STEP_KEYS.includes(key)) return reply(config, 404, { message: 'Unknown step' });
    const idx = STEP_KEYS.indexOf(key);
    if (idx >= 3 && !app.consent.signed) return reply(config, 409, { code: 'CONSENT_REQUIRED', message: 'Consent required' });
    const step = app.steps[key] ?? { complete: false, data: {} };
    const incoming: Record<string, any> = { ...(body.data ?? {}) };
    for (const [field, last4] of Object.entries(SENSITIVE)) {
      if (incoming[field]) {
        incoming[last4] = String(incoming[field]).replace(/\D/g, '').slice(-4) || String(incoming[field]).slice(-4);
        delete incoming[field];
      }
    }
    step.data = { ...step.data, ...incoming };
    if (key === 'language' && incoming.language) app.language = incoming.language;
    if (body.complete) {
      const errors: Record<string, string> = {};
      (REQUIRED[key] ?? []).forEach((f) => {
        if (step.data[f] === undefined || step.data[f] === '' || step.data[f] === null) errors[f] = 'required';
      });
      if (key === 'identity' && step.data.idType !== 'passport' && !step.data.backFileId) errors.backFileId = 'required';
      if (key === 'work_permit' && step.data.needsPermit === undefined) errors.needsPermit = 'required';
      if (key === 'w9' && !app.w9.signed) errors.signature = 'required';
      if (Object.keys(errors).length) {
        step.errors = errors;
        app.steps[key] = step;
        save();
        return reply(config, 422, { message: 'Validation failed', errors });
      }
      step.complete = true;
      step.errors = undefined;
      const next = STEP_KEYS.find((k, i) => i > idx && !app.steps[k]?.complete);
      if (next) app.currentStep = next;
      // corregir un paso marcado por el revisor lo retira de la lista
      app.changeRequests = app.changeRequests.filter((c) => c.step !== key || app.status !== 'needs_changes');
    }
    app.steps[key] = step;
    save();
    return reply(config, 200, view(app));
  }

  if (url === '/onboarding/me/files' && method === 'post') {
    const form = body as FormData;
    const file = form.get?.('file') as File | null;
    const kind = String(form.get?.('kind') ?? '') as FileKind;
    if (!file) return reply(config, 400, { message: 'file required' });
    if (file.size > 10 * 1024 * 1024) return reply(config, 413, { message: 'File too large' });
    await simulateUpload(config, file.size);
    const up: UploadedFile = {
      fileId: uid(),
      kind,
      mime: file.type || 'image/jpeg',
      size: file.size,
      previewUrl: URL.createObjectURL(file),
    };
    app.files.push(up);
    save();
    return reply(config, 201, up);
  }

  const del = url.match(/^\/onboarding\/me\/files\/(.+)$/);
  if (del && method === 'delete') {
    app.files = app.files.filter((f) => f.fileId !== decodeURIComponent(del[1]));
    save();
    return reply(config, 204, null);
  }

  if (url === '/onboarding/me/consent' && method === 'post') {
    const c = body.consents ?? {};
    if (!c.read || !c.authorize || !c.esign) return reply(config, 400, { message: 'All consents required' });
    const sig = body.signature ?? {};
    if (!(sig.method === 'drawn' ? sig.imageDataUrl : sig.typedName)) return reply(config, 400, { message: 'Signature required' });
    const signedAt = new Date().toISOString();
    const pdfUrl = tinyPdf('QPS-LEGAL-001');
    app.consent = { signed: true, signatureId: uid(), version: '1.0', signedAt };
    app.steps.consent = { complete: true, data: { fullName: body.fullName, method: sig.method, pdfUrl } };
    app.currentStep = 'photo';
    save();
    return reply(config, 201, { signatureId: app.consent.signatureId, signedAt, pdfUrl });
  }

  if (url === '/onboarding/me/w9/sign' && method === 'post') {
    const pdfUrl = tinyPdf('IRS Form W-9');
    app.w9 = { signed: true, documentId: uid() };
    app.steps.w9 = { ...(app.steps.w9 ?? { complete: false, data: {} }), data: { ...(app.steps.w9?.data ?? {}), pdfUrl } };
    save();
    return reply(config, 201, { w9DocumentId: app.w9.documentId, pdfUrl });
  }

  if (url === '/onboarding/me/documents' && method === 'get') {
    const docs = [];
    if (app.consent.signed)
      docs.push({ id: app.consent.signatureId, kind: 'consent', title: 'QPS-LEGAL-001', signedAt: app.consent.signedAt, pdfUrl: app.steps.consent?.data.pdfUrl ?? tinyPdf('QPS-LEGAL-001') });
    if (app.w9.signed) docs.push({ id: app.w9.documentId, kind: 'w9', title: 'W-9', pdfUrl: app.steps.w9?.data.pdfUrl ?? tinyPdf('W-9') });
    return reply(config, 200, docs);
  }

  if (url === '/onboarding/me/submit' && method === 'post') {
    const missing = STEP_KEYS.filter((k) => k !== 'review' && !app.steps[k]?.complete);
    if (missing.length || !app.consent.signed) return reply(config, 422, { message: 'Incomplete steps', errors: Object.fromEntries(missing.map((m) => [m, 'incomplete'])) });
    app.status = 'submitted';
    app.submittedAt = new Date().toISOString();
    app.changeRequests = [];
    app.steps.review = { complete: true, data: {} };
    save();
    return reply(config, 200, view(app));
  }

  if (url === '/onboarding/me/withdraw' && method === 'post') {
    app.status = 'withdrawn';
    save();
    return reply(config, 200, view(app));
  }

  return reply(config, 404, { message: 'Not found' });
};

// Ayudas manuales para pruebas (consola / Playwright)
if (typeof window !== 'undefined') {
  (window as any).__qpsOnboardingMock = {
    flags,
    db,
    reset() {
      db.apps = {};
      db.tokens = {};
      save();
    },
    setStatus(status: ApplicationView['status'], changeRequests: ApplicationView['changeRequests'] = [], extra: Partial<ApplicationView> = {}) {
      Object.values(db.apps).forEach((a) => {
        a.status = status;
        a.changeRequests = changeRequests;
        if (status !== 'draft' && !a.submittedAt) a.submittedAt = new Date(Date.now() - 3600_000).toISOString();
        if (['approved', 'rejected'].includes(status)) a.decidedAt = new Date().toISOString();
        changeRequests.forEach((c) => {
          if (a.steps[c.step]) a.steps[c.step]!.complete = false;
        });
        Object.assign(a, extra);
      });
      save();
    },
  };
}
