import moment from 'moment-timezone';
import { W9_CODE, type ApplicationListItem, type ApplicationStatus, type FileKind, type LegalSignature, type StepKey } from './onboarding.types';

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Borrador',
  submitted: 'Enviada',
  in_review: 'En revisión',
  needs_changes: 'Requiere cambios',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
  purged: 'Purgada',
};

export const STATUS_SEVERITY: Record<ApplicationStatus, string> = {
  draft: 'secondary',
  submitted: 'info',
  in_review: 'warn',
  needs_changes: 'contrast',
  approved: 'success',
  rejected: 'danger',
  withdrawn: 'secondary',
  purged: 'secondary',
};

/** Orden de los chips de filtro del listado (lo que más importa primero). */
export const STATUS_FILTERS: ApplicationStatus[] = [
  'submitted',
  'in_review',
  'needs_changes',
  'approved',
  'rejected',
  'draft',
  'withdrawn',
];

/** Pasos del wizard en orden (sin `language` ni `review`, que no tienen datos que revisar). */
export const STEP_ORDER: StepKey[] = ['language', 'account', 'consent', 'photo', 'identity', 'ssn', 'work_permit', 'banking', 'w9', 'review'];

/** Pasos que cuentan para el % de avance y que el revisor puede devolver. */
export const REVIEWABLE_STEPS: StepKey[] = ['account', 'consent', 'photo', 'identity', 'ssn', 'work_permit', 'banking', 'w9'];

export const STEP_LABELS: Record<StepKey, string> = {
  language: 'Idioma',
  account: 'Cuenta y teléfono',
  consent: 'Consentimiento legal',
  photo: 'Foto de perfil',
  identity: 'Identificación',
  ssn: 'Seguro social / TIN',
  work_permit: 'Permiso de trabajo',
  banking: 'Información bancaria',
  w9: 'Formulario W-9',
  review: 'Revisión y envío',
};

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  profile_photo: 'Foto de perfil',
  id_front: 'ID (frente)',
  id_back: 'ID (reverso)',
  ssn_card: 'Tarjeta SSN',
  work_permit: 'Permiso de trabajo',
  bank_proof: 'Comprobante bancario',
};

export const FILE_KIND_ORDER: FileKind[] = ['profile_photo', 'id_front', 'id_back', 'ssn_card', 'work_permit', 'bank_proof'];

/** Horas tras el envío antes de considerar la solicitud atrasada (SLA de 24 h). */
export const REVIEW_SLA_HOURS = 24;

/** Estados en los que el SLA corre (la pelota la tiene QPS). */
export const SLA_STATUSES: ApplicationStatus[] = ['submitted', 'in_review'];

type ContactSource = Partial<ApplicationListItem> & { applicant?: { firstName?: string | null; lastName?: string | null; email?: string | null; phone?: string | null }; steps?: any };

/** Nombre del aspirante: raíz (listado), `applicant` (detalle) o el paso account. */
export const applicantName = (row: ContactSource): string => {
  const account = row.steps?.account?.data ?? {};
  const first = row.applicant?.firstName ?? row.firstName ?? account.firstName ?? '';
  const last = row.applicant?.lastName ?? row.lastName ?? account.lastName ?? '';
  return `${first} ${last}`.trim() || '—';
};

export const applicantContact = (row: ContactSource) => {
  const account = row.steps?.account?.data ?? {};
  return {
    email: row.applicant?.email ?? row.email ?? account.email ?? '',
    phone: row.applicant?.phone ?? row.phone ?? account.phone ?? '',
  };
};

/** Pasos con datos que guarda el API (`stepsComplete` del listado cuenta estos). */
const STORED_STEPS = 8;

/**
 * % de avance. Detalle: pasos revisables completos (consentimiento incluido; el
 * permiso de trabajo que no aplica ya viene completo). Listado: `stepsComplete`.
 */
export const progressOf = (row: ContactSource): number => {
  const steps = row.steps;
  if (steps && Object.keys(steps).length) {
    const done = REVIEWABLE_STEPS.filter((key) => Boolean(steps[key]?.complete)).length;
    return Math.round((done / REVIEWABLE_STEPS.length) * 100);
  }
  if (['submitted', 'in_review', 'approved'].includes(String(row.status))) return 100;
  return Math.min(100, Math.round(((row.stepsComplete ?? 0) / STORED_STEPS) * 100));
};

export const hoursSince = (iso?: string | null): number | null => {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Number.isFinite(ms) ? ms / 3_600_000 : null;
};

export const formatAge = (iso?: string | null): string => {
  const h = hoursSince(iso);
  if (h === null) return '—';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.floor(h)} h`;
  return `${Math.floor(h / 24)} d`;
};

export const isOverSla = (status: ApplicationStatus, submittedAt?: string | null): boolean => {
  const h = hoursSince(submittedAt);
  return SLA_STATUSES.includes(status) && h !== null && h > REVIEW_SLA_HOURS;
};

export const formatDateTime = (iso?: string | null): string =>
  iso ? moment(iso).format('MMM D, YYYY h:mm A') : '—';

export const formatDate = (iso?: string | null): string =>
  iso ? moment.utc(iso).format('MMM D, YYYY') : '—';

export const formatBytes = (size?: number): string => {
  if (!size && size !== 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
};

export const LANG_LABELS: Record<string, string> = { es: 'Español', en: 'English' };

/** Nombre legible de una firma: "QPS-LEGAL-001 v1.0 · ES" o "Formulario W-9 (Rev. March 2024)". */
export const signatureLabel = (sig: Pick<LegalSignature, 'code' | 'version' | 'language'>): string =>
  sig.code === W9_CODE ? `Formulario W-9 (${sig.version})` : `${sig.code} v${sig.version} · ${String(sig.language ?? '').toUpperCase()}`;

/** Nombre de archivo para guardar el PDF firmado. */
export const signatureFileName = (sig: Pick<LegalSignature, 'code' | 'version' | 'language' | 'fullName' | 'signedAt'>): string => {
  const who = (sig.fullName ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const date = sig.signedAt ? String(sig.signedAt).slice(0, 10) : '';
  const base = sig.code === W9_CODE ? 'W-9' : `${sig.code}_v${sig.version}_${String(sig.language ?? '').toUpperCase()}`;
  return [base, who, date].filter(Boolean).join('_') + '.pdf';
};
