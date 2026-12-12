/**
 * Tipos del auto-registro de cleaners (docs/onboarding-spec.md v1). Los campos
 * de `data` por paso son los de la API y están documentados en onboarding.steps.ts.
 */

export type Lang = 'en' | 'es';

export const STEP_KEYS = [
  'language',
  'account',
  'consent',
  'photo',
  'identity',
  'ssn',
  'work_permit',
  'banking',
  'w9',
  'review',
] as const;

export type StepKey = (typeof STEP_KEYS)[number];

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'needs_changes'
  | 'withdrawn'
  | 'purged';

export type FileKind = 'profile_photo' | 'id_front' | 'id_back' | 'ssn_card' | 'work_permit' | 'bank_proof';

export interface UploadedFile {
  fileId: string;
  kind: FileKind;
  mime: string;
  size: number;
  /** URL firmada de 5 minutos (GET /onboarding/files/:id?exp&sig). */
  previewUrl: string;
  createdAt?: string;
}

export interface StepState {
  complete: boolean;
  data: Record<string, any>;
  errors?: Record<string, string>;
}

export interface ChangeRequest {
  step: StepKey;
  note: string;
}

export interface ApplicationView {
  id: string;
  status: ApplicationStatus;
  language: Lang;
  devicePlatform?: 'ios' | 'android' | null;
  currentStep: StepKey;
  steps: Partial<Record<StepKey, StepState>>;
  files: UploadedFile[];
  consent: { signed: boolean; signatureId?: string; version?: string | null; signedAt?: string | null };
  w9: { signed: boolean; documentId?: string };
  changeRequests: ChangeRequest[];
  submittedAt?: string | null;
  decidedAt?: string | null;
  rejectionReason?: string | null;
}

export interface LegalDocument {
  id: string;
  code: string;
  version: string;
  language: Lang;
  title: string;
  html: string;
  effectiveDate: string;
  sha256: string;
}

export interface SignaturePayload {
  method: 'drawn' | 'typed';
  imageDataUrl?: string;
  typedName?: string;
}

export interface ConsentPayload {
  legalDocumentId: string;
  consents: { read: true; authorize: true; esign: true };
  signature: SignaturePayload;
  fullName: string;
  /** Idioma en que se leyó (se firma siempre la versión en inglés). */
  readingLanguage?: 'en' | 'es';
}

/** Documento firmado (GET /onboarding/me/documents). El W-9 es la fila con code 'W9'. */
export interface SignedDocument {
  id: string;
  code: string;
  version: string;
  language: Lang;
  title: string | null;
  fullName: string;
  method: 'drawn' | 'typed';
  signedAt: string;
  /** URL absoluta firmada que vence en 5 minutos: pedir una nueva antes de abrir. */
  pdfUrl: string | null;
}

export const W9_CODE = 'W9';
export const CONSENT_CODE = 'QPS-LEGAL-001';

export interface StartPayload {
  phone: string;
  email: string;
  firstName: string;
  lastName: string;
  language: Lang;
  /** Celular donde usará la app. */
  devicePlatform?: 'ios' | 'android';
}
