import {
  AuditEntry,
  Claim,
  Diary,
  InsurerGroup,
  LovList,
  Mail,
  Notice,
  Org,
  ResetToken,
  Setup,
  User,
} from './models';
export interface State {
  orgs: Org[];
  audit: AuditEntry[];
  mails: Mail[];
  resets: ResetToken[];
  claims: Claim[];
  diaries: Diary[];
  lov: LovList[];
  groups: { ins: InsurerGroup[]; tp: InsurerGroup[] };
  users: User[];
  /** Default setup, used by organisations that have not saved their own. */
  setup: Setup;
  /** Setup saved per organisation. */
  setups?: Record<string, Setup>;
  notices: Notice[];
  seq: number;
  notifyPrefs: Record<string, boolean>;
}
