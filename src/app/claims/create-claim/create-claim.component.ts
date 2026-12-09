import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Claim } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { RE, SUBURBS, cleanPhone, isoFromDmy, todayIso } from '../../core/util';
import { ClaimForm, ClaimFormComponent, blankTp, validateClaim } from '../claim-form/claim-form';
import { newClaim } from '../claim-factory';

const COLS = [
  'Claim number',
  'Insurer group',
  'Brand',
  'Insured name',
  'Insured rego',
  'Rego state',
  'Insured email',
  'Insured mobile',
  'Adjuster name',
  'Adjuster email',
  'Adjuster contact',
  'Loss date',
  'Claim status',
  'Policy type',
  'State',
  'Suburb',
  'Postcode',
  ...[1, 2, 3].flatMap((n) => [
    `TP${n} group`,
    `TP${n} brand`,
    `TP${n} rego`,
    `TP${n} name`,
    `TP${n} email`,
    `TP${n} mobile`,
  ]),
];
const SAMPLE = [
  [
    'CLM-10501',
    'Group A',
    'Brand 1',
    'Mia Wong',
    'ABC34D',
    'NSW',
    'mia.wong@example.com',
    '0412 111 222',
    '',
    '',
    '',
    '12/11/2026',
    'Open',
    'Comprehensive',
    'NSW',
    'Parramatta',
    '2150',
    'Other Insurer',
    'Brand X',
    'XYZ90B',
    'Sam Lee',
    '',
    '0433 555 666',
  ],
  [
    'CLM-10502',
    'Group B',
    'Brand 3',
    'Tom Price',
    'XYZ12A',
    'VIC',
    '',
    '0400 222 333',
    '',
    '',
    '',
    '14/11/2026',
    'Open',
    'Third Party Property',
    'VIC',
    'Richmond',
    '3121',
    'Carrier Mutual',
    'Brand Y',
    'RTY567',
    '',
    'r.tyler@example.com',
    '',
  ],
  [
    'CLM-10482',
    'Group A',
    'Brand 2',
    'Ken Ito',
    'KIT771',
    'NSW',
    'ken.ito@example.com',
    '',
    '',
    '',
    '',
    '15/11/2026',
    'Open',
    'Comprehensive',
    'NSW',
    'Bondi',
    '2026',
    '',
    '',
    'QWE123',
  ],
  [
    'CLM-10503',
    'Group A',
    'Brand 1',
    'Ava Singh',
    'AB 12',
    'NSW',
    'ava@example',
    '',
    '',
    '',
    '',
    '31/11/2026',
    'Open',
    'Comprehensive',
    'NSW',
    'Chatswood',
    '2067',
  ],
  [
    'CLM-10504',
    'Group B',
    'Brand 3',
    'Leo Grant',
    'LGR455',
    'QLD',
    'leo.grant@example.com',
    '',
    '',
    '',
    '',
    '16/11/2026',
    'Open',
    'CTP (Green slip)',
    'VIC',
    'Geelong',
    '3220',
  ],
  [
    'CLM-10505',
    'Group A',
    'Brand 1',
    'Zoe Hart',
    'ZH88QA',
    'NSW',
    '',
    '0455 777 888',
    '',
    '',
    '',
    '17/11/2026',
    'Under assessment',
    'Comprehensive',
    'NSW',
    'Newcastle',
    '2300',
    'Uninsured / Unknown',
    '',
    'UNK001',
  ],
];
interface Row {
  n: number;
  f: ClaimForm;
  errs: string[];
  bad: string[];
}

