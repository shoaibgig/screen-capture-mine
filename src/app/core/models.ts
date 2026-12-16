export type Role = 'GSA' | 'Party Admin' | 'Adjuster';
export type Permission =
  | 'View claim' | 'Create claim' | 'Edit claim' | 'Allocate claim' | 'Allocate to self'
  | 'Reallocate claim' | 'Export claims' | 'View SceneCapture tab' | 'Send request'
  | 'Edit message before sending' | 'Review statements' | 'Manage SceneCapture setup';
/** Default permissions per built-in role. The app checks permissions, never role names. */
export const ROLE_PERMS: Record<Role, Permission[]> = {
  GSA: ['Manage SceneCapture setup'],
  'Party Admin': [
    'View claim', 'Create claim', 'Edit claim', 'Allocate claim', 'Reallocate claim',
    'Export claims', 'View SceneCapture tab', 'Send request', 'Edit message before sending',
    'Review statements', 'Manage SceneCapture setup',
  ],
  Adjuster: [
    'View claim', 'Create claim', 'Edit claim', 'Allocate to self', 'View SceneCapture tab',
    'Send request', 'Edit message before sending', 'Review statements',
  ],
};
export type UserStatus =
  'Invited' | 'Invite expired' | 'Invitation cancelled' | 'Active' | 'Deactivated';
export type PartyStatus = 'Not sent' | 'Sent' | 'Failed' | 'Submitted' | 'Approved';
export type Channel = 'SMS' | 'Email';
export type VehicleKind =
  'Car' | 'SUV / 4WD' | 'Ute' | 'Van' | 'Truck' | 'Bus' | 'Motorbike' | 'Bicycle';

