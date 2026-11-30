/**
 * Pistas de nombre de banco por routing number (solo sugerencia editable;
 * lista corta de bancos comunes en Florida). No sustituye la validación real.
 */
const HINTS: Record<string, string> = {
  '267084131': 'JPMorgan Chase Bank',
  '063100277': 'Bank of America',
  '063107513': 'Wells Fargo Bank',
  '067014822': 'TD Bank',
  '061000104': 'Truist Bank',
  '063104668': 'Regions Bank',
  '266086554': 'Citibank',
  '256074974': 'Navy Federal Credit Union',
  '031101279': 'The Bancorp Bank (Chime)',
  '041215663': 'Sutton Bank (Cash App)',
};
export const bankHintFor = (routing: string) => HINTS[routing] ?? null;
