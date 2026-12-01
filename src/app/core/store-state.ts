import { Claim, Diary, InsurerGroup, LovList, Notice, Setup, User } from './models';
export interface State {
  claims: Claim[];
  diaries: Diary[];
  lov: LovList[];
  groups: { ins: InsurerGroup[]; tp: InsurerGroup[] };
  users: User[];
  setup: Setup;
  notices: Notice[];
  seq: number;
  notifyPrefs: Record<string, boolean>;
}
