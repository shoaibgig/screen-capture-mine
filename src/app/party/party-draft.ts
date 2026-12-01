import { Statement, VehicleAnswer } from '../core/models';

export interface PartyDraft extends Omit<Statement, 'submittedAt' | 'signDate'> {
  consent: boolean;
  declare: boolean;
  signed: boolean;
  step: number;
  cantEv?: boolean;
}
const KEY = (t: string) => 'sc-party-draft-' + t;
export const blankVehicle = (label: string, rego = ''): VehicleAnswer => ({
  label,
  rego,
  kind: 'Car',
  dir: '',
  lane: '',
  action: '',
  pins: [],
});
export function loadDraft(
  token: string,
  lossDate: string,
  rego: string,
  state: string,
  suburb: string,
  postcode: string,
  prev?: Statement | null,
): PartyDraft {
  try {
    const v = localStorage.getItem(KEY(token));
    if (v) return JSON.parse(v);
  } catch {
    /* ignore */
  }
  if (prev) {
    const { submittedAt, signDate, n, cr, cantProvide, signImage, ...rest } = structuredClone(prev);
    return {
      ...rest,
      consent: false,
      declare: false,
      signed: false,
      step: 1,
      signName: rest.signName,
      signPlace: rest.signPlace,
    };
  }
  return {
    consent: false,
    declare: false,
    signed: false,
    step: 1,
    lossDate,
    state,
    suburb,
    postcode,
    nveh: 2,
    loc: '',
    road: '',
    cross: '',
    control: '',
    weather: '',
    surface: '',
    condition: '',
    desc: '',
    vehicles: [blankVehicle('Yourself', rego), blankVehicle('Other vehicle 1')],
    evidence: [],
    summary: '',
    summaryEdited: false,
    diagram: 'AI generated',
    drawing: null,
    sketchName: '',
    signName: '',
    signPlace: '',
  };
}
export const saveDraft = (token: string, d: PartyDraft) => {
  try {
    localStorage.setItem(KEY(token), JSON.stringify(d));
  } catch {
    /* ignore */
  }
};
export const clearDraft = (token: string) => {
  try {
    localStorage.removeItem(KEY(token));
  } catch {
    /* ignore */
  }
};
export function summaryOf(d: PartyDraft) {
  const y = d.vehicles[0],
    o = d.vehicles[1],
    lc = (s: string) => (s || '').toLowerCase();
  const where =
    ['Crossroads', 'T-intersection', 'Roundabout'].includes(d.loc) && d.cross
      ? ` The collision happened at the ${d.loc === 'T-intersection' ? 'T-intersection' : lc(d.loc)} with ${d.cross}${d.control && !/^None/.test(d.control) ? ', controlled by ' + lc(d.control) : ''}.`
      : d.loc
        ? ` The collision happened on a ${lc(d.loc)}.`
        : '';
  const dmg = y.pins
    .filter((p) => p.text)
    .map((p) => p.text.replace(/\.$/, ''))
    .join('; ');
  return `On ${d.lossDate} in ${d.suburb} ${d.state}, I was travelling ${lc(y.dir) || '—'} on ${d.road || 'the road'}${y.lane ? ' in the ' + lc(y.lane) : ''}${y.action ? ', ' + lc(y.action) : ''}.${where}${o && o.dir ? ` The other vehicle (${o.rego || 'rego unknown'}) was travelling ${lc(o.dir)}${o.action ? ', ' + lc(o.action) : ''}.` : ''} Weather: ${lc(d.weather) || '—'}; road surface: ${lc(d.surface) || '—'}.${dmg ? ` Damage to my ${lc(y.kind)}: ${dmg}.` : ''}`;
}
