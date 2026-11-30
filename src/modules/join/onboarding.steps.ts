import type { StepKey } from './onboarding.types';
import { digits, isValidAba, isValidAccount, isValidEin, isValidItin, isValidSsn } from './utils/validators';

/**
 * Traducción entre el borrador de la UI y el `data` de la API
 * (PATCH /onboarding/me/steps/:key, ALLOWED_FIELDS en
 * api/src/api/onboarding/validators/step-validation.ts). Un campo que la API no
 * conoce responde `unknown_field`, así que aquí se filtra todo lo demás.
 *
 *  account     firstName, lastName, email, phone (E.164; el servidor lo fija)
 *  language    language
 *  consent     (se firma con POST /me/consent; no se parchea)
 *  photo       — (el archivo se enlaza por `kind` al subirlo)
 *  identity    idType, idNumber*, issuingState, issuingCountry, idExpiration,
 *              dateOfBirth*, address{street, apt, city, state, zip}
 *  ssn         taxIdType ('ssn'|'itin'|'ein'), taxId*, taxIdConfirm*
 *  work_permit needsWorkPermit, permitType ('ead'|'other'), permitTypeOther,
 *              permitNumber*, permitExpiration
 *  banking     bankName, accountHolderName, routingNumber*, accountNumber*,
 *              accountNumberConfirm*, accountType ('checking'|'savings')
 *  w9          name, businessName, taxClassification, llcClassification,
 *              otherClassification, foreignPartners, exemptPayeeCode, fatcaCode,
 *              address{…}, tinType, tin*
 *
 * En la UI la dirección va plana (street, apt, city, state, zip) y en la API
 * anidada en `address`. (*) Sensibles: solo viajan por HTTPS al servidor y
 * nunca se guardan en el dispositivo; la API devuelve idNumberLast4,
 * dateOfBirthSet, ssnLast4, taxIdConfirmed, routingLast4, accountLast4,
 * accountNumberConfirmed, permitNumberLast4 y tinLast4.
 */

export const WIZARD_STEPS: StepKey[] = ['consent', 'photo', 'identity', 'ssn', 'work_permit', 'banking', 'w9', 'review'];
export const ALL_STEPS: StepKey[] = ['language', 'account', ...WIZARD_STEPS];

/** Nunca se persisten en el dispositivo. */
export const SENSITIVE_KEYS = new Set([
  'taxId',
  'taxIdConfirm',
  'accountNumber',
  'accountNumberConfirm',
  'routingNumber',
  'idNumber',
  'permitNumber',
  'tin',
  'dateOfBirth',
]);

const API_FIELDS: Partial<Record<StepKey, string[]>> = {
  language: ['language'],
  account: ['firstName', 'lastName', 'email', 'phone'],
  identity: ['idType', 'idNumber', 'issuingState', 'issuingCountry', 'idExpiration', 'dateOfBirth', 'address'],
  ssn: ['taxIdType', 'taxId', 'taxIdConfirm'],
  work_permit: ['needsWorkPermit', 'permitType', 'permitTypeOther', 'permitNumber', 'permitExpiration'],
  banking: ['bankName', 'accountHolderName', 'routingNumber', 'accountNumber', 'accountNumberConfirm', 'accountType'],
  w9: ['name', 'businessName', 'taxClassification', 'llcClassification', 'otherClassification', 'foreignPartners', 'exemptPayeeCode', 'fatcaCode', 'address', 'tinType', 'tin'],
};

const ADDRESS_FIELDS = ['street', 'apt', 'city', 'state', 'zip'] as const;
const STEPS_WITH_ADDRESS: StepKey[] = ['identity', 'w9'];

const isValidTax = (type: string, v: string) =>
  type === 'itin' ? isValidItin(v) : type === 'ein' ? isValidEin(v) : isValidSsn(v);

const isIsoDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * `data` del PATCH a partir del borrador. Los sensibles solo se mandan cuando
 * ya son válidos (y coinciden con su confirmación): no viaja un SSN a medio
 * escribir ni se pisa el valor guardado con uno incompleto.
 */
