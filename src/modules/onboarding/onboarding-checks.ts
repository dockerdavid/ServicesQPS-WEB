/**
 * Chequeos automáticos calculados en el navegador a partir del detalle (no
 * reemplazan la revisión humana: solo señalan lo que merece una segunda mirada).
 */
import type { AdminApplicationDetail } from './onboarding.types';

export type CheckLevel = 'ok' | 'warn' | 'error' | 'info';

export interface CheckResult {
  key: string;
  label: string;
  level: CheckLevel;
  detail: string;
}

/** Mayúsculas, sin tildes ni signos, tokens de 1+ letras. */
export const nameTokens = (value?: string | null): string[] =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/**
 * Similitud 0..1 entre dos nombres, tolerante a orden, tildes, iniciales
 * ("MARIA J RODRIGUEZ" ≈ "María José Rodríguez") y a que uno tenga un apellido de más.
 */
export const nameSimilarity = (a?: string | null, b?: string | null): number => {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return 0;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const used = new Set<number>();
  let score = 0;
  for (const token of short) {
    let best = 0;
    let bestIdx = -1;
    long.forEach((other, idx) => {
      if (used.has(idx)) return;
      let s = 0;
      if (other === token) s = 1;
      else if ((token.length === 1 && other.startsWith(token)) || (other.length === 1 && token.startsWith(other))) s = 0.8;
      else s = 1 - levenshtein(token, other) / Math.max(token.length, other.length);
      if (s > best) { best = s; bestIdx = idx; }
    });
    if (bestIdx >= 0 && best >= 0.6) { used.add(bestIdx); score += best; }
  }
  // Penaliza un poco los tokens sobrantes del nombre más largo.
  const coverage = score / short.length;
  const extra = (long.length - short.length) * 0.05;
  return Math.max(0, Math.min(1, coverage - extra));
};

const levenshtein = (a: string, b: string): number => {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
};

const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const daysUntil = (d: Date) => Math.round((d.getTime() - today().getTime()) / 86_400_000);

export const ageOn = (dob: Date, on = today()): number => {
  let age = on.getFullYear() - dob.getFullYear();
  const m = on.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && on.getDate() < dob.getDate())) age--;
  return age;
};

export const legalNameOf = (app: AdminApplicationDetail): string => {
  const account = app.steps.account?.data ?? {};
  return `${app.firstName ?? account.firstName ?? ''} ${app.lastName ?? account.lastName ?? ''}`.trim();
};

const similarityCheck = (key: string, label: string, other: string | undefined, legal: string): CheckResult => {
  if (!other) return { key, label, level: 'info', detail: 'Sin dato para comparar todavía.' };
  const score = nameSimilarity(other, legal);
  const pct = Math.round(score * 100);
  if (score >= 0.85) return { key, label, level: 'ok', detail: `"${other}" coincide con el nombre legal (${pct}%).` };
  if (score >= 0.6) return { key, label, level: 'warn', detail: `"${other}" se parece al nombre legal "${legal}" (${pct}%). Verifica.` };
  return { key, label, level: 'error', detail: `"${other}" NO coincide con el nombre legal "${legal}" (${pct}%).` };
};

