/**
 * Modo simulado del auto-registro (VITE_ONBOARDING_MOCK=true): datos falsos
 * realistas en memoria para revisar las pantallas antes de que exista el API.
 * Nada de esto llega a producción si la variable no está en `true`.
 */
import type {
  AdminApplicationDetail,
  ApplicationFile,
  ApplicationStatus,
  ApproveResult,
  AuditEntry,
  ChangeRequest,
  FileKind,
  LegalDocument,
  LegalSignature,
  NewLegalDocument,
  PageDto,
  RevealField,
  StepKey,
  TrainingVideo,
} from './onboarding.types';


const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

interface Seed {
  id: string;
  first: string;
  last: string;
  email: string;
  phone: string;
  lang: 'en' | 'es';
  status: ApplicationStatus;
  submittedH?: number;
  createdH: number;
  /** cuantos de los 8 pasos revisables están completos */
  done: number;
  dob: string;
  idExpiry: string;
  bankHolder: string;
  w9Name: string;
  needsPermit?: boolean;
  rejectionReason?: string;
  changeRequests?: ChangeRequest[];
}

const SEEDS: Seed[] = [
  { id: 'app-1001', first: 'María José', last: 'Rodríguez Peña', email: 'mariajose.rp@gmail.com', phone: '+13055550142', lang: 'es', status: 'submitted', submittedH: 31, createdH: 40, done: 8, dob: '1991-04-17', idExpiry: daysFromNow(400), bankHolder: 'MARIA J RODRIGUEZ PENA', w9Name: 'María José Rodríguez Peña', needsPermit: true },
  { id: 'app-1002', first: 'Carlos', last: 'Mendoza', email: 'cmendoza.clean@yahoo.com', phone: '+17865550199', lang: 'es', status: 'submitted', submittedH: 5, createdH: 7, done: 8, dob: '2009-02-11', idExpiry: daysFromNow(-12), bankHolder: 'Luis Mendoza', w9Name: 'Carlos Mendoza' },
  { id: 'app-1003', first: 'Ashley', last: 'Thompson', email: 'ashley.t@outlook.com', phone: '+19545550110', lang: 'en', status: 'in_review', submittedH: 26, createdH: 50, done: 8, dob: '1987-09-02', idExpiry: daysFromNow(900), bankHolder: 'Ashley M Thompson', w9Name: 'Ashley Thompson' },
  { id: 'app-1004', first: 'Yesenia', last: 'Castillo', email: 'yesecastillo@gmail.com', phone: '+13055550177', lang: 'es', status: 'submitted', submittedH: 2, createdH: 3, done: 8, dob: '1995-12-25', idExpiry: daysFromNow(200), bankHolder: 'Yesenia Castillo', w9Name: 'Yesenia Castillo' },
  { id: 'app-1005', first: 'Daniel', last: 'Pérez', email: 'dperez@gmail.com', phone: '+14075550123', lang: 'es', status: 'needs_changes', submittedH: 60, createdH: 80, done: 7, dob: '1983-06-30', idExpiry: daysFromNow(30), bankHolder: 'Daniel Perez', w9Name: 'Daniel Pérez', changeRequests: [{ step: 'identity', note: 'La foto del reverso está borrosa, tómala de nuevo con buena luz.' }] },
  { id: 'app-1006', first: 'Jennifer', last: 'Lopez Garcia', email: 'jen.lopezg@icloud.com', phone: '+13215550145', lang: 'en', status: 'approved', submittedH: 120, createdH: 130, done: 8, dob: '1990-01-15', idExpiry: daysFromNow(700), bankHolder: 'Jennifer Lopez Garcia', w9Name: 'Jennifer Lopez Garcia' },
  { id: 'app-1007', first: 'Roberto', last: 'Gómez', email: 'robgomez77@gmail.com', phone: '+13055550188', lang: 'es', status: 'rejected', submittedH: 200, createdH: 220, done: 8, dob: '1977-03-08', idExpiry: daysFromNow(100), bankHolder: 'Roberto Gomez', w9Name: 'Roberto Gómez', rejectionReason: 'Documento de identidad no válido.' },
  { id: 'app-1008', first: 'Stephanie', last: 'Nguyen', email: 'steph.nguyen@gmail.com', phone: '+16465550101', lang: 'en', status: 'draft', createdH: 20, done: 3, dob: '1998-07-21', idExpiry: daysFromNow(500), bankHolder: '', w9Name: '' },
  { id: 'app-1009', first: 'Luz Marina', last: 'Ortiz', email: 'luzmortiz@hotmail.com', phone: '+17865550134', lang: 'es', status: 'draft', createdH: 75, done: 5, dob: '1972-11-03', idExpiry: daysFromNow(250), bankHolder: '', w9Name: '' },
  { id: 'app-1010', first: 'Kevin', last: 'Brown', email: 'kbrown.services@gmail.com', phone: '+15615550190', lang: 'en', status: 'withdrawn', submittedH: 300, createdH: 320, done: 8, dob: '1993-05-19', idExpiry: daysFromNow(330), bankHolder: 'Kevin Brown', w9Name: 'Kevin Brown' },
  { id: 'app-1011', first: 'Gabriela', last: 'Fernández', email: 'gabyfdz@gmail.com', phone: '+13055550166', lang: 'es', status: 'in_review', submittedH: 10, createdH: 15, done: 8, dob: '1989-08-08', idExpiry: daysFromNow(60), bankHolder: 'Gabriela Fernandez', w9Name: 'Gabriela Fernández' },
];