export interface User {
  id: string;
  /** Insurer organisation. Empty for the GSA. */
  orgId: string;
  prefix?: string;
  first: string;
  middle?: string;
  last: string;
  suffix?: string;
  email: string;
  phone: string;
  /** Current password. While `pwSet` is false this is the temporary password from the welcome email. */
  password: string;
  pwSet: boolean;
  pwHistory: string[];
  role: Role;
  isDefault: boolean;
  allGroups: boolean;
  access: string[];
  status: UserStatus;
  /** DD/MM/YYYY or "Never". */
  lastSeen: string;
  added: string;
  /** When the latest welcome email was sent (ms). Temporary password lasts 72 hours from this. */
  invitedAt: number;
  emailFailed: boolean;
  fails: number;
  lockedUntil: number;
}
export interface Org {
  id: string;
  name: string;
  code: string;
  on: boolean;
  prefix?: string;
  first: string;
  middle?: string;
  last: string;
  suffix?: string;
  email: string;
  phone: string;
  created: string;
}
export interface AuditEntry {
  at: string;
  by: string;
  text: string;
}
/** A message "sent" by the demo. There is no mail server, so these appear in the demo mailbox. */
export interface Mail {
  id: number;
  to: string;
  subject: string;
  greeting: string;
  body: string;
  details?: string[];
  button?: { label: string; link: string };
  footer?: string;
  at: string;
  failed?: boolean;
}
export interface ResetToken {
  token: string;
  email: string;
  at: number;
  used: boolean;
}
export interface DamagePoint {
  x: number;
  y: number;
  text: string;
}
export interface VehicleAnswer {
  label: string;
  rego: string;
  kind: VehicleKind;
  dir: string;
  lane: string;
  action: string;
  pins: DamagePoint[];
}
export interface DrawItem {
  id: number;
  kind: VehicleKind;
  label: string;
  x: number;
  y: number;
  rot: number;
  path: [number, number][];
}
export interface DrawSign {
  id: number;
  kind: string;
  x: number;
  y: number;
  rot: number;
  text?: string;
}
export interface Drawing {
  layout: string;
  items: DrawItem[];
  signs: DrawSign[];
  impact: [number, number] | null;
}
export interface Statement {
  submittedAt: string;
  lossDate: string;
  state: string;
  suburb: string;
  postcode: string;
  nveh: number;
  loc: string;
  road: string;
  cross: string;
  control: string;
  weather: string;
  surface: string;
  condition: string;
  desc: string;
  vehicles: VehicleAnswer[];
  evidence: { name: string; size: string; url?: string }[];
  summary: string;
  summaryEdited: boolean;
  diagram: 'AI generated' | 'Drawn by party' | 'Uploaded sketch';
  drawing: Drawing | null;
  sketchName: string;
  signName: string;
  signPlace: string;
  signDate: string;
  /** PNG data URL of the signature drawn by the party at submission. */
  signImage?: string;
  n?: number;
  cr?: ChangeRequest | null;
  cantProvide?: string;
}
export interface CrItem {
  sec: string;
  label: string;
  note: string;
}
export interface CrOutcome {
  label: string;
  note: string;
  res: 'Addressed' | 'Not changed' | 'Party couldn’t provide';
  detail: string;
}
export interface ChangeRequest {
  date: string;
  note: string;
  respondBy: string;
  reasons: string[];
  items: CrItem[];
  done: boolean;
  outcomes?: CrOutcome[];
}
/** One message sent to a party, kept exactly as sent (request history). */
export interface SentMsg {
  at: number;
  /** DD/MM/YYYY HH:MM */
  stamp: string;
  type: 'Request' | 'Reminder' | 'Sent again';
  /** Reminder number when type is Reminder. */
  n?: number;
  channel: Channel;
  to: string;
  from: string;
  subject?: string;
  body: string;
  /** Number of SMS parts (SMS only). */
  parts?: number;
  /** Template version used. */
  ver: number;
  editedBy?: string;
  /** 'Sent', 'Delivered' or the failure reason. */
  result: string;
  failed: boolean;
}
export interface Party {
  id: string;
  role: string;
  name: string;
  rego: string;
  email: string;
  mobile: string;
  group: string;
  brand: string;
  adjName: string;
  adjEmail: string;
  adjPhone: string;
  status: PartyStatus;
  mode: string;
  lastSent: string;
  sentAt: number;
  err: string;
  token: string;
  /** Links replaced by a newer request. They show the "link replaced" page. */
  oldTokens?: string[];
  /** Date and time the link was first opened. */
  openedAt?: string;
  statement: Statement | null;
  versions: Statement[];
  ov: Channel[] | null;
  cr: ChangeRequest | null;
  reinit?: boolean;
  /** Every message sent to this party, newest first. */
  history?: SentMsg[];
}
export interface FileNode {
  name: string;
  folder: boolean;
  size?: string;
  date: string;
  by: string;
  children?: FileNode[];
  system?: boolean;
}
export interface Claim {
  id: string;
  orgId: string;
  file: string;
  claim: string;
  group: string;
  brand: string;
  rego: string;
  policy: string;
  status: string;
  adj: string;
  adjEmail: string;
  adjPhone: string;
  lossDate: string;
  state: string;
  suburb: string;
  postcode: string;
  parties: Party[];
  created: string;
  updated: string;
  /** DD/MM/YYYY (or ISO) referral date. */
  referral?: string;
  createdBy?: string;
  updatedBy?: string;
  log: string[];
  files: FileNode[];
}
export interface Diary {
  id: number;
  claimId: string;
  title: string;
  due: string;
  type: 'System' | 'Manual';
  source: string;
  party: string;
  owner: string;
  note: string;
  open: boolean;
  outcome?: string;
  by?: string;
  hist: string[];
  rule?: string;
}
export interface LovList {
  key: string;
  group: 'Claim' | 'Party form';
  name: string;
  used: string;
  locked?: boolean;
  values: { label: string; on: boolean; use: number }[];
}
export interface InsurerGroup {
  name: string;
  code: string;
  on: boolean;
  system?: boolean;
  brands: { name: string; code: string; on: boolean; logo?: string }[];
}
export type TplStatus = 'Active' | 'Inactive';
export interface TplVersion {
  n: number;
  status: TplStatus;
  subject?: string;
  text: string;
  by: string;
  at: string;
  /** True once the version has been made active, even briefly. Used versions can't be edited or deleted. */
  used?: boolean;
  /** SMS only. */
  senderId?: string;
  /** Email only: the message with formatting. */
  html?: string;
}
export interface Template {
  key: string;
  /** Next version number. Numbers are never reused, even after a delete. */
  nextN?: number;
  versions: TplVersion[];
}
export interface FollowUp {
  on: boolean;
  freq: '6h' | '12h' | 'days';
  days: number;
  max: number;
}
export interface DiaryRule {
  key: string;
  ev: string;
  kind: 'event' | 'notification';
  title: string;
  days: number;
  on: boolean;
}
export interface Setup {
  order: { Insured: Channel[]; 'Third party': Channel[] };
  enabled: Record<string, boolean>;
  behaviour: 'first' | 'all';
  allowCR: boolean;
  followup: {
    ins: FollowUp;
    tp: FollowUp;
    quiet: boolean;
    qFrom: string;
    qTo: string;
    qDays: 'Every day' | 'Weekdays only';
  };
  templates: Template[];
  diaryRules: DiaryRule[];
}
export interface Notice {
  id: number;
  text: string;
  claimId: string;
  at: string;
  read: boolean;
  kind: string;
}
