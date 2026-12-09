import { Role, User, UserStatus } from './models';

export const INVITE_MS = 72 * 3600e3;
export const LOCK_MS = 15 * 60e3;
export const MAX_FAILS = 5;

export const fullName = (u: { first: string; last: string }) =>
  `${(u.first || '').trim()} ${(u.last || '').trim()}`.trim();
/** Greeting name: first name, or last name if there's no first name. */
export const greetName = (u: { first: string; last: string }) => (u.first || '').trim() || u.last;
export const ROLES: Role[] = ['Party Admin', 'Adjuster'];
export const STATUSES: UserStatus[] = [
  'Invited',
  'Invite expired',
  'Invitation cancelled',
  'Active',
  'Deactivated',
];

/** A user's status, with the 72-hour invitation expiry applied. */
export function effStatus(u: User, now = Date.now()): UserStatus {
  if (u.status === 'Invited' && u.invitedAt && now - u.invitedAt > INVITE_MS)
    return 'Invite expired';
  return u.status;
}

export const homeFor = (u: { role: Role } | undefined | null) =>
  u?.role === 'GSA' ? '/organisations' : '/dashboard';

/** Which roles may open a given staff URL. Used for the guards and for "return to the page I was on". */
export function rolesForUrl(url: string): Role[] {
  const p = url.split('?')[0].split('#')[0];
  if (p.startsWith('/organisations')) return ['GSA'];
  if (p.startsWith('/dashboard') || p.startsWith('/claims')) return ['Party Admin', 'Adjuster'];
  if (p.startsWith('/setup/lov')) return ['GSA'];
  if (p.startsWith('/setup') || p.startsWith('/users')) return ['GSA', 'Party Admin'];
  if (p.startsWith('/notifications') || p.startsWith('/forbidden'))
    return ['GSA', 'Party Admin', 'Adjuster'];
  return [];
}

const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function tempPassword(): string {
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  let p =
    pick('ABCDEFGHJKLMNPQRSTUVWXYZ') +
    pick('abcdefghijkmnpqrstuvwxyz') +
    pick('23456789') +
    pick('#$%&*!');
  for (let i = 0; i < 6; i++) p += pick(PW_CHARS);
  return p;
}

export interface PwRule {
  key: string;
  label: string;
  error: string;
  /** Checked while typing (true) or only on save (false). */
  live: boolean;
}
export const PW_RULES: PwRule[] = [
  { key: 'len', label: 'At least 8 characters', error: 'Use at least 8 characters.', live: true },
  {
    key: 'up',
    label: 'At least one uppercase letter (A–Z)',
    error: 'Add at least one uppercase letter (A–Z).',
    live: true,
  },
  {
    key: 'low',
    label: 'At least one lowercase letter (a–z)',
    error: 'Add at least one lowercase letter (a–z).',
    live: true,
  },
  {
    key: 'num',
    label: 'At least one number (0–9)',
    error: 'Add at least one number (0–9).',
    live: true,
  },
  {
    key: 'sp',
    label: 'At least one special character, for example ! @ # $ or a space',
    error: 'Add at least one special character, for example ! @ # $ or a space.',
    live: true,
  },
];
export function liveRuleOk(key: string, pw: string): boolean {
  switch (key) {
    case 'len':
      return pw.length >= 8;
    case 'up':
      return /[A-Z]/.test(pw);
    case 'low':
      return /[a-z]/.test(pw);
    case 'num':
      return /[0-9]/.test(pw);
    default:
      return /[^A-Za-z0-9]/.test(pw);
  }
}
/** Every unmet rule's error message, including the two save-time rules. */
export function pwErrors(pw: string, current: string, temp: boolean, history: string[]): string[] {
  const out = PW_RULES.filter((r) => !liveRuleOk(r.key, pw)).map((r) => r.error);
  if (temp && pw === current)
    out.push('Choose a password that’s different from your temporary password.');
  else if (!temp && [current, ...history.slice(-2)].some((h) => h && h === pw))
    out.push('You’ve used this password recently. Choose a different one.');
  return out;
}