/** Usuarios existentes simulados para el chequeo de duplicados. */
export const MOCK_EXISTING_USERS = [
  { id: 'u-77', name: 'Carlos Mendoza (Cleaner)', email: 'cmendoza.clean@yahoo.com', phoneNumber: '+17865550100' },
  { id: 'u-81', name: 'Yesenia C.', email: 'yese.c@gmail.com', phoneNumber: '+13055550177' },
];

const REVIEW_ORDER: StepKey[] = ['account', 'consent', 'photo', 'identity', 'ssn', 'work_permit', 'banking', 'w9'];

const buildDetail = (s: Seed): AdminApplicationDetail => {
  const completed = new Set(REVIEW_ORDER.slice(0, s.done));
  const fid = (kind: string) => `${s.id}-${kind}`;
  const files: ApplicationFile[] = [];
  const addFile = (kind: FileKind, mime = 'image/jpeg', size = 412_000) => files.push({ fileId: fid(kind), kind, mime, size });
  if (completed.has('photo')) addFile('profile_photo', 'image/jpeg', 188_000);
  if (completed.has('identity')) { addFile('id_front'); addFile('id_back'); }
  if (completed.has('ssn')) addFile('ssn_card', 'image/png', 520_000);
  if (completed.has('work_permit') && s.needsPermit) addFile('work_permit', 'application/pdf', 734_000);
  if (completed.has('banking')) addFile('bank_proof', 'application/pdf', 96_000);

  const step = (key: StepKey, data: Record<string, any>) => ({ complete: completed.has(key), data: completed.has(key) || key === 'account' ? data : {} });
  const address = { street: '1450 NW 7th St', apt: s.id.endsWith('1') ? '12B' : '', city: 'Miami', state: 'FL', zip: '33125' };

  return {
    id: s.id,
    status: s.status,
    language: s.lang,
    currentStep: REVIEW_ORDER[Math.min(s.done, REVIEW_ORDER.length - 1)],
    firstName: s.first,
    lastName: s.last,
    email: s.email,
    phone: s.phone,
    createdAt: hoursAgo(s.createdH),
    updatedAt: hoursAgo(s.submittedH ?? 1),
    submittedAt: s.submittedH ? hoursAgo(s.submittedH) : null,
    decidedAt: ['approved', 'rejected'].includes(s.status) ? hoursAgo((s.submittedH ?? 0) - 20) : null,
    rejectionReason: s.rejectionReason ?? null,
    changeRequests: s.changeRequests ?? [],
    userId: s.status === 'approved' ? 'u-301' : null,
    steps: {
      language: { complete: true, data: { language: s.lang } },
      account: { complete: true, data: { firstName: s.first, lastName: s.last, email: s.email, phone: s.phone, phoneVerified: true } },
      consent: step('consent', { legalDocumentId: s.lang === 'es' ? 'legal-es-1' : 'legal-en-1', code: 'QPS-LEGAL-001', version: '1.0', method: s.id.endsWith('3') ? 'typed' : 'drawn', signedAt: hoursAgo(s.createdH - 1) }),
      photo: step('photo', { fileId: fid('profile_photo') }),
      identity: step('identity', {
        idType: s.id.endsWith('3') ? 'passport' : 'driver_license',
        idNumberLast4: s.phone.slice(-4),
        issuingState: 'FL',
        issuingCountry: 'US',
        expirationDate: s.idExpiry,
        dateOfBirth: s.dob,
        address,
      }),
      ssn: step('ssn', { taxIdType: s.id.endsWith('9') ? 'itin' : 'ssn', ssnLast4: String(4000 + Number(s.id.slice(-2)) * 37).slice(-4) }),
      work_permit: step('work_permit', s.needsPermit
        ? { required: true, type: 'EAD', numberLast4: '8841', expirationDate: daysFromNow(150) }
        : { required: false }),
      banking: step('banking', { bankName: 'Bank of America', accountHolderName: s.bankHolder, routingLast4: '0593', accountLast4: '7781', accountType: 'checking' }),
      w9: step('w9', {
        name: s.w9Name,
        businessName: '',
        taxClassification: 'individual',
        exemptPayeeCode: '',
        address: `${address.street}${address.apt ? ` Apt ${address.apt}` : ''}`,
        cityStateZip: `${address.city}, ${address.state} ${address.zip}`,
        tinType: s.id.endsWith('2') ? 'ein' : 'ssn',
        tinLast4: s.id.endsWith('2') ? '9910' : String(4000 + Number(s.id.slice(-2)) * 37).slice(-4),
        signedAt: s.submittedH ? hoursAgo(s.submittedH + 0.2) : null,
      }),
      review: { complete: Boolean(s.submittedH), data: {} },
    },
    files,
    consent: completed.has('consent')
      ? { signed: true, signatureId: `sig-${s.id}`, version: '1.0', signedAt: hoursAgo(s.createdH - 1) }
      : { signed: false },
    w9: completed.has('w9') ? { signed: true, documentId: `${s.id}-w9`, signedAt: hoursAgo((s.submittedH ?? 1) + 0.2) } : { signed: false },
  };
};