export const buildPayload = (step: StepKey, draft: Record<string, any>): Record<string, any> => {
  const allowed = API_FIELDS[step];
  if (!allowed) return {};
  const out: Record<string, any> = {};
  for (const k of allowed) {
    if (k === 'address') continue;
    if (draft[k] !== undefined) out[k] = draft[k];
  }
  if (STEPS_WITH_ADDRESS.includes(step) && ADDRESS_FIELDS.some((f) => draft[f] !== undefined)) {
    const address: Record<string, any> = {};
    for (const f of ADDRESS_FIELDS) if (draft[f] !== undefined) address[f] = typeof draft[f] === 'string' ? draft[f].trim() : draft[f];
    out.address = address;
  }
  // Fechas a medio escribir (los <input type=date> dan '' mientras no son válidas).
  for (const k of ['idExpiration', 'permitExpiration']) if (k in out && out[k] && !isIsoDate(out[k])) delete out[k];

  if (step === 'identity') {
    const id = String(draft.idNumber ?? '').replace(/[\s-]/g, '').toUpperCase();
    if (id.length >= 4) out.idNumber = id;
    else delete out.idNumber;
    if (!isIsoDate(draft.dateOfBirth)) delete out.dateOfBirth;
  }
  if (step === 'work_permit') {
    const n = String(draft.permitNumber ?? '').replace(/[\s-]/g, '').toUpperCase();
    if (n.length >= 4) out.permitNumber = n;
    else delete out.permitNumber;
  }
  if (step === 'ssn') {
    const ok = isValidTax(draft.taxIdType ?? 'ssn', draft.taxId ?? '') && digits(draft.taxId) === digits(draft.taxIdConfirm);
    if (ok) {
      out.taxId = digits(draft.taxId);
      out.taxIdConfirm = digits(draft.taxIdConfirm);
    } else {
      delete out.taxId;
      delete out.taxIdConfirm;
    }
  }
  if (step === 'banking') {
    if (isValidAba(draft.routingNumber ?? '')) out.routingNumber = digits(draft.routingNumber);
    else delete out.routingNumber;
    const accOk = isValidAccount(draft.accountNumber ?? '') && digits(draft.accountNumber) === digits(draft.accountNumberConfirm);
    if (accOk) {
      out.accountNumber = digits(draft.accountNumber);
      out.accountNumberConfirm = digits(draft.accountNumberConfirm);
    } else {
      delete out.accountNumber;
      delete out.accountNumberConfirm;
    }
  }
  if (step === 'w9') {
    // Con el TIN del paso 5 la API lo toma de ahí (effectiveW9Tin).
    if (draft.useStepTin !== false) {
      // null borra un TIN propio guardado antes y vuelve al del paso 5.
      out.tin = null;
      out.tinType = null;
    } else {
      const v = draft.tin ?? '';
      const ok = draft.tinType === 'ein' ? isValidEin(v) : isValidSsn(v) || isValidItin(v);
      if (ok) out.tin = digits(v);
      else delete out.tin;
    }
    if (!['partnership', 'trust_estate', 'llc'].includes(draft.taxClassification)) delete out.foreignPartners;
    else out.foreignPartners = !!draft.foreignPartners;
  }
  return out;
};

/** Borrador de la UI a partir del `data` que devuelve la API. */
export const fromApiData = (step: StepKey, data: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = JSON.parse(JSON.stringify(data ?? {}));
  if (STEPS_WITH_ADDRESS.includes(step)) {
    const addr = out.address && typeof out.address === 'object' ? out.address : {};
    delete out.address;
    for (const f of ADDRESS_FIELDS) if (addr[f] !== undefined && addr[f] !== null) out[f] = addr[f];
  }
  if (step === 'w9') {
    // tinPrefilled: la API está usando el TIN del paso 5.
    out.useStepTin = !out.tinLast4 || !!out.tinPrefilled;
    if (out.useStepTin) delete out.tinType;
  }
  for (const k of Object.keys(out)) if (out[k] === null) delete out[k];
  return out;
};

/**
 * Clave del error de la API → campo de la UI (`address.street` → `street`).
 * Los errores de archivo ya vienen con el `kind` (`id_front`, `profile_photo`…).
 */
export const mapServerErrors = (errors: Record<string, string> | undefined | null): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(errors ?? {})) out[k.startsWith('address.') ? k.slice(8) : k] = v;
  return out;
};

/** Copia sin sensibles (para la cola offline persistida). */
export const stripSensitive = (data: Record<string, any>) =>
  Object.fromEntries(Object.entries(data).filter(([k]) => !SENSITIVE_KEYS.has(k)));
