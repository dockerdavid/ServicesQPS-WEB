import type { StepKey } from './onboarding.types';
import { digits, isValidAba, isValidAccount, isValidEin, isValidItin, isValidSsn } from './utils/validators';

/**
 * Campos que envía la web en `data` de cada paso (PATCH /onboarding/me/steps/:key).
 * El contrato no los fija: esta es la propuesta de la web (documentada en el
 * resumen) para alinear con la API al fusionar.
 *
 *  account     firstName, lastName, email, phone (E.164; solo lectura tras verificar)
 *  language    language
 *  consent     (se firma con POST /me/consent; no se parchea)
 *  photo       fileId
 *  identity    idType, idNumber*, issuingState, issuingCountry, idExpiry, dateOfBirth,
 *              street, apt, city, state, zip, frontFileId, backFileId
 *  ssn         taxIdType ('ssn'|'itin'|'ein'), taxId*, cardFileId
 *  work_permit needsPermit (bool), permitType ('ead'|'other'), permitTypeOther,
 *              permitNumber*, permitExpiry, fileIds (string[])
 *  banking     bankName, accountHolderName, routingNumber*, accountNumber*,
 *              accountType ('checking'|'savings'), proofFileId
 *  w9          name, businessName, taxClassification, llcClassification,
 *              otherClassification, foreignPartners, exemptPayeeCode, fatcaCode,
 *              street, apt, city, state, zip, useStepTin (bool), tinType, tin*,
 *              backupWithholding (bool)
 *
 *  (*) sensibles: viajan solo por HTTPS al servidor, nunca a localStorage.
 *      La API devuelve ssnLast4 / accountLast4 / routingLast4 / idNumberLast4.
 */

export const WIZARD_STEPS: StepKey[] = ['consent', 'photo', 'identity', 'ssn', 'work_permit', 'banking', 'w9', 'review'];
export const ALL_STEPS: StepKey[] = ['language', 'account', ...WIZARD_STEPS];

/** Nunca se persisten en el dispositivo. */
export const SENSITIVE_KEYS = new Set(['taxId', 'taxIdConfirm', 'accountNumber', 'accountNumberConfirm', 'routingNumber', 'idNumber', 'permitNumber', 'tin']);

/** Campos que pone el servidor (no se reenvían). */
const SERVER_ONLY = new Set(['pdfUrl', 'method', 'signedAt']);

/** Campos solo de UI que no se envían. */
const LOCAL_ONLY = new Set(['taxIdConfirm', 'accountNumberConfirm']);

const isValidTax = (type: string, v: string) =>
  type === 'itin' ? isValidItin(v) : type === 'ein' ? isValidEin(v) : isValidSsn(v);

/**
 * Qué se envía en el autosave: los sensibles solo cuando ya son válidos y
 * coinciden con su confirmación (no mandamos SSN a medio escribir).
 */
export const buildPayload = (step: StepKey, draft: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(draft)) {
    if (LOCAL_ONLY.has(k) || SERVER_ONLY.has(k) || k.startsWith('_') || /Last4$/.test(k)) continue;
    if (v === undefined) continue;
    out[k] = v;
  }
  if (step === 'ssn') {
    const ok = isValidTax(draft.taxIdType, draft.taxId ?? '') && digits(draft.taxId) === digits(draft.taxIdConfirm);
    if (ok) out.taxId = digits(draft.taxId);
    else delete out.taxId;
  }
  if (step === 'banking') {
    if (isValidAba(draft.routingNumber ?? '')) out.routingNumber = digits(draft.routingNumber);
    else delete out.routingNumber;
    const accOk = isValidAccount(draft.accountNumber ?? '') && draft.accountNumber === draft.accountNumberConfirm;
    if (accOk) out.accountNumber = digits(draft.accountNumber);
    else delete out.accountNumber;
  }
  if (step === 'identity' || step === 'work_permit') {
    for (const k of ['idNumber', 'permitNumber']) {
      if (typeof out[k] === 'string') {
        const v = out[k].trim().toUpperCase();
        if (v.length >= 4) out[k] = v;
        else delete out[k];
      }
    }
  }
  if (step === 'w9') {
    if (draft.useStepTin !== false) delete out.tin;
    else if (!isValidTax(draft.tinType === 'ein' ? 'ein' : 'ssn', draft.tin ?? '') && !(draft.tinType !== 'ein' && isValidItin(draft.tin ?? ''))) delete out.tin;
    else out.tin = digits(draft.tin);
  }
  return out;
};

/** Copia sin sensibles (para la cola offline persistida). */
export const stripSensitive = (data: Record<string, any>) =>
  Object.fromEntries(Object.entries(data).filter(([k]) => !SENSITIVE_KEYS.has(k)));
