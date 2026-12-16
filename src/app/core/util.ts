export const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => isoOf(new Date());
export const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
export const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
export const isoFromDmy = (s: string) => {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
export const nowStamp = () => {
  const d = new Date();
  return `${dmy(isoOf(d))} ${d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })} AEDT`;
};
export const RE = {
  rego: /^[A-Z0-9]{2,7}$/i,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  mobile: /^04\d{8}$/,
  phone: /^(0[2-478]\d{8}|13\d{4}|1[38]00\d{6})$/,
  claim: /^(?=.*[A-Za-z0-9])[A-Za-z0-9\-/]{3,30}$/,
  postcode: /^\d{4}$/,
  name: /^[A-Za-z' -]{2,100}$/,
};
export const cleanPhone = (s: string) => (s || '').replace(/[\s()]/g, '').replace(/^\+61/, '0');
export const lc = (s: string) => (s || '').toLowerCase();
export const STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
export const SUBURBS: Record<string, [string, string][]> = {
  NSW: [
    ['Parramatta', '2150'],
    ['Chatswood', '2067'],
    ['Bondi', '2026'],
    ['Newcastle', '2300'],
  ],
  VIC: [
    ['Richmond', '3121'],
    ['Geelong', '3220'],
    ['St Kilda', '3182'],
  ],
  QLD: [
    ['South Brisbane', '4101'],
    ['Southport', '4215'],
  ],
  WA: [
    ['Fremantle', '6160'],
    ['Perth', '6000'],
  ],
  SA: [
    ['Adelaide', '5000'],
    ['Glenelg', '5045'],
  ],
  TAS: [['Hobart', '7000']],
  ACT: [['Braddon', '2612']],
  NT: [['Darwin', '0800']],
};
export const INTS = ['Crossroads', 'T-intersection', 'Roundabout'];
/** Phone: at least 6 digits; digits, spaces, + ( ) - and letters (for extensions such as "ext 204"). */
export const validPhone = (s: string) =>
  !s || (/^[0-9A-Za-z +()\-]+$/.test(s) && (s.match(/\d/g) || []).length >= 6 && s.length <= 30);
/** Removes anything a phone number can't contain. */
export const stripPhone = (s: string) => (s || '').replace(/[^0-9A-Za-z +()\-]/g, '');
export const nowDateTime = () => {
  const d = new Date();
  return `${dmy(isoOf(d))} ${d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })} AEDT`;
};

const GSM7 =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà{}[]~|^€\\";
/** SMS size: 160 / 153 per part with standard characters (limit 459), 70 / 67 with any other (limit 201). */
export function smsInfo(text: string) {
  const special = [...text].some((ch) => !GSM7.includes(ch));
  const one = special ? 70 : 160,
    part = special ? 67 : 153,
    limit = special ? 201 : 459,
    chars = [...text].length;
  return { chars, special, limit, parts: chars === 0 ? 0 : chars <= one ? 1 : Math.ceil(chars / part) };
}
/** Curly quotes and apostrophes become plain ones so they don't count as special characters. */
export const plainQuotes = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