const db = {
  applications: SEEDS.map(buildDetail),
  audit: [] as AuditEntry[],
  legal: [] as LegalDocument[],
  training: [] as TrainingVideo[],
};

let auditSeq = 1;
const audit = (applicationId: string, action: string, extra: Partial<AuditEntry> = {}) => {
  db.audit.unshift({ id: `aud-${auditSeq++}`, applicationId, action, actorUserId: '1', actorName: 'Super Admin (mock)', ip: '190.25.14.8', createdAt: new Date().toISOString(), ...extra });
};

// Historia inicial del audit log.
for (const app of db.applications) {
  if (app.submittedAt) db.audit.push({ id: `aud-${auditSeq++}`, applicationId: app.id, action: 'submitted', actorName: `${app.firstName} ${app.lastName} (aspirante)`, ip: '172.58.12.40', createdAt: app.submittedAt });
  db.audit.push({ id: `aud-${auditSeq++}`, applicationId: app.id, action: 'created', actorName: `${app.firstName} ${app.lastName} (aspirante)`, ip: '172.58.12.40', createdAt: app.createdAt! });
}
db.audit.unshift({ id: `aud-${auditSeq++}`, applicationId: 'app-1003', action: 'reveal', field: 'ssn', reason: 'Verificar contra tarjeta', actorName: 'Ana (Super Admin)', ip: '190.25.14.8', createdAt: hoursAgo(3) });
db.audit.unshift({ id: `aud-${auditSeq++}`, applicationId: 'app-1003', action: 'file_view', details: { kind: 'id_front' }, actorName: 'Ana (Super Admin)', ip: '190.25.14.8', createdAt: hoursAgo(3.1) });
db.audit.unshift({ id: `aud-${auditSeq++}`, applicationId: 'app-1003', action: 'start_review', actorName: 'Ana (Super Admin)', ip: '190.25.14.8', createdAt: hoursAgo(4) });