/** Chequeos síncronos (todo lo que sale del payload del detalle). */
export const computeChecks = (app: AdminApplicationDetail): CheckResult[] => {
  const results: CheckResult[] = [];
  const identity = app.steps.identity?.data ?? {};
  const ssn = app.steps.ssn?.data ?? {};
  const banking = app.steps.banking?.data ?? {};
  const w9 = app.steps.w9?.data ?? {};
  const permit = app.steps.work_permit?.data ?? {};
  const legal = legalNameOf(app);

  // 1. Vencimiento del ID
  const exp = parseDate(identity.expirationDate);
  if (!exp) results.push({ key: 'id_expiry', label: 'Vencimiento del ID', level: 'info', detail: 'Sin fecha de vencimiento.' });
  else {
    const d = daysUntil(exp);
    if (d < 0) results.push({ key: 'id_expiry', label: 'Vencimiento del ID', level: 'error', detail: `Vencido hace ${-d} día(s) (${identity.expirationDate}).` });
    else if (d <= 30) results.push({ key: 'id_expiry', label: 'Vencimiento del ID', level: 'warn', detail: `Vence en ${d} día(s) (${identity.expirationDate}).` });
    else results.push({ key: 'id_expiry', label: 'Vencimiento del ID', level: 'ok', detail: `Vigente hasta ${identity.expirationDate}.` });
  }

  // 2. Mayor de edad
  const dob = parseDate(identity.dateOfBirth);
  if (!dob) results.push({ key: 'age', label: 'Edad ≥ 18', level: 'info', detail: 'Sin fecha de nacimiento.' });
  else {
    const age = ageOn(dob);
    results.push(age >= 18
      ? { key: 'age', label: 'Edad ≥ 18', level: 'ok', detail: `${age} años.` }
      : { key: 'age', label: 'Edad ≥ 18', level: 'error', detail: `Menor de edad: ${age} años.` });
  }

  // 3. Titular de la cuenta vs nombre legal
  results.push(similarityCheck('bank_name', 'Titular de la cuenta vs nombre legal', banking.accountHolderName, legal));

  // 4. W-9: nombre y TIN
  results.push(similarityCheck('w9_name', 'Nombre en W-9 vs nombre legal', w9.name, legal));
  if (w9.tinLast4 && (ssn.ssnLast4 || ssn.tinLast4)) {
    const stepLast4 = ssn.ssnLast4 ?? ssn.tinLast4;
    const sameType = !w9.tinType || !ssn.taxIdType || w9.tinType === ssn.taxIdType;
    if (w9.tinLast4 === stepLast4 && sameType) {
      results.push({ key: 'w9_tin', label: 'TIN del W-9 vs paso SSN', level: 'ok', detail: `Coinciden (…${stepLast4}, ${String(ssn.taxIdType ?? '').toUpperCase()}).` });
    } else {
      results.push({
        key: 'w9_tin', label: 'TIN del W-9 vs paso SSN', level: 'error',
        detail: `W-9: ${String(w9.tinType ?? '?').toUpperCase()} …${w9.tinLast4} · Paso SSN: ${String(ssn.taxIdType ?? '?').toUpperCase()} …${stepLast4}.`,
      });
    }
  } else {
    results.push({ key: 'w9_tin', label: 'TIN del W-9 vs paso SSN', level: 'info', detail: 'Falta el TIN en alguno de los dos pasos.' });
  }

  // 5. Permiso de trabajo vigente (si aplica)
  if (permit.required) {
    const pexp = parseDate(permit.expirationDate);
    if (!pexp) results.push({ key: 'permit', label: 'Permiso de trabajo', level: 'warn', detail: 'Requiere permiso pero no tiene vencimiento.' });
    else {
      const d = daysUntil(pexp);
      results.push(d < 0
        ? { key: 'permit', label: 'Permiso de trabajo', level: 'error', detail: `Vencido (${permit.expirationDate}).` }
        : { key: 'permit', label: 'Permiso de trabajo', level: d <= 60 ? 'warn' : 'ok', detail: `Vigente hasta ${permit.expirationDate}${d <= 60 ? ` (${d} días)` : ''}.` });
    }
  }

  // 6. Documentos obligatorios
  const kinds = new Set(app.files.map((f) => f.kind));
  const needed: string[] = ['profile_photo', 'id_front'];
  if (identity.idType && identity.idType !== 'passport') needed.push('id_back');
  if (permit.required) needed.push('work_permit');
  const missing = needed.filter((k) => !kinds.has(k as any));
  results.push(missing.length
    ? { key: 'files', label: 'Archivos obligatorios', level: 'error', detail: `Faltan: ${missing.join(', ')}.` }
    : { key: 'files', label: 'Archivos obligatorios', level: 'ok', detail: 'Están todos.' });

  // 7. Firmas
  results.push(app.consent.signed
    ? { key: 'consent', label: 'Consentimiento firmado', level: 'ok', detail: `Versión ${app.consent.version ?? '—'}.` }
    : { key: 'consent', label: 'Consentimiento firmado', level: 'error', detail: 'No ha firmado QPS-LEGAL-001.' });
  results.push(app.w9.signed
    ? { key: 'w9_signed', label: 'W-9 firmado', level: 'ok', detail: 'PDF generado.' }
    : { key: 'w9_signed', label: 'W-9 firmado', level: 'error', detail: 'Falta firmar el W-9.' });

  return results;
};

export const normalizePhone = (value?: string | null) => (value ?? '').replace(/[^\d]/g, '').replace(/^1(?=\d{10}$)/, '');

/** Duplicados: usa `app.duplicates` si el API lo manda; si no, busca en usuarios. */
export const computeDuplicateCheck = async (
  app: AdminApplicationDetail,
  find: (value: string) => Promise<{ id: string; name: string; email?: string; phoneNumber?: string }[]>,
): Promise<CheckResult> => {
  const label = 'Teléfono / email ya registrados';
  let dups = app.duplicates;
  if (!dups) {
    const account = app.steps.account?.data ?? {};
    const email = (app.email ?? account.email ?? '').toLowerCase();
    const phone = app.phone ?? account.phone ?? '';
    const [byEmail, byPhone] = await Promise.all([find(email), find(phone)]);
    dups = [
      ...byEmail.filter((u) => (u.email ?? '').toLowerCase() === email).map((u) => ({ field: 'email' as const, userId: u.id, name: u.name, value: u.email })),
      ...byPhone.filter((u) => normalizePhone(u.phoneNumber) === normalizePhone(phone) && normalizePhone(phone)).map((u) => ({ field: 'phone' as const, userId: u.id, name: u.name, value: u.phoneNumber })),
    ];
  }
  if (app.userId) dups = dups.filter((d) => d.userId !== app.userId);
  if (!dups.length) return { key: 'duplicates', label, level: 'ok', detail: 'Ningún usuario existente con ese teléfono o email.' };
  return {
    key: 'duplicates',
    label,
    level: 'warn',
    detail: dups.map((d) => `${d.field === 'email' ? 'Email' : 'Teléfono'} ya usado por ${d.name}`).join(' · '),
  };
};
