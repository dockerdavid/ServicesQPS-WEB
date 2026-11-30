/**
 * Tipos del auto-registro de cleaners (lado admin). Siguen el contrato de
 * docs/onboarding-spec.md. Donde el contrato no fija la forma exacta (detalle
 * admin, audit log, respuesta de aprobar), los campos extra son opcionales y la
 * UI funciona sin ellos.
 */

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'needs_changes'
  | 'approved'
  | 'rejected'
  | 'withdrawn'
  | 'purged';

export type StepKey =
  | 'language'
  | 'account'
  | 'consent'
  | 'photo'
  | 'identity'
  | 'ssn'
  | 'work_permit'
  | 'banking'
  | 'w9'
  | 'review';

export type FileKind = 'profile_photo' | 'id_front' | 'id_back' | 'ssn_card' | 'work_permit' | 'bank_proof';

export type RevealField = 'ssn' | 'accountNumber' | 'routingNumber' | 'idNumber';

export type Lang = 'en' | 'es';

export interface ApplicationFile {
  fileId: string;
  kind: FileKind;
  mime: string;
  size: number;
  previewUrl?: string;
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

/** `ApplicationView` del contrato. */
export interface ApplicationView {
  id: string;
  status: ApplicationStatus;
  language: Lang;
  currentStep: StepKey | number;
  steps: Partial<Record<StepKey, StepState>>;
  files: ApplicationFile[];
  consent: { signed: boolean; signatureId?: string; version?: string; signedAt?: string };
  w9: { signed: boolean; documentId?: string; signedAt?: string };
  changeRequests: ChangeRequest[];
  submittedAt?: string | null;
  decidedAt?: string | null;
  rejectionReason?: string | null;
}

/** Fila del listado (`GET /admin/onboarding/applications`). El contrato solo dice
 *  `PageDto`; se aceptan los datos de contacto en la raíz o dentro de `steps.account`. */
export interface ApplicationListItem {
  id: string;
  status: ApplicationStatus;
  language: Lang;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  /** 0-100. Si el API no lo manda se calcula con `steps`. */
  progress?: number;
  steps?: Partial<Record<StepKey, Pick<StepState, 'complete'> & Partial<StepState>>>;
  submittedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Detalle admin (`GET /admin/onboarding/applications/:id`): ApplicationView +
 *  datos de contacto/fechas. Sensibles enmascarados (ssnLast4, accountLast4…). */
export interface AdminApplicationDetail extends ApplicationView {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
  userId?: string | null;
  reviewedBy?: { id: string; name: string } | null;
  /** Si el API ya calcula duplicados contra `users`, se usan; si no, la web los busca. */
  duplicates?: { field: 'phone' | 'email'; userId: string; name: string; value?: string }[];
}

export interface PageMeta {
  page: number;
  take: number;
  totalCount: number;
  pageCount: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface PageDto<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApproveResult {
  /** Contraseña temporal: se muestra UNA sola vez. */
  temporaryPassword: string;
  username?: string;
  userId?: string;
  smsSent?: boolean;
  application?: AdminApplicationDetail;
}

export interface AuditEntry {
  id: string;
  applicationId?: string;
  action: string;
  actorUserId?: string | null;
  actorName?: string | null;
  field?: string | null;
  reason?: string | null;
  details?: Record<string, any> | string | null;
  ip?: string | null;
  createdAt: string;
}

export interface LegalDocument {
  id: string;
  code: string;
  version: string;
  language: Lang;
  title: string;
  html?: string;
  effectiveDate: string;
  sha256?: string;
  isActive?: boolean;
  requiresReacceptance?: boolean;
  createdAt?: string;
  activatedAt?: string | null;
}

export interface NewLegalDocument {
  code: string;
  version: string;
  language: Lang;
  title: string;
  html: string;
  effectiveDate: string;
  requiresReacceptance: boolean;
}

export interface LegalSignature {
  id: string;
  legalDocumentId: string;
  code: string;
  version: string;
  language: Lang;
  documentSha256?: string;
  applicationId?: string | null;
  userId?: string | null;
  fullName: string;
  method: 'drawn' | 'typed';
  signedAt: string;
  ip?: string | null;
  pdfSha256?: string | null;
  user?: { id: string; name: string } | null;
}

export type TrainingKey = 'app_usage' | 'cleaning_tips';

export interface TrainingVideo {
  key: TrainingKey;
  title_es: string;
  title_en: string;
  videoUrl_es: string;
  videoUrl_en: string;
  required: boolean;
  order: number;
}

export type OnboardingUserStatus = 'training_pending' | 'active' | null;
