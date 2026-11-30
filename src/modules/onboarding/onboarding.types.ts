/**
 * Tipos del auto-registro de cleaners. Reflejan el contrato compartido
 * docs/onboarding-spec.md (v1). Los nombres de campos de `data` por paso no
 * los fija el contrato: los que usamos aquí están documentados en
 * STEP_FIELDS (ver onboarding.services.ts) para alinearlos al fusionar.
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
  previewUrl: string;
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
  currentStep: StepKey;
  steps: Partial<Record<StepKey, StepState>>;
  files: UploadedFile[];
  consent: { signed: boolean; signatureId?: string; version?: string; signedAt?: string };
  w9: { signed: boolean; documentId?: string };
  changeRequests: ChangeRequest[];
  submittedAt?: string;
  decidedAt?: string;
  rejectionReason?: string;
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
}

export interface SignedDocument {
  id: string;
  kind: 'consent' | 'w9';
  title?: string;
  signedAt?: string;
  pdfUrl: string;
}

export interface StartPayload {
  phone: string;
  email: string;
  firstName: string;
  lastName: string;
  language: Lang;
}
