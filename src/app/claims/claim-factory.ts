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
  status: 'Not sent',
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
  const id = 'c' + st.seq;
  // File number: the organisation's short code, a hyphen and its own next 6-digit number.
  const code = (st.orgs.find((o) => o.id === orgId)?.code || 'SC').toUpperCase();
  const used = st.claims
    .filter((c) => c.orgId === orgId && c.file.startsWith(code + '-'))
    .map((c) => parseInt(c.file.slice(code.length + 1), 10) || 0);
  const file = code + '-' + String(Math.max(0, ...used) + 1).padStart(6, '0');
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
    claim: f.claim.trim(),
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
    referral: f.referral || todayIso(),
    createdBy: by,
    updatedBy: by,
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
