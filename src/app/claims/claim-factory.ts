import { Claim, Party } from '../core/models';
import { State } from '../core/store-state';
import { dmy, todayIso, cleanPhone } from '../core/util';
import { ClaimForm } from './claim-form/claim-form';

const tok = () => Math.random().toString(36).slice(2, 8);
const party = (o: Partial<Party>): Party => ({
  id: 'p' + Date.now() + Math.floor(Math.random() * 1e6),
  role: 'Insured',
  name: '',
  rego: '',
  email: '',
  mobile: '',
  group: '',
  brand: '',
  adjName: '',
  adjEmail: '',
  adjPhone: '',
  status: 'Not initiated',
  mode: '',
  lastSent: '',
  sentAt: 0,
  err: '',
  token: tok(),
  statement: null,
  versions: [],
  ov: null,
  cr: null,
  ...o,
});
/** Builds a new claim from the claim form; File # comes from the running sequence. */
export function newClaim(st: State, f: ClaimForm, by: string, orgId: string): Claim {
  const id = 'c' + st.seq,
    file = 'SC-000' + st.seq;
  st.seq++;
  const parties: Party[] = [
    party({
      role: 'Insured',
      name: f.insName.trim(),
      rego: f.insRego.toUpperCase(),
      email: f.insEmail.trim(),
      mobile: cleanPhone(f.insMobile),
    }),
  ].concat(
    f.tps.map((t, i) =>
      party({
        role: 'Third party ' + (i + 1),
        name: t.name,
        rego: t.rego.toUpperCase(),
        email: t.email,
        mobile: cleanPhone(t.mobile),
        group: t.group,
        brand: t.brand,
        adjName: t.adjName,
        adjEmail: t.adjEmail,
        adjPhone: t.adjPhone,
      }),
    ),
  );
  return {
    id,
    orgId,
    file,
    claim: f.claim.toUpperCase(),
    group: f.group,
    brand: f.brand,
    rego: f.insRego.toUpperCase(),
    policy: f.policy,
    status: f.status,
    adj: f.adj,
    adjEmail: f.adjEmail,
    adjPhone: f.adjPhone,
    lossDate: dmy(f.lossDate),
    state: f.state,
    suburb: f.suburb,
    postcode: f.postcode,
    parties,
    created: dmy(todayIso()),
    updated: dmy(todayIso()),
    log: [
      `Claim created by ${by} · ${dmy(todayIso())}`,
      ...(f.adj ? [`Assigned to ${f.adj} by ${by} · ${dmy(todayIso())}`] : []),
    ],
    files: [
      {
        name: 'SceneCapture',
        folder: true,
        system: true,
        date: '',
        by: 'System',
        children: parties.map((p) => ({
          name: p.role,
          folder: true,
          system: true,
          date: '',
          by: 'System',
          children: [],
        })),
      },
    ],
  };
}
