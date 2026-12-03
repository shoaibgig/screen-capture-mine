import { Drawing, Statement } from '../core/models';
import { INTS } from '../core/util';
import { VEHS } from './vehicles';

const esc = (s: string) =>
  (s || '').replace(
    /[&<>"]/g,
    (c) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }) as any)[c],
  );
export type Pt = [number, number];
export const LAYOUT_OF: Record<string, string> = {
  Crossroads: 'Crossroads',
  'T-intersection': 'T-intersection',
  Roundabout: 'Roundabout',
  'Multi-lane road': 'Multi-lane road',
  'Divided road (median / dividing strip)': 'Multi-lane road',
  Freeway: 'Multi-lane road',
  'Single-lane road': 'Straight road',
  'One-way road': 'Straight road',
  'Shared zone': 'Straight road',
  'School zone': 'Straight road',
  'Car park': 'Car park',
  'Driveway / service station': 'Blank',
};
export const SIGNS: Record<string, string> = {
  'Traffic lights':
    '<rect x="-8" y="-20" width="16" height="40" rx="4" fill="#17222d"/><circle cy="-10" r="4" fill="#d9534f"/><circle r="4" fill="#f0ad4e"/><circle cy="10" r="4" fill="#5cb85c"/>',
  'Stop sign':
    '<polygon points="-8,-19 8,-19 19,-8 19,8 8,19 -8,19 -19,8 -19,-8" fill="#c0392b" stroke="#fff" stroke-width="2"/><text y="4" text-anchor="middle" font-size="9" font-weight="800" fill="#fff" font-family="sans-serif">STOP</text>',
  'Give way':
    '<polygon points="-20,-16 20,-16 0,18" fill="#fff" stroke="#c0392b" stroke-width="5" stroke-linejoin="round"/>',
  'Roundabout sign':
    '<circle r="18" fill="#1f5fad"/><path d="M-8 -6 A9 9 0 1 1 -6 8" fill="none" stroke="#fff" stroke-width="3"/>',
  'Pedestrian crossing': [-24, -12, 0, 12, 24]
    .map((x) => `<rect x="${x - 4}" y="-22" width="8" height="44" fill="#fff" stroke="#9aa5a0"/>`)
    .join(''),
  'Text label': '',
};
export function road(l: string): string {
  const R = '#c9cdd2',
    G = '#eef0ee',
    dash = (x1: number, y1: number, x2: number, y2: number) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="2" stroke-dasharray="14 12"/>`;
  if (l === 'Blank') return '<rect width="800" height="560" fill="#fff"/>';
  if (l === 'Car park')
    return (
      '<rect width="800" height="560" fill="#d9dcdf"/>' +
      Array.from(
        { length: 12 },
        (_, i) =>
          `<line x1="${60 + i * 60}" y1="40" x2="${60 + i * 60}" y2="160" stroke="#fff" stroke-width="3"/><line x1="${60 + i * 60}" y1="400" x2="${60 + i * 60}" y2="520" stroke="#fff" stroke-width="3"/>`,
      ).join('')
    );
  if (l === 'Straight road')
    return `<rect width="800" height="560" fill="${G}"/><rect x="330" width="140" height="560" fill="${R}"/><line x1="400" y1="0" x2="400" y2="560" stroke="#fff" stroke-width="4"/>`;
  if (l === 'Multi-lane road')
    return `<rect width="800" height="560" fill="${G}"/><rect x="260" width="280" height="560" fill="${R}"/><line x1="400" y1="0" x2="400" y2="560" stroke="#fff" stroke-width="4"/>${dash(330, 0, 330, 560)}${dash(470, 0, 470, 560)}`;
  if (l === 'Roundabout')
    return `<rect width="800" height="560" fill="${G}"/><rect x="340" width="120" height="560" fill="${R}"/><rect y="220" width="800" height="120" fill="${R}"/><circle cx="400" cy="280" r="120" fill="${R}"/><circle cx="400" cy="280" r="50" fill="${G}" stroke="#8f959c" stroke-width="2"/>`;
  const tee = l === 'T-intersection';
  return `<rect width="800" height="560" fill="${G}"/><rect x="330" y="${tee ? 210 : 0}" width="140" height="${tee ? 350 : 560}" fill="${R}"/><rect y="210" width="800" height="140" fill="${R}"/><path d="M400 560V376M0 280H304M800 280H496${tee ? '' : 'M400 0V184'}" stroke="#fff" stroke-width="4"/>${dash(365, 376, 365, 560)}${dash(435, 376, 435, 560)}${dash(0, 245, 304, 245)}${dash(0, 315, 304, 315)}${dash(496, 245, 800, 245)}${dash(496, 315, 800, 315)}${tee ? '' : dash(365, 0, 365, 184) + dash(435, 0, 435, 184)}`;
}
export function names(l: string, roadName: string, cross: string): string {
  const T = (x: number, y: number, t: string, rot = 0) =>
    t
      ? `<text x="${x}" y="${y}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''} font-size="13" font-weight="700" fill="#55616d" letter-spacing="1" font-family="sans-serif" pointer-events="none">${esc(t.toUpperCase())}</text>`
      : '';
  if (l === 'Crossroads' || l === 'T-intersection')
    return T(314, 362, roadName, 90) + T(160, 200, cross) + T(500, 200, cross);
  if (l === 'Roundabout')
    return T(328, 404, roadName, 90) + T(160, 212, cross) + T(500, 212, cross);
  if (l === 'Straight road' || l === 'Multi-lane road')
    return T(l === 'Straight road' ? 316 : 246, 100, roadName, 90);
  return '';
}
export const badge = (lbl: string) => {
  const dark = lbl === 'A';
  return `<circle r="9" cy="2" fill="${dark ? '#17222d' : '#fff'}" stroke="#17222d" stroke-width="2"/><text y="6.5" text-anchor="middle" font-size="12" font-weight="700" fill="${dark ? '#fff' : '#17222d'}" font-family="sans-serif">${lbl}</text>`;
};
export const vehicleOnScene = (kind: string, lbl: string, sel = false) =>
  `${sel ? '<rect x="-22" y="-34" width="44" height="68" fill="none" stroke="#377dff" stroke-width="2.5" stroke-dasharray="5 4" rx="6"/>' : ''}<g transform="translate(-15 -27) scale(0.15)">${VEHS[kind] || VEHS['Car']}</g>${badge(lbl)}`;
