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

/** Archivo en el detalle admin. Se descarga con el JWT por `url`
 *  (`/admin/onboarding/files/:fileId`); `restricted` = el rol no puede verlo (SSN/banco para rol 9). */
export interface ApplicationFile {
  fileId: string;
  kind: FileKind;
  mime: string;
  size: number;
  createdAt?: string;
  url?: string;
  restricted?: boolean;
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

/** Fila del listado (`GET /admin/onboarding/applications`, PageDto). */
export interface ApplicationListItem {
  id: string;
  status: ApplicationStatus;
  language: Lang;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  userId?: string | null;
  /** Pasos guardados con `complete: true` (de los 10 del wizard, tal como están en BD). */
  stepsComplete?: number;
  /** Solo en el detalle (para calcular el avance con los pasos reales). */
  steps?: Partial<Record<StepKey, Pick<StepState, 'complete'> & Partial<StepState>>>;
  submittedAt?: string | null;
  decidedAt?: string | null;
  createdAt?: string;
  lastActivityAt?: string | null;
}

/** Detalle admin (`GET /admin/onboarding/applications/:id`): ApplicationView +
 *  contacto (`applicant`) y fechas. Sensibles enmascarados (ssnLast4, accountLast4…). */
export interface AdminApplicationDetail extends ApplicationView {
  files: ApplicationFile[];
  applicant: { firstName?: string | null; lastName?: string | null; email?: string | null; phone?: string | null };
  createdAt?: string;
  userId?: string | null;
  reviewerUserId?: string | null;
  reviewNotes?: string | null;
  reviewStartedAt?: string | null;
  withdrawnAt?: string | null;
  purgedAt?: string | null;
  lastActivityAt?: string | null;
  startIp?: string | null;
  submitIp?: string | null;
  /** Derivado de la fecha de nacimiento cifrada (la fecha nunca viaja). */
  /** Teléfono confirmado al aprobar y el detectado por el navegador del registro. */
  devicePlatform?: 'ios' | 'android' | null;
  detectedPlatform?: 'ios' | 'android' | null;
  /** Celular desde el que llenó el registro. */
  browserPlatform?: 'ios' | 'android' | null;
  /** Solo Android: falta agregarla a Google Play / ya se le envió el link. */
  androidAccess?: 'pending' | 'added' | null;
  androidAddedAt?: string | null;
  androidDownloadUrl?: string | null;
  identityChecks?: { age: number | null; isAdult: boolean | null };
  /** Duplicados contra `users` (si el API los calculara); si no, la web los busca. */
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

/** `POST /admin/onboarding/applications/:id/approve`. */
export interface ApproveResult {
  /** Contraseña temporal: se muestra UNA sola vez. */
  temporaryPassword: string;
  user: { id: string; username: string; name: string };
  application: AdminApplicationDetail;
  /** Link de descarga enviado en el SMS (iPhone: código de Apple de un solo uso). */
  download?: {
    iosUrl: string | null;
    androidUrl: string | null;
    iosCodesRemaining: number | null;
    noCodesLeft: boolean;
    /** Android: el link se envía después, con "Usuaria agregada". */
    androidPending?: boolean;
  };
}

/** `GET /admin/onboarding/audit?applicationId=`. */
export interface AuditEntry {
  id: string;
  applicationId?: string | null;
  action: string;
  actorType: 'applicant' | 'admin' | 'system' | string;
  actorUserId?: string | null;
  detail?: Record<string, any> | null;
  ip?: string | null;
  userAgent?: string | null;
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
  issuedDate?: string | null;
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
  title?: string;
  html: string;
  effectiveDate: string;
  issuedDate?: string;
  requiresReacceptance: boolean;
}

/** Fila de `GET /admin/legal/signatures` (el W-9 es una firma con code `W9`). */
export interface LegalSignature {
  id: string;
  code: string;
  version: string;
  language: Lang;
  title?: string | null;
  documentSha256?: string;
  applicationId?: string | null;
  userId?: string | null;
  fullName: string;
  method: 'drawn' | 'typed';
  signedAt: string;
  ip?: string | null;
  userAgent?: string | null;
  pdfSha256?: string | null;
  /** URL firmada de 5 min (el admin descarga con su JWT por /download). */
  pdfUrl?: string | null;
}

export const W9_CODE = 'W9';

export type TrainingKey = 'app_usage' | 'cleaning_tips';

export interface TrainingVideo {
  key: TrainingKey;
  title_es: string;
  title_en: string;
  videoUrl_es: string;
  videoUrl_en: string;
  required: boolean;
  order: number;
  /** Duración en segundos (opcional; mejora el anti-salto). */
  durationSec?: number | null;
}

export type OnboardingUserStatus = 'training_pending' | 'active' | null;