@Component({
  selector: 'sc-create-claim',
  imports: [FormsModule, RouterLink, ClaimFormComponent],
  templateUrl: './create-claim.component.html',
  styleUrl: './create-claim.component.scss',
})
export class CreateClaimComponent implements OnInit {
  tab = input<string>();
  readonly store = inject(Store);
  private auth = inject(Auth);
  private router = inject(Router);
  private toast = inject(Toast);
  readonly mode = signal<'manual' | 'bulk'>('manual');
  readonly errors = signal<Record<string, string>>({});
  form!: ClaimForm;
  readonly rows = signal<Row[]>([]);
  readonly fatal = signal('');
  readonly errOnly = signal(false);
  readonly done = signal<{ made: Claim[]; skipped: number; sent: number } | null>(null);
  fileName = '';
  initiate = false;
  private rawDates: Record<number, string> = {};
  ngOnInit() {
    if (this.tab() === 'bulk') this.mode.set('bulk');
    const u = this.auth.user();
    this.form = {
      claim: '',
      group: '',
      brand: '',
      insName: '',
      insRego: '',
      regoState: '',
      insEmail: '',
      insMobile: '',
      // An Adjuster creating a claim is the assigned adjuster by default (Assign to me). A Party Admin chooses.
      adj: u?.role === 'Adjuster' ? this.auth.name() : '',
      adjEmail: u?.role === 'Adjuster' ? u.email : '',
      adjPhone: u?.role === 'Adjuster' ? u.phone || '1300 000 000' : '',
      lossDate: '',
      status: 'Open',
      policy: '',
      state: '',
      suburb: '',
      postcode: '',
      tps: [blankTp()],
    };
  }
  save(open: boolean) {
    const E = validateClaim(this.form, this.store.claims());
    this.errors.set(E);
    if (Object.keys(E).length) {
      this.toast.show('Claim not saved. Fix the highlighted fields.', 'err');
      window.scrollTo({ top: 0 });
      return;
    }
    let id = '';
    this.store.mut((st) => {
      const c = newClaim(st, this.form, this.auth.name(), this.auth.user()!.orgId);
      st.claims.unshift(c);
      id = c.id;
    });
    this.toast.show(`Claim saved as ${this.store.claim(id)!.file}.`);
    this.router.navigate(['/claims', id, open ? 'scenecapture' : 'details']);
  }
  // ---------- bulk upload ----------
  ok() {
    return this.rows().filter((r) => !r.errs.length);
  }
  shown() {
    return this.errOnly() ? this.rows().filter((r) => r.errs.length) : this.rows();
  }
  raw(r: Row) {
    return this.rawDates[r.n] ?? '';
  }
  template() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([COLS.join(',') + '\n'], { type: 'text/csv' }));
    a.download = 'scenecapture-bulk-template.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  sample() {
    this.load('sample-claims.csv', [COLS, ...SAMPLE]);
  }
  pick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (f) this.readFile(f);
  }
  drop(e: DragEvent) {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) this.readFile(f);
  }
  private async readFile(file: File) {
    if (file.size > 10 * 1048576) {
      this.fatal.set('The file is larger than 10 MB.');
      return;
    }
    const n = file.name.toLowerCase();
    if (n.endsWith('.csv')) this.load(file.name, parseCsv(await file.text()));
    else if (n.endsWith('.xlsx')) {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
      this.load(
        file.name,
        XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], {
          header: 1,
          raw: false,
          defval: '',
        }),
      );
    } else this.fatal.set('Upload a CSV or XLSX file.');
  }
  private load(name: string, raw: string[][]) {
    this.fileName = name;
    this.fatal.set('');
    this.done.set(null);
    this.rawDates = {};
    const head = (raw[0] || []).map((h) => String(h).trim().toLowerCase()),
      miss = COLS.slice(0, 17).filter((h) => !head.includes(h.toLowerCase()));
    if (miss.length) {
      this.rows.set([]);
      this.fatal.set(
        `The header row doesn’t match the template. Missing: ${miss.slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''}`,
      );
      return;
    }
    if (raw.length < 2) {
      this.rows.set([]);
      this.fatal.set('The file has no claim rows.');
      return;
    }
    if (raw.length - 1 > 500) {
      this.rows.set([]);
      this.fatal.set('The file has more than 500 claim rows. Split it into smaller files.');
      return;
    }
    const seen: Record<string, number> = {};
    this.rows.set(
      raw.slice(1).map((r, ix) => {
        const g = (h: string) => {
          const k = head.indexOf(h.toLowerCase());
          return k < 0 ? '' : String(r[k] ?? '').trim();
        };
        const n = ix + 2;
        this.rawDates[n] = g('Loss date');
        const f: ClaimForm = {
          claim: g('Claim number'),
          group: g('Insurer group'),
          brand: g('Brand'),
          insName: g('Insured name'),
          insRego: g('Insured rego').toUpperCase(),
          regoState: g('Rego state'),
          insEmail: g('Insured email'),
          insMobile: cleanPhone(g('Insured mobile')),
          adj: '',
          adjEmail: g('Adjuster email'),
          adjPhone: '',
          lossDate: isoFromDmy(g('Loss date')),
          status: g('Claim status') || 'Open',
          policy: g('Policy type'),
          state: g('State'),
          suburb: g('Suburb'),
          postcode: g('Postcode'),
          tps: [],
        };
        [1, 2, 3].forEach((k) => {
          const t = {
            group: g(`TP${k} group`),
            brand: g(`TP${k} brand`),
            rego: g(`TP${k} rego`).toUpperCase(),
            name: g(`TP${k} name`),
            email: g(`TP${k} email`),
            mobile: cleanPhone(g(`TP${k} mobile`)),
            adjName: '',
            adjEmail: '',
            adjPhone: '',
          };
          if (Object.values(t).some(Boolean)) f.tps.push(t);
        });
        const E = validateClaim(f, this.store.claims());
        const errs: string[] = [];
        const label: Record<string, string> = {
          claim: 'Claim number',
          insName: 'Insured name',
          insRego: 'Insured rego',
          insEmail: 'Insured email',
          insMobile: 'Insured contact',
          lossDate: 'Loss date',
          policy: 'Policy type',
          status: 'Claim status',
          state: 'State',
          suburb: 'Suburb',
          postcode: 'Postcode',
          group: 'Insurer group',
          brand: 'Brand',
          adjPhone: 'Adjuster contact',
          adjEmail: 'Adjuster email',
        };
        if (this.rawDates[n] && !f.lossDate)
          E['lossDate'] = `${this.rawDates[n]} is not a valid DD/MM/YYYY date`;
        else if (f.lossDate) {
          const d = new Date(f.lossDate);
          if (isNaN(+d) || d.toISOString().slice(0, 10) !== f.lossDate)
            E['lossDate'] = `${this.rawDates[n]} is not a valid date`;
        }
        if (f.group && !this.auth.groupsOn().includes(f.group))
          E['group'] = 'not an active group you can use';
        else if (f.brand && !this.auth.brandsOf(f.group).includes(f.brand))
          E['brand'] = `not an active brand of ${f.group}`;
        // Assigned adjuster: the file's Adjuster email, otherwise the creator (Adjuster) or unassigned (Party Admin).
        {
          const me = this.auth.user()!,
            elig = f.group && f.brand ? this.auth.eligibleAdjusters(f.group, f.brand) : [],
            pick = f.adjEmail
              ? elig.find((x) => x.email.toLowerCase() === f.adjEmail.toLowerCase())
              : me.role === 'Adjuster'
                ? elig.find((x) => x.id === me.id)
                : undefined;
          if (f.adjEmail && !pick && f.group && f.brand)
            E['adjEmail'] = 'not an active Adjuster with this group and brand';
          f.adj = pick ? `${pick.first} ${pick.last}`.trim() : '';
          f.adjEmail = pick ? pick.email : '';
          f.adjPhone = pick ? pick.phone || '1300 000 000' : '';
        }
        if (f.policy && !this.store.lovOn('policy').includes(f.policy))
          E['policy'] = 'not an active value';
        if (!this.store.lovOn('cstatus').includes(f.status)) E['status'] = 'not an active value';
        const sb = (SUBURBS[f.state] || []).find(
          (x) => x[0].toLowerCase() === f.suburb.toLowerCase(),
        );
        if (f.state && !sb) E['suburb'] = `not found in ${f.state}`;
        else if (sb) {
          f.suburb = sb[0];
          if (f.postcode && f.postcode !== sb[1])
            E['postcode'] = `${f.postcode} doesn’t match ${sb[0]} (${sb[1]})`;
          else f.postcode = sb[1];
        }
        const dup = seen[f.claim.toLowerCase()];
        if (dup) E['claim'] = `repeats row ${dup}`;
        seen[f.claim.toLowerCase()] = n;
        Object.entries(E).forEach(([k, m]) =>
          errs.push(
            k.startsWith('tp')
              ? `Third party ${+k[2] + 1}: ${m}`
              : `${label[k] || k}: ${m.replace(/^[A-Z][^:]*: /, '')}`,
          ),
        );
        return { n, f, errs, bad: Object.keys(E) };
      }),
    );
    this.toast.show(`${this.rows().length} rows checked.`, 'info', 2500);
  }
  importRows() {
    let made: Claim[] = [];
    const ok = this.ok();
    const skipped = this.rows().length - ok.length;
    this.store.mut((st) => {
      made = ok.map((r) => {
        const c = newClaim(st, r.f, this.auth.name(), this.auth.user()!.orgId);
        st.claims.unshift(c);
        return c;
      });
    });
    let sent = 0;
    if (this.initiate)
      made.forEach((c) =>
        c.parties.forEach((_, i) => {
          if (!this.store.initiate(c.id, i)) sent++;
        }),
      );
    this.done.set({ made, skipped, sent });
    this.toast.show(`${made.length} claims created from ${this.fileName}.`);
  }
  report() {
    const bad = this.rows().filter((r) => r.errs.length);
    const csv = [
      'Row,Claim number,Errors',
      ...bad.map((r) => `${r.n},${r.f.claim},"${r.errs.join('; ').replace(/"/g, '""')}"`),
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'bulk-upload-errors.csv';
    a.click();
  }
  resetBulk() {
    this.rows.set([]);
    this.fileName = '';
    this.fatal.set('');
    this.done.set(null);
  }
}
function parseCsv(t: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    f = '',
    q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(f);
      f = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else f += ch;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}
