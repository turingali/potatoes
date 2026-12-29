/** What the number pad types. Keep it free of React Native: it runs under `node --test`. */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'delete';

const MAX_WHOLE = 5;
const MAX_DECIMALS = 2;

/** The number after one more key. Keys that would make it longer than any real amount do nothing. */
export function pressKey(text: string, key: PadKey, decimals: boolean): string {
  if (key === 'delete') return text.slice(0, -1);
  if (key === '.') return !decimals || text.includes('.') ? text : `${text || '0'}.`;
  const [whole, fraction] = text.split('.');
  if (fraction != null) return fraction.length >= MAX_DECIMALS ? text : text + key;
  if (whole === '0') return key;
  return whole.length >= MAX_WHOLE ? text : text + key;
}
