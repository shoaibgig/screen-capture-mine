import { Claim, Diary, InsurerGroup, LovList, Notice, Party, Setup, Statement, User } from './models';
import { addDays, dmy } from './util';

const LV = (a: string[], u: number[] = []) => a.map((label, i) => ({ label, on: true, use: u[i] ?? 0 }));
export const SEED_LOV: LovList[] = [
  { key: 'policy', group: 'Claim', name: 'Policy type', used: 'Create claim, Claim details', values: LV(['Comprehensive', 'Third Party Property', 'Third Party Fire & Theft', 'CTP (Green slip)'], [812, 204, 96, 31]) },
  { key: 'cstatus', group: 'Claim', name: 'Claim status', used: 'Create claim, Claim details', values: LV(['Open', 'Under assessment', 'Closed'], [640, 211, 1203]) },
  { key: 'state', group: 'Claim', name: 'State / territory', used: 'Claims and party form', locked: true, values: LV(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'], [520, 410, 380, 160, 120, 40, 52, 18]) },
  { key: 'loc', group: 'Party form', name: 'Location type', used: 'Party form › Scene conditions', values: LV(['Crossroads', 'T-intersection', 'Roundabout', 'Multi-lane road', 'Single-lane road', 'One-way road', 'Divided road (median / dividing strip)', 'Freeway', 'Shared zone', 'School zone', 'Car park', 'Driveway / service station'], [540, 310, 120, 90, 60, 40, 22, 18, 4, 9, 33, 25]) },
  { key: 'weather', group: 'Party form', name: 'Weather', used: 'Party form › Scene conditions', values: LV(['Clear', 'Overcast', 'Rain', 'Fog', 'Smoke', 'Hail', 'Other'], [902, 233, 301, 12, 0, 4, 9]) },
  { key: 'surface', group: 'Party form', name: 'Road surface', used: 'Party form › Scene conditions', values: LV(['Dry', 'Wet', 'Icy', 'Loose gravel', 'Uneven surface', 'Oil / spill'], [1100, 330, 2, 18, 0, 6]) },
  { key: 'condition', group: 'Party form', name: 'Road condition', used: 'Party form › Scene conditions', values: LV(['Good', 'Potholes', 'Roadworks', 'Narrow road / lanes', 'Floodway / water over road', 'Winding or hilly road', 'Poor lighting'], [1200, 64, 41, 0, 0, 0, 77]) },
  { key: 'control', group: 'Party form', name: 'Traffic control device', used: 'Party form › Scene conditions', values: LV(['Traffic lights', 'Stop sign', 'Give way sign', 'Roundabout', 'Police / authorised person directing traffic', 'Hand-held stop sign', 'Pedestrian crossing', 'Children’s crossing', 'Marked foot crossing (pedestrian lights)', 'Level crossing', 'None (uncontrolled intersection)'], [640, 120, 210, 188, 3, 1, 22, 6, 9, 0, 310]) },
  { key: 'dir', group: 'Party form', name: 'Travel direction', used: 'Party form › Vehicles', values: LV(['North', 'South', 'East', 'West', 'NE', 'NW', 'SE', 'SW'], [400, 380, 350, 340, 30, 28, 25, 22]) },
  { key: 'lane', group: 'Party form', name: 'Lane occupied', used: 'Party form › Vehicles', values: LV(['Left lane', 'Middle lane', 'Right lane', 'Left-turn lane', 'Right-turn lane', 'Slip lane', 'Median turning lane', 'Single lane', 'Bus lane', 'Bus only lane', 'Transit lane (T2 / T3)', 'Bicycle lane', 'Tram lane', 'Truck lane', 'Emergency stopping lane', 'Road shoulder', 'Parking lane'], [600, 300, 280, 90, 110]) },
  { key: 'action', group: 'Party form', name: 'Action taken', used: 'Party form › Vehicles', values: LV(['Going straight', 'Turning left', 'Turning right', 'Hook turn', 'U-turn', 'Changing lanes', 'Merging', 'Overtaking', 'Entering a roundabout', 'Exiting a roundabout', 'Entering road from driveway / car park', 'Moving off from the kerb', 'Lane filtering (motorbike)', 'Reversing', 'Stopped', 'Parked'], [700, 200, 260, 4, 30, 90, 60]) },
];
export const SEED_GROUPS: { ins: InsurerGroup[]; tp: InsurerGroup[] } = {
  ins: [
    { name: 'Group A', code: 'GRPA', on: true, brands: [{ name: 'Brand 1', code: 'BR1', on: true }, { name: 'Brand 2', code: 'BR2', on: true }] },
    { name: 'Group B', code: 'GRPB', on: true, brands: [{ name: 'Brand 3', code: 'BR3', on: true }, { name: 'Brand 4', code: 'BR4', on: false }] },
  ],
  tp: [
    { name: 'Other Insurer', code: 'OTH', on: true, brands: [{ name: 'Brand X', code: 'BRX', on: true }] },
    { name: 'Carrier Mutual', code: 'CMU', on: true, brands: [{ name: 'Brand Y', code: 'BRY', on: true }, { name: 'Brand Z', code: 'BRZ', on: true }] },
    { name: 'Uninsured / Unknown', code: 'UNK', on: true, system: true, brands: [] },
  ],
};
export const SEED_USERS: User[] = [
  { id: 'u1', first: 'Jess', last: 'Nguyen', email: 'adjuster@demo.com.au', password: 'demo123', roles: ['Adjuster'], allGroups: true, access: [], status: 'Active', lastSeen: 'Today' },
  { id: 'u2', first: 'Sam', last: 'Patel', email: 'admin@demo.com.au', password: 'demo123', roles: ['Admin'], allGroups: true, access: [], status: 'Active', lastSeen: 'Today' },
  { id: 'u3', first: 'Alex', last: 'Brooks', email: 'both@demo.com.au', password: 'demo123', roles: ['Admin', 'Adjuster'], allGroups: true, access: [], status: 'Active', lastSeen: 'Yesterday' },
  { id: 'u4', first: 'Mia', last: 'Rossi', email: 'm.rossi@demo.com.au', password: 'demo123', roles: ['Adjuster'], allGroups: false, access: ['Group B|Brand 3'], status: 'Active', lastSeen: '10/11/2026' },
  { id: 'u5', first: 'Lin', last: 'Chen', email: 'l.chen@demo.com.au', password: 'demo123', roles: ['Adjuster'], allGroups: false, access: ['Group A|Brand 1'], status: 'Invited', lastSeen: '—' },
];
const INS = 'Hi {InsuredFirstName}, {BrandName} needs your account of the accident on {LossDate} for claim {ClaimNumber}. It takes about 10 minutes: {SecureLink}';
const TP = '{BrandName} is handling a claim for the accident on {LossDate}. Please tell us what happened: {SecureLink}';
const FU_I = 'Reminder from {BrandName}: we still need your account of the accident on {LossDate}: {SecureLink}';
const FU_T = 'Reminder from {BrandName}: please give your account of the accident on {LossDate}: {SecureLink}';
const CR_I = 'Hi {InsuredFirstName}, {BrandName} needs a few updates to your accident statement for claim {ClaimNumber}. Note: “{ChangeNote}” Update it by {RespondBy}: {SecureLink}';
const CR_T = '{BrandName} needs a few updates to your accident statement. Note: “{ChangeNote}” Update it by {RespondBy}: {SecureLink}';
const V = (text: string, subject?: string, extra: any[] = []) => [...extra, { n: extra.length + 1, status: 'Active' as const, text, subject, by: 'Sam Patel', at: '12/10/2026' }];
export const SEED_SETUP: Setup = {
  order: { Insured: ['SMS', 'WhatsApp', 'Email'], 'Third party': ['SMS', 'Email', 'WhatsApp'] },
  enabled: { 'Insured|SMS': true, 'Insured|WhatsApp': true, 'Insured|Email': true, 'Third party|SMS': true, 'Third party|Email': true, 'Third party|WhatsApp': false },
  flagFail: true, behaviour: 'first', allowCR: true,
  followup: { ins: { on: true, freq: 'days', days: 2, max: 3, notifyLast: true }, tp: { on: true, freq: 'days', days: 2, max: 1, notifyLast: true }, quiet: true, qFrom: '20:00', qTo: '08:00', qDays: 'Every day' },
  templates: [
    { key: 'Insured|SMS', versions: V(INS, undefined, [{ n: 1, status: 'Archived', text: '{BrandName}: please complete your accident statement {SecureLink}', by: 'System', at: '15/07/2026' }]) },
    { key: 'Insured|Email', versions: V(INS + '\n\nIf you need help, call {AdjusterName} on {AdjusterPhone}.', 'Tell us about your accident – claim {ClaimNumber}') },
    { key: 'Insured|WhatsApp', versions: V(INS) },
    { key: 'Third party|SMS', versions: V(TP) },
    { key: 'Third party|Email', versions: V(TP, 'Accident statement request – {BrandName}') },
    { key: 'Third party|WhatsApp', versions: [{ n: 1, status: 'Pending approval', text: TP, by: 'Jess Nguyen', at: '03/11/2026' }] },
    { key: 'FU|Insured|SMS', versions: V(FU_I) }, { key: 'FU|Insured|Email', versions: V(FU_I, 'Reminder: tell us about your accident') }, { key: 'FU|Insured|WhatsApp', versions: V(FU_I) },
    { key: 'FU|Third party|SMS', versions: V(FU_T) }, { key: 'FU|Third party|Email', versions: V(FU_T, 'Reminder: accident statement request') },
    { key: 'CR|Insured|SMS', versions: V(CR_I) }, { key: 'CR|Insured|Email', versions: V(CR_I + '\n\nWhat to update:\n{ChangeItems}', 'Updates needed on your accident statement – claim {ClaimNumber}') }, { key: 'CR|Insured|WhatsApp', versions: V(CR_I) },
    { key: 'CR|Third party|SMS', versions: V(CR_T) }, { key: 'CR|Third party|Email', versions: V(CR_T + '\n\nWhat to update:\n{ChangeItems}', 'Updates needed on your accident statement') },
  ],
  diaryRules: [
    { key: 'sent', ev: 'Request sent', kind: 'event', title: 'Check statement received', days: 7, on: true },
    { key: 'unanswered', ev: 'Last follow-up goes unanswered', kind: 'notification', title: 'Contact the party another way', days: 1, on: true },
    { key: 'failed', ev: 'Request failed (no contact details)', kind: 'notification', title: 'Find contact details', days: 1, on: true },
    { key: 'received', ev: 'Statement received', kind: 'notification', title: 'Review statement', days: 3, on: true },
    { key: 'cr', ev: 'Change request sent', kind: 'event', title: 'Check update received', days: 7, on: true },
    { key: 'help', ev: 'A party needs help', kind: 'notification', title: 'Contact the party', days: 1, on: true },
  ],
};
const stmtIns = (): Statement => ({
  submittedAt: '29/10/2026 11:02 am AEDT', lossDate: '28/10/2026', state: 'NSW', suburb: 'Parramatta', postcode: '2150', nveh: 2,
  loc: 'Crossroads', road: 'Church Street', cross: 'Victoria Road', control: 'Traffic lights', weather: 'Clear', surface: 'Dry', condition: 'Good',
  desc: 'I was going straight through a green light on Church Street when the other car turned right across my lane.',
  vehicles: [
    { label: 'Yourself', rego: 'ABC12D', kind: 'Car', dir: 'North', lane: 'Left lane', action: 'Going straight', pins: [{ x: 78, y: 10, text: 'Front bumper dented, right headlight smashed' }, { x: 88, y: 32, text: 'Scrape along the front right door' }] },
    { label: 'Other vehicle 1', rego: 'XYZ34A', kind: 'Ute', dir: 'West', lane: 'Right-turn lane', action: 'Turning right', pins: [{ x: 14, y: 12, text: 'Front left corner pushed in, as far as I could see' }] }],
  evidence: [{ name: 'police-report-E12345678.pdf', size: '1.2 MB' }, { name: 'front-damage.jpg', size: '3.4 MB' }, { name: 'side-damage.jpg', size: '2.9 MB' }],
  summary: 'On 28/10/2026 in Parramatta NSW, I was travelling north on Church Street in the left lane, going straight. The collision happened at the crossroads with Victoria Road, controlled by traffic lights. Weather: clear; road surface: dry. Damage to my car: front bumper dented, right headlight smashed; scrape along the front right door.',
  summaryEdited: false, diagram: 'AI generated', drawing: null, sketchName: '', signName: 'Sam Citizen', signPlace: 'Parramatta NSW', signDate: '29/10/2026' });
const stmtTp = (): Statement => ({
  submittedAt: '30/10/2026 9:15 am AEDT', lossDate: '28/10/2026', state: 'NSW', suburb: 'Parramatta', postcode: '2150', nveh: 2,
  loc: 'Crossroads', road: 'Victoria Road', cross: 'Church Street', control: 'Traffic lights', weather: 'Rain', surface: 'Dry', condition: 'Good',
  desc: 'I was turning right on a green arrow when the other car came through the intersection.',
  vehicles: [
    { label: 'Yourself', rego: 'XYZ34A', kind: 'Ute', dir: 'West', lane: 'Right-turn lane', action: 'Turning right', pins: [{ x: 16, y: 10, text: 'Bull bar bent and left indicator broken' }] },
    { label: 'Other vehicle 1', rego: 'ABC12D', kind: 'Car', dir: 'North', lane: 'Middle lane', action: 'Going straight', pins: [{ x: 80, y: 12, text: 'Their front right looked damaged' }] }],
  evidence: [{ name: 'dashcam-clip.mp4', size: '48 MB' }],
  summary: 'On 28/10/2026 in Parramatta NSW, I was travelling west on Victoria Road in the right-turn lane, turning right. The collision happened at the crossroads with Church Street, controlled by traffic lights.',
  summaryEdited: true, diagram: 'Drawn by party',
  drawing: { layout: 'Crossroads', items: [{ id: 1, kind: 'Ute', label: 'A', x: 650, y: 333, rot: 270, path: [[560, 330], [480, 325], [430, 300], [410, 262]] }, { id: 2, kind: 'Car', label: 'B', x: 347, y: 500, rot: 0, path: [[347, 420], [347, 340], [349, 300]] }], signs: [{ id: 9, kind: 'Traffic lights', x: 484, y: 364, rot: 0 }, { id: 10, kind: 'Traffic lights', x: 316, y: 364, rot: 0 }], impact: [372, 270] },
  sketchName: '', signName: 'Alex Lee', signPlace: 'Parramatta NSW', signDate: '30/10/2026' });
let pid = 0;
const P = (o: Partial<Party>): Party => { const p = P0(o); if (p.statement) { p.statement.n = p.versions.length + 1; p.versions = [...p.versions, p.statement]; } return p; };
const P0 = (o: Partial<Party>): Party => ({ id: 'p' + (++pid), role: 'Insured', name: '', rego: '', email: '', mobile: '', group: '', brand: '', adjName: '', adjEmail: '', adjPhone: '', status: 'Not initiated', mode: '', lastSent: '', sentAt: 0, err: '', token: '', statement: null, versions: [], ov: null, cr: null, ...o });
const sysFolder = (parties: Party[]): any => ({ name: 'SceneCapture', folder: true, system: true, date: '', by: 'System', children: parties.map(p => ({ name: p.role, folder: true, system: true, date: '', by: 'System', children: p.versions.map((v, k) => verFolder(p, v, k + 1)) })) });
export const verFolder = (p: Party, v: Statement, n: number): any => ({ name: 'Version ' + n, folder: true, system: true, date: v.signDate, by: 'System', children: [{ name: `SceneCapture-${p.role.replace(/ /g, '')}-v${n}.pdf`, folder: false, size: '1.1 MB', date: v.signDate, by: 'System', system: true }, ...v.evidence.map(e => ({ name: e.name, folder: false, size: e.size, date: v.signDate, by: p.name || p.role, system: true }))] });
const C = (o: Partial<Claim> & { id: string; parties: Party[] }): Claim => {
  const c: Claim = { file: 'SC-000' + o.id.slice(1), claim: '', group: 'Group A', brand: 'Brand 1', rego: '', policy: 'Comprehensive', status: 'Open', adj: 'Jess Nguyen', adjEmail: 'adjuster@demo.com.au', adjPhone: '1300 000 000', lossDate: '', state: 'NSW', suburb: 'Parramatta', postcode: '2150', created: '28/10/2026', updated: '30/10/2026', log: ['Claim created by Jess Nguyen · 28/10/2026'], files: [], ...o } as Claim;
  c.files = [sysFolder(c.parties), { name: 'Repair quotes', folder: true, date: '01/11/2026', by: 'Jess Nguyen', children: [{ name: 'quote-smash-repairs.pdf', folder: false, size: '420 KB', date: '01/11/2026', by: 'Jess Nguyen' }] }, { name: 'tow-receipt.jpg', folder: false, size: '1.8 MB', date: '29/10/2026', by: 'Jess Nguyen' }];
  return c;
};
export function seedClaims(): Claim[] {
  pid = 0;
  return [
    C({ id: 'c231', claim: 'CLM-10482', rego: 'ABC12D', lossDate: '28/10/2026', parties: [
      P({ role: 'Insured', name: 'Sam Citizen', rego: 'ABC12D', email: 'sam@example.com', mobile: '0412345678', status: 'Received', mode: 'SMS', lastSent: '28/10/2026 4:10 pm AEDT', token: 'ins-231', versions: [{ ...stmtIns(), n: 1, submittedAt: '28/10/2026 5:40 pm AEDT', signDate: '28/10/2026', weather: 'Overcast', vehicles: stmtIns().vehicles.map((v, i) => i ? v : { ...v, lane: 'Middle lane', pins: v.pins.slice(0, 1) }), evidence: stmtIns().evidence.slice(0, 1) }], statement: stmtIns() }),
      P({ role: 'Third party 1', name: 'Alex Lee', rego: 'XYZ34A', email: 'alex.lee@example.com', group: 'Other Insurer', brand: 'Brand X', adjName: 'R. Wong', adjEmail: 'claims@otherinsurer.example', status: 'Received', mode: 'Email', lastSent: '28/10/2026 4:12 pm AEDT', token: 'tp-231', statement: stmtTp() })] }),
    C({ id: 'c230', claim: 'CLM-10477', group: 'Group B', brand: 'Brand 3', rego: '1XY2ZZ', policy: 'Third Party Property', adj: 'Mia Rossi', lossDate: '01/11/2026', state: 'VIC', suburb: 'Richmond', postcode: '3121', parties: [
      P({ role: 'Insured', name: 'Jordan Smith', rego: '1XY2ZZ', mobile: '0400111222', token: 'ins-230' }), P({ role: 'Third party 1', name: 'Priya Kumar', rego: 'PKU771', mobile: '0433222333', token: 'tp-230' })] }),
    C({ id: 'c229', claim: 'CLM-10471', rego: 'DEF345', lossDate: '30/10/2026', parties: [
      P({ role: 'Insured', name: 'Chris Taylor', rego: 'DEF345', email: 'chris@example.com', status: 'Completed', mode: 'Email', lastSent: '30/10/2026 10:00 am AEDT', token: 'ins-229', statement: stmtIns() }),
      P({ role: 'Third party 1', name: 'Kai Tran', rego: 'TUV889', email: 'kai.tran@example.com', status: 'Initiated', mode: 'Email', lastSent: '31/10/2026 9:00 am AEDT', sentAt: Date.now() - 864e5, token: 'tp-229' })] }),
    C({ id: 'c228', claim: 'CLM-10466', group: 'Group B', brand: 'Brand 3', rego: 'GHI67J', policy: 'Third Party Fire & Theft', adj: 'Mia Rossi', lossDate: '25/10/2026', state: 'VIC', suburb: 'Geelong', postcode: '3220', parties: [
      P({ role: 'Insured', name: 'Riley Brown', rego: 'GHI67J', mobile: '0400999888', status: 'Completed', mode: 'SMS', token: 'ins-228', statement: stmtIns() })] }),
    C({ id: 'c227', claim: 'CLM-10460', rego: 'KLM890', lossDate: '24/10/2026', parties: [
      P({ role: 'Insured', name: 'Morgan Ellis', rego: 'KLM890', email: 'morgan@example.com', status: 'Initiated', mode: 'Email', lastSent: '25/10/2026 8:30 am AEDT', token: 'ins-227' })] }),
    C({ id: 'c226', claim: 'CLM-10455', brand: 'Brand 2', rego: 'NOP12Q', lossDate: '22/10/2026', parties: [
      P({ role: 'Insured', name: 'Taylor Green', rego: 'NOP12Q', email: 'taylor@example.com', token: 'ins-226' }), P({ role: 'Third party 1', name: '', rego: 'RST34U', token: 'tp-226' })] }),
  ];
}
let did = 100;
export function seedDiaries(): Diary[] {
  const D = (o: Partial<Diary>): Diary => ({ id: ++did, claimId: '', title: '', due: '', type: 'Manual', source: 'Added by Jess Nguyen', party: '—', owner: 'Jess Nguyen', note: '', open: true, hist: [], ...o });
  return [
    D({ claimId: 'c231', title: 'Review Third party 1 statement', due: addDays(-6), type: 'System', source: 'From notification: Third party 1 submitted a statement', party: 'Third party 1', rule: 'received' }),
    D({ claimId: 'c231', title: 'Chase police report', due: addDays(0), note: 'Event number E12345678', party: 'Insured', hist: [`Due date moved ${dmy(addDays(-7))} → ${dmy(addDays(0))} by Jess Nguyen: Police said report ready next week`] }),
    D({ claimId: 'c231', title: 'Decide whether to pursue recovery', due: addDays(14), owner: 'Sam Patel', source: 'Added by Sam Patel' }),
    D({ claimId: 'c227', title: 'Check statement received', due: addDays(2), type: 'System', source: 'From event: request sent · Insured', party: 'Insured', rule: 'sent' }),
    D({ claimId: 'c229', title: 'Review Insured statement', due: addDays(-20), type: 'System', source: 'From notification: Insured submitted a statement', party: 'Insured', open: false, outcome: 'Closed automatically: statement approved', by: 'System · ' + dmy(addDays(-20)), rule: 'received' }),
  ];
}
export const SEED_NOTICES: Notice[] = [
  { id: 1, text: 'Third party 1 submitted a statement on SC-000231', claimId: 'c231', at: '30/10/2026 9:15 am', read: false, kind: 'received' },
  { id: 2, text: 'Insured submitted a statement on SC-000231', claimId: 'c231', at: '29/10/2026 11:02 am', read: false, kind: 'received' },
];