const LEGAL_HTML_ES = `<h2>QUALITY PROPERTY SERVICES FL, LLC — QPS APP – ACUERDO DE PROTECCIÓN DE DATOS PERSONALES Y CONSENTIMIENTO</h2>
<p><strong>Código:</strong> QPS-LEGAL-001 · <strong>Versión:</strong> 1.0 · <strong>Vigencia:</strong> 2026-12-01 · Florida</p>
<h3>1. Objeto</h3><p>El presente acuerdo regula el tratamiento de los datos personales del contratista independiente…</p>
<h3>2. Datos recolectados</h3><ul><li>Identificación oficial</li><li>Número de seguro social o ITIN</li><li>Información bancaria para pagos</li></ul>
<p><em>(texto completo de las 16 cláusulas…)</em></p>
<h3>Declaración final de aceptación</h3><ol><li>He leído y comprendido este documento.</li><li>Autorizo el tratamiento de mis datos.</li><li>Acepto firmar electrónicamente.</li></ol>`;
const LEGAL_HTML_EN = LEGAL_HTML_ES
  .replace('ACUERDO DE PROTECCIÓN DE DATOS PERSONALES Y CONSENTIMIENTO', 'PERSONAL DATA PROTECTION & CONSENT AGREEMENT')
  .replace('Código', 'Code').replace('Versión', 'Version').replace('Vigencia', 'Effective')
  .replace('1. Objeto', '1. Purpose').replace('2. Datos recolectados', '2. Data collected')
  .replace('Declaración final de aceptación', 'Final acceptance statement');

db.legal = [
  { id: 'legal-es-0', code: 'QPS-LEGAL-001', version: '0.9', language: 'es', title: 'Acuerdo de protección de datos (borrador)', html: LEGAL_HTML_ES, effectiveDate: '2026-11-01', isActive: false, requiresReacceptance: false, createdAt: hoursAgo(900), activatedAt: null, sha256: 'a1f3…' },
  { id: 'legal-es-1', code: 'QPS-LEGAL-001', version: '1.0', language: 'es', title: 'Acuerdo de protección de datos personales y consentimiento', html: LEGAL_HTML_ES, effectiveDate: '2026-12-01', isActive: true, requiresReacceptance: true, createdAt: hoursAgo(130), activatedAt: hoursAgo(128), sha256: '9c2e0d5b7f1a4e3c8b6d2f0a1e9c7b5d3f1a0e8c6b4d2f0a9e7c5b3d1f0a8e6c' },
  { id: 'legal-en-1', code: 'QPS-LEGAL-001', version: '1.0', language: 'en', title: 'Personal data protection & consent agreement', html: LEGAL_HTML_EN, effectiveDate: '2026-12-01', isActive: true, requiresReacceptance: true, createdAt: hoursAgo(130), activatedAt: hoursAgo(128), sha256: '4b8d1f3e5a7c9e0b2d4f6a8c0e1b3d5f7a9c1e3b5d7f9a0c2e4b6d8f0a1c3e5b' },
];