export function star(x: number, y: number, r = 18) {
  const p: string[] = [];
  for (let i = 0; i < 16; i++) {
    const rr = i % 2 ? r * 0.45 : r,
      a = (Math.PI * 2 * i) / 16;
    p.push(`${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${p.join(' ')}" fill="#fff" stroke="#17222d" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4" fill="#17222d"/>`;
}
export function signSvg(kind: string, text = '', sel = false) {
  const body =
    kind === 'Text label'
      ? `<rect x="${-(Math.max(4, (text || 'Label').length) * 4 + 8)}" y="-12" width="${Math.max(4, (text || 'Label').length) * 8 + 16}" height="24" rx="4" fill="#fff" stroke="#17222d" stroke-width="1.5"/><text y="5" text-anchor="middle" font-size="13" font-weight="600" fill="#17222d" font-family="sans-serif">${esc(text || 'Label')}</text>`
      : SIGNS[kind];
  return `${sel ? '<rect x="-28" y="-28" width="56" height="56" rx="6" fill="none" stroke="#377dff" stroke-width="2.5" stroke-dasharray="5 4"/>' : ''}${body}`;
}
export function pose(P: Pt[], t: number) {
  const L = [0];
  for (let i = 1; i < P.length; i++)
    L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const d = t * L[L.length - 1];
  let i = 1;
  while (i < P.length - 1 && L[i] < d) i++;
  const a = P[i - 1],
    b = P[i],
    f = Math.min(1, Math.max(0, (d - L[i - 1]) / (L[i] - L[i - 1] || 1)));
  const p0 = P[Math.max(0, i - 3)],
    p1 = P[Math.min(P.length - 1, i + 2)];
  return {
    x: a[0] + (b[0] - a[0]) * f,
    y: a[1] + (b[1] - a[1]) * f,
    ang: (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI + 90,
  };
}
/** AI-diagram tracks from the answers: start in the right lane for the direction; turning vehicles curve. */
export function tracks(vs: { dir: string; action: string }[]): { paths: Pt[][]; impact: Pt } {
  const cx = 400,
    cy = 280,
    hw = 70,
    H: Record<string, Pt> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  const start: Record<string, Pt> = {
    N: [cx - 53, cy + hw + 190],
    S: [cx + 53, cy - hw - 190],
    E: [cx - hw - 190, cy - 53],
    W: [cx + hw + 190, cy + 53],
  };
  const entry: Record<string, Pt> = {
    N: [cx - 53, cy + hw + 10],
    S: [cx + 53, cy - hw - 10],
    E: [cx - hw - 10, cy - 53],
    W: [cx + hw + 10, cy + 53],
  };
  const lin = (p: Pt, q: Pt, n: number): Pt[] =>
    Array.from({ length: n + 1 }, (_, k) => [
      p[0] + ((q[0] - p[0]) * k) / n,
      p[1] + ((q[1] - p[1]) * k) / n,
    ]);
  const quad = (p: Pt, c: Pt, q: Pt, n: number): Pt[] =>
    Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n;
      return [
        (1 - t) ** 2 * p[0] + 2 * (1 - t) * t * c[0] + t * t * q[0],
        (1 - t) ** 2 * p[1] + 2 * (1 - t) * t * c[1] + t * t * q[1],
      ];
    });
  const turn = (v: { action: string }) => /Turning|U-turn|Hook/.test(v.action || '');
  const k0 = (vs[0]?.dir || 'N')[0],
    h0 = H[k0] || H['N'],
    e0 = entry[k0] || entry['N'],
    s0 = start[k0] || start['N'];
  let P0: Pt[], F: Pt;
  if (vs[0] && turn(vs[0])) {
    const right = /right/i.test(vs[0].action),
      end: Pt = [cx + (right ? 20 : -20), cy - 20];
    P0 = lin(s0, e0, 24).concat(
      quad(e0, [e0[0] + h0[0] * 60, e0[1] + h0[1] * 60], end, 16).slice(1),
    );
    const q = pose(P0, 1);
    F = [
      q.x + Math.sin((q.ang * Math.PI) / 180) * 27,
      q.y - Math.cos((q.ang * Math.PI) / 180) * 27,
    ];
  } else {
    const end: Pt = [e0[0] + h0[0] * (hw + 20), e0[1] + h0[1] * (hw + 20)];
    P0 = lin(s0, end, 30);
    F = [end[0] + h0[0] * 27, end[1] + h0[1] * 27];
  }
  const out = [P0];
  if (vs[1]) {
    const k1 = (vs[1].dir || 'W')[0],
      h1 = H[k1] || H['W'],
      e1 = entry[k1] || entry['W'],
      s1 = start[k1] || start['W'];
    out.push(
      turn(vs[1])
        ? lin(s1, e1, 24).concat(
            quad(e1, [cx - h1[0] * 10, e1[1] + h1[1] * 40], [F[0] + 22, F[1] - 20], 18).slice(1),
          )
        : lin(s1, [F[0] - h1[0] * 42, F[1] - h1[1] * 42 - (h1[0] ? 8 : 0)], 34),
    );
  }
  return { paths: out, impact: [F[0] + 8, F[1] - 4] };
}
/** Builds the drawing for a statement: the party's own drawing, or an AI layout from the answers. */
export function sceneFrom(
  st: Pick<Statement, 'loc' | 'road' | 'cross' | 'control' | 'vehicles' | 'diagram' | 'drawing'>,
  forceAi = false,
): Drawing {
  if (!forceAi && st.diagram === 'Drawn by party' && st.drawing) return st.drawing;
  const vs = st.vehicles.slice(0, 2),
    T = tracks(vs);
  const layout =
    LAYOUT_OF[st.loc] && ['Crossroads', 'T-intersection', 'Roundabout'].includes(LAYOUT_OF[st.loc])
      ? LAYOUT_OF[st.loc]
      : 'Crossroads';
  const signs =
    st.control === 'Traffic lights'
      ? [
          [316, 196],
          [484, 364],
          [484, 196],
          [316, 364],
        ].map((q, i) => ({ id: 90 + i, kind: 'Traffic lights', x: q[0], y: q[1], rot: 0 }))
      : [];
  return {
    layout,
    signs,
    impact: vs[1] ? T.impact : null,
    items: T.paths.map((P, i) => ({
      id: i + 1,
      kind: vs[i].kind,
      label: 'AB'[i],
      x: P[0][0],
      y: P[0][1],
      rot: pose(P, 0).ang,
      path: P.slice(1),
    })),
  };
}
export function drawingSvg(
  id: string,
  D: Drawing,
  roadName: string,
  cross: string,
  opts: { full?: boolean; sel?: number | null; final?: boolean; viewBox?: string } = {},
) {
  const vb = opts.viewBox || '0 0 800 560';
  return `<svg id="${id}" viewBox="${vb}" width="100%" ${opts.full ? 'height="100%" preserveAspectRatio="xMidYMid meet"' : ''} role="img" aria-label="Accident diagram: ${esc(D.layout)}, ${D.items.length} vehicles${D.impact ? ', impact marked' : ''}" style="display:block;touch-action:none;background:#eef0ee">${road(D.layout)}${names(D.layout, roadName, cross)}
  ${D.items.map((v) => (v.path.length > 1 ? `<path d="M${[[v.x, v.y], ...v.path].map((p) => p[0].toFixed(0) + ' ' + p[1].toFixed(0)).join(' L')}" stroke="${v.label === 'A' ? '#17222d' : '#55616d'}" stroke-width="3" stroke-dasharray="8 6" fill="none" opacity=".55"/>` : '')).join('')}
  ${D.signs.map((g) => `<g transform="translate(${g.x} ${g.y}) rotate(${g.rot})" ${opts.full ? `data-sid="${g.id}"` : ''}>${signSvg(g.kind, g.text, opts.sel === g.id)}</g>`).join('')}
  ${D.items
    .map((v) => {
      const p =
        opts.final && v.path.length > 1
          ? pose([[v.x, v.y], ...v.path], 1)
          : { x: v.x, y: v.y, ang: v.rot };
      return `<g id="${id}-v${v.id}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.ang.toFixed(1)})" ${opts.full ? `data-vid="${v.id}" style="cursor:grab"` : ''}>${vehicleOnScene(v.kind, v.label, opts.sel === v.id)}</g>`;
    })
    .join('')}
  ${D.impact ? `<g id="${id}-hit">${star(D.impact[0], D.impact[1])}</g>` : ''}</svg>`;
}
/** Animates vehicles along their paths inside an already-rendered drawing SVG. */
export function play(id: string, D: Drawing, done?: () => void) {
  const moving = D.items.filter((v) => v.path.length > 1);
  if (!moving.length) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    moving.forEach((v) => {
      const p = pose([[v.x, v.y], ...v.path], 1),
        g = document.getElementById(`${id}-v${v.id}`);
      g?.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.ang})`);
    });
    done?.();
    return true;
  }
  const hit = document.getElementById(id + '-hit');
  if (hit) hit.style.opacity = '0';
  const t0 = performance.now(),
    dur = 3000;
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / dur);
    moving.forEach((v) => {
      const p = pose([[v.x, v.y], ...v.path], t),
        g = document.getElementById(`${id}-v${v.id}`);
      g?.setAttribute(
        'transform',
        `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.ang.toFixed(1)})`,
      );
    });
    if (t < 1) requestAnimationFrame(step);
    else {
      if (hit) hit.style.opacity = '1';
      done?.();
    }
  };
  requestAnimationFrame(step);
  return true;
}
export const isIntersection = (loc: string) => INTS.includes(loc);
