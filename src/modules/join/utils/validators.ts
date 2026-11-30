/** Validaciones de cliente (los mensajes se traducen con las claves de error). */

export const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** Checksum ABA: 3·(d1+d4+d7) + 7·(d2+d5+d8) + (d3+d6+d9) ≡ 0 (mod 10). */
export const isValidAba = (routing: string) => {
  const d = digits(routing);
  if (d.length !== 9) return false;
  const n = d.split('').map(Number);
  const sum = 3 * (n[0] + n[3] + n[6]) + 7 * (n[1] + n[4] + n[7]) + (n[2] + n[5] + n[8]);
  const p = Number(d.slice(0, 2)); // prefijos válidos: 00-12, 21-32, 61-72, 80
  const prefixOk = p <= 12 || (p >= 21 && p <= 32) || (p >= 61 && p <= 72) || p === 80;
  return prefixOk && sum % 10 === 0;
};

export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Teléfono US → E.164 (+1XXXXXXXXXX) o null. */
export const toE164 = (v: string): string | null => {
  let d = digits(v);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10) return null;
  if (/^[01]/.test(d) || /^\d[01]/.test(d.slice(3))) return null; // NANP: área y central no empiezan en 0/1
  return `+1${d}`;
};

export const formatUsPhone = (v: string) => {
  let d = digits(v);
  if (d.length > 10 && d.startsWith('1')) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};

export const isValidZip = (v: string) => /^\d{5}(-\d{4})?$/.test(v.trim());

/** SSN: 9 dígitos, sin área 000/666/9xx, grupo 00, serie 0000. */
export const isValidSsn = (v: string) => {
  const d = digits(v);
  if (d.length !== 9) return false;
  const a = d.slice(0, 3), g = d.slice(3, 5), s = d.slice(5);
  return a !== '000' && a !== '666' && a[0] !== '9' && g !== '00' && s !== '0000';
};
/** ITIN: empieza por 9 y el 4º-5º dígito en 50-65, 70-88, 90-92, 94-99. */
export const isValidItin = (v: string) => {
  const d = digits(v);
  if (d.length !== 9 || d[0] !== '9') return false;
  const g = Number(d.slice(3, 5));
  return (g >= 50 && g <= 65) || (g >= 70 && g <= 88) || (g >= 90 && g <= 92) || (g >= 94 && g <= 99);
};
export const isValidEin = (v: string) => digits(v).length === 9 && !/^(00|07|08|09|17|18|19|28|29|49|69|70|78|79|89|96|97)/.test(digits(v));

export const formatTaxId = (v: string, type: 'ssn' | 'itin' | 'ein') => {
  const d = digits(v).slice(0, 9);
  if (type === 'ein') return d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d;
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
};

export const isValidAccount = (v: string) => /^\d{4,17}$/.test(digits(v)) && digits(v) === String(v).replace(/[\s-]/g, '');

const today = () => {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
};
const parseDate = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
};
export const isFutureDate = (v: string) => {
  const d = parseDate(v);
  return !!d && d > today();
};
export const ageFrom = (v: string) => {
  const d = parseDate(v);
  if (!d) return null;
  const t = today();
  let age = t.getFullYear() - d.getFullYear();
  if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) age--;
  return age;
};
export const isValidDate = (v: string) => !!parseDate(v);

export const last4 = (v: string) => digits(v).slice(-4);
export const mask = (l4?: string) => (l4 ? `•••• ${l4}` : '—');