db.training = [
  { key: 'app_usage', title_es: 'Cómo usar la app QPS', title_en: 'How to use the QPS app', videoUrl_es: 'https://cdn.servicesqps.com/training/app-usage-es.mp4', videoUrl_en: 'https://cdn.servicesqps.com/training/app-usage-en.mp4', required: true, order: 1 },
  { key: 'cleaning_tips', title_es: 'Tips y recomendaciones de limpieza', title_en: 'Cleaning tips & recommendations', videoUrl_es: 'https://cdn.servicesqps.com/training/cleaning-tips-es.mp4', videoUrl_en: '', required: true, order: 2 },
];

const signatures = (): LegalSignature[] => {
  const list: LegalSignature[] = db.applications
    .filter((a) => a.consent.signed)
    .map((a) => ({
      id: a.consent.signatureId!,
      legalDocumentId: a.language === 'es' ? 'legal-es-1' : 'legal-en-1',
      code: 'QPS-LEGAL-001',
      version: '1.0',
      language: a.language,
      applicationId: a.id,
      userId: a.userId ?? null,
      fullName: `${a.firstName} ${a.lastName}`,
      method: (a.steps.consent?.data?.method ?? 'drawn') as 'drawn' | 'typed',
      signedAt: a.consent.signedAt!,
      ip: '172.58.12.40',
      user: a.userId ? { id: a.userId, name: `${a.firstName} ${a.lastName}` } : null,
    }));
  // Usuarios antiguos que re-aceptaron desde la app.
  list.push(
    { id: 'sig-u-12', legalDocumentId: 'legal-es-1', code: 'QPS-LEGAL-001', version: '1.0', language: 'es', userId: '12', applicationId: null, fullName: 'Marta Salazar', method: 'typed', signedAt: hoursAgo(20), ip: '10.0.0.4', user: { id: '12', name: 'Marta Salazar' } },
    { id: 'sig-u-12b', legalDocumentId: 'legal-es-0', code: 'QPS-LEGAL-001', version: '0.9', language: 'es', userId: '12', applicationId: null, fullName: 'Marta Salazar', method: 'typed', signedAt: hoursAgo(700), ip: '10.0.0.4', user: { id: '12', name: 'Marta Salazar' } },
    { id: 'sig-u-31', legalDocumentId: 'legal-en-1', code: 'QPS-LEGAL-001', version: '1.0', language: 'en', userId: '31', applicationId: null, fullName: 'John Carter', method: 'typed', signedAt: hoursAgo(44), ip: '10.0.0.9', user: { id: '31', name: 'John Carter' } },
  );
  return list.sort((a, b) => b.signedAt.localeCompare(a.signedAt));
};

const findApp = (id: string) => {
  const app = db.applications.find((a) => a.id === id);
  if (!app) throw Object.assign(new Error('Solicitud no encontrada'), { response: { status: 404, data: { message: 'Solicitud no encontrada' } } });
  return app;
};

const conflict = (message: string) => Object.assign(new Error(message), { response: { status: 409, data: { message } } });

/* ---------------- archivos simulados ---------------- */

const FILE_COLORS: Record<string, [string, string]> = {
  profile_photo: ['#f5d0c5', '#8a5a44'],
  id_front: ['#dbeafe', '#1e3a8a'],
  id_back: ['#e0e7ff', '#312e81'],
  ssn_card: ['#ecfeff', '#155e75'],
  work_permit: ['#fef3c7', '#92400e'],
  bank_proof: ['#dcfce7', '#166534'],
};

const drawMockImage = (kind: string, label: string): Promise<Blob> => {
  const canvas = document.createElement('canvas');
  const portrait = kind === 'profile_photo';
  canvas.width = portrait ? 480 : 856;
  canvas.height = portrait ? 600 : 540;
  const ctx = canvas.getContext('2d')!;
  const [bg, fg] = FILE_COLORS[kind] ?? ['#eee', '#333'];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  ctx.fillStyle = fg;
  if (portrait) {
    ctx.beginPath(); ctx.arc(240, 230, 110, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(240, 560, 190, 190, 0, Math.PI, 0); ctx.fill();
  } else {
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(kind === 'ssn_card' ? 'SOCIAL SECURITY' : 'STATE OF FLORIDA', 48, 80);
    ctx.font = '28px sans-serif';
    ctx.fillText(label, 48, 140);
    ctx.fillText(kind === 'id_back' ? '|||| ||| |||| || ||||| ||' : 'DL  R163-•••-••-•••', 48, 190);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(canvas.width - 260, 220, 200, 250);
    ctx.globalAlpha = 1;
  }
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('MUESTRA · MOCK', 40, canvas.height - 40);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.85));
};

/** PDF mínimo válido (una página con texto) para probar la descarga. */
const mockPdf = (title: string): Blob => {
  const text = title.replace(/[()\\]/g, '');
  const stream = `BT /F1 18 Tf 60 740 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([body], { type: 'application/pdf' });
};

/* ---------------- API simulada ---------------- */

export const OnboardingMock = {
  async listApplications(params: { status?: string | null; search?: string; page: number; take: number }): Promise<PageDto<AdminApplicationDetail>> {
    await delay();
    const q = (params.search ?? '').trim().toLowerCase();
    let rows = db.applications.filter((a) => (params.status ? a.status === params.status : a.status !== 'purged'));
    if (q) rows = rows.filter((a) => `${a.firstName} ${a.lastName} ${a.email} ${a.phone}`.toLowerCase().includes(q));
    rows = [...rows].sort((a, b) => (b.submittedAt ?? b.createdAt ?? '').localeCompare(a.submittedAt ?? a.createdAt ?? ''));
    const start = (params.page - 1) * params.take;
    const pageCount = Math.max(1, Math.ceil(rows.length / params.take));
    return {
      data: clone(rows.slice(start, start + params.take)),
      meta: { page: params.page, take: params.take, totalCount: rows.length, pageCount, hasPreviousPage: params.page > 1, hasNextPage: params.page < pageCount },
    };
  },

  async getApplication(id: string): Promise<AdminApplicationDetail> {
    await delay();
    return clone(findApp(id));
  },

  async reveal(id: string, field: RevealField, reason: string): Promise<{ field: RevealField; value: string }> {
    await delay(400);
    const app = findApp(id);
    const values: Record<RevealField, string> = {
      ssn: `${app.steps.ssn?.data?.taxIdType === 'itin' ? '9' : '5'}12-48-${app.steps.ssn?.data?.ssnLast4 ?? '0000'}`,
      accountNumber: `00012345${app.steps.banking?.data?.accountLast4 ?? '0000'}`,
      routingNumber: `06300${app.steps.banking?.data?.routingLast4 ?? '0000'}`,
      idNumber: `R163-542-91-${app.steps.identity?.data?.idNumberLast4 ?? '0000'}`,
    };
    audit(id, 'reveal', { field, reason });
    return { field, value: values[field] };
  },

  async getFile(fileId: string): Promise<Blob> {
    await delay(300);
    const app = db.applications.find((a) => fileId.startsWith(a.id));
    const kind = fileId.slice((app?.id.length ?? 0) + 1);
    if (app) audit(app.id, 'file_view', { details: { kind } });
    if (kind === 'w9') return mockPdf(`Form W-9 - ${app?.steps.w9?.data?.name ?? ''} (MOCK)`);
    const file = app?.files.find((f) => f.fileId === fileId);
    if (file?.mime === 'application/pdf') return mockPdf(`${kind} - ${app?.firstName} ${app?.lastName} (MOCK)`);
    return drawMockImage(kind, `${app?.firstName ?? ''} ${app?.lastName ?? ''}`);
  },

  async startReview(id: string) {
    await delay();
    const app = findApp(id);
    if (app.status !== 'submitted') throw conflict('Solo se puede iniciar la revisión de una solicitud enviada.');
    app.status = 'in_review';
    audit(id, 'start_review');
    return clone(app);
  },

  async approve(id: string, body: { username?: string; notes?: string }): Promise<ApproveResult> {
    await delay(600);
    const app = findApp(id);
    if (!['submitted', 'in_review'].includes(app.status)) throw conflict('La solicitud no está en un estado aprobable.');
    app.status = 'approved';
    app.decidedAt = new Date().toISOString();
    app.userId = `u-${Math.floor(Math.random() * 900 + 100)}`;
    audit(id, 'approve', { details: { username: body.username, notes: body.notes } });
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const temporaryPassword = Array.from({ length: 10 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    return { temporaryPassword, username: body.username || app.email, userId: app.userId, smsSent: true, application: clone(app) };
  },

  async reject(id: string, reason: string) {
    await delay();
    const app = findApp(id);
    app.status = 'rejected';
    app.rejectionReason = reason;
    app.decidedAt = new Date().toISOString();
    audit(id, 'reject', { reason });
    return clone(app);
  },

  async requestChanges(id: string, changeRequests: ChangeRequest[]) {
    await delay();
    const app = findApp(id);
    app.status = 'needs_changes';
    app.changeRequests = changeRequests;
    audit(id, 'request_changes', { details: { steps: changeRequests.map((c) => c.step) } });
    return clone(app);
  },

  async audit(applicationId?: string): Promise<AuditEntry[]> {
    await delay();
    return clone(db.audit.filter((a) => !applicationId || a.applicationId === applicationId));
  },

  async getTraining(): Promise<TrainingVideo[]> {
    await delay();
    return clone(db.training);
  },

  async putTraining(videos: TrainingVideo[]): Promise<TrainingVideo[]> {
    await delay();
    db.training = clone(videos);
    return clone(db.training);
  },

  async listLegal(): Promise<LegalDocument[]> {
    await delay();
    return clone(db.legal);
  },

  async createLegal(doc: NewLegalDocument): Promise<LegalDocument> {
    await delay();
    if (db.legal.some((d) => d.code === doc.code && d.language === doc.language && d.version === doc.version)) {
      throw conflict('Ya existe esa versión para ese código e idioma.');
    }
    const created: LegalDocument = { ...doc, id: `legal-${Date.now()}`, isActive: false, createdAt: new Date().toISOString(), activatedAt: null, sha256: 'pendiente' };
    db.legal.push(created);
    return clone(created);
  },

  async activateLegal(id: string): Promise<LegalDocument> {
    await delay();
    const doc = db.legal.find((d) => d.id === id);
    if (!doc) throw conflict('Documento no encontrado');
    db.legal.forEach((d) => { if (d.code === doc.code && d.language === doc.language) d.isActive = false; });
    doc.isActive = true;
    doc.activatedAt = new Date().toISOString();
    return clone(doc);
  },

  async signatures(params: { userId?: string; applicationId?: string }): Promise<LegalSignature[]> {
    await delay();
    return signatures().filter((s) => (!params.userId || s.userId === params.userId) && (!params.applicationId || s.applicationId === params.applicationId));
  },

  async signaturePdf(id: string): Promise<Blob> {
    await delay(300);
    const sig = signatures().find((s) => s.id === id);
    return mockPdf(`QPS-LEGAL-001 v${sig?.version ?? ''} firmado por ${sig?.fullName ?? ''} (MOCK)`);
  },

  async findUsersBy(value: string) {
    await delay(150);
    const v = value.toLowerCase();
    return MOCK_EXISTING_USERS.filter((u) => u.email.toLowerCase() === v || u.phoneNumber === value);
  },
};
