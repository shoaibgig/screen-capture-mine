import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DrawSign, Drawing, VehicleAnswer } from '../../core/models';
import { SIGNS, drawingSvg, play } from '../scene';
import { SafeHtmlPipe } from '../safe-html.pipe';

const LETTERS = 'ABCDEFGH';
const STARTS: Record<string, [number, number, number]> = {
  N: [347, 470, 0],
  S: [453, 90, 180],
  E: [150, 227, 90],
  W: [650, 333, 270],
};
/**
 * Guided drawing tool (3 steps). Road layout, street names and vehicles come from the party's answers and
 * can't be changed here; the party places vehicles, optionally adds signs, draws paths and marks the impact.
 */
@Component({
  selector: 'sc-draw-tool',
  imports: [FormsModule, SafeHtmlPipe],
  templateUrl: './draw-tool.component.html',
  styleUrl: './draw-tool.component.scss',
})
export class DrawToolComponent implements OnInit {
  initial = input<Drawing | null>(null);
  layout = input.required<string>();
  roadName = input('');
  cross = input('');
  vehicles = input.required<VehicleAnswer[]>();
  ai = input<Drawing | null>(null);
  saved = output<Drawing>();
  closed = output<void>();
  private host = inject(ElementRef<HTMLElement>);
  readonly step = signal(1);
  readonly sel = signal<number | null>(null);
  readonly d = signal<Drawing>({ layout: '', items: [], signs: [], impact: null });
  readonly signKinds = Object.keys(SIGNS);
  labelText = '';
  private drag: { kind: 'v' | 's'; id: number; dx: number; dy: number } | null = null;
  private pathFor: number | null = null;
  readonly svg = computed(() =>
    drawingSvg('ed', this.d(), this.roadName(), this.cross(), {
      full: true,
      sel: this.sel(),
      viewBox: innerWidth < 700 ? '150 90 500 400' : '0 0 800 560',
    }),
  );
  readonly selVeh = computed(() => this.d().items.find((v) => v.id === this.sel()));
  readonly selSign = computed(() => this.d().signs.find((v) => v.id === this.sel()));
  readonly vehLine = computed(() =>
    this.d()
      .items.map((v, i) => `${v.label} · ${v.kind}${i === 0 ? ' (yours)' : ''}`)
      .join(', '),
  );
  readonly hint = computed(
    () =>
      [
        '',
        'Place the vehicles. Drag each one to where it was and turn it to face its direction. Add signs or markings if they help.',
        'Show where each vehicle went. Choose a vehicle, then drag along its route.',
        'Mark where they hit. Tap the scene at the point of impact.',
      ][this.step()],
  );
  ngOnInit() {
    const base = structuredClone(
      this.initial() || { layout: '', items: [], signs: [], impact: null },
    ) as Drawing;
    base.layout = this.layout();
    base.items = this.vehicles().map((v, i) => {
      const ex = base.items.find((x) => x.label === LETTERS[i]);
      const s = STARTS[(v.dir || '')[0]] || [300 + i * 90, 430, 0];
      return ex
        ? { ...ex, kind: v.kind }
        : { id: i + 1, kind: v.kind, label: LETTERS[i], x: s[0], y: s[1], rot: s[2], path: [] };
    });
    this.d.set(base);
  }
  signIcon(k: string) {
    return k === 'Text label'
      ? '<span style="font-size:18px;font-weight:800;line-height:36px">T</span>'
      : `<svg width="36" height="36" viewBox="-26 -26 52 52" aria-hidden="true">${SIGNS[k]}</svg>`;
  }
  private mut(fn: (x: Drawing) => void) {
    const x = structuredClone(this.d());
    fn(x);
    this.d.set(x);
  }
  private pt(e: PointerEvent): [number, number] {
    const svg = this.host.nativeElement.querySelector('#ed') as SVGSVGElement;
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const q = p.matrixTransform(svg.getScreenCTM()!.inverse());
    return [Math.max(0, Math.min(800, q.x)), Math.max(0, Math.min(560, q.y))];
  }
  down(e: PointerEvent) {
    const t = e.target as Element,
      p = this.pt(e),
      s = this.step();
    if (s === 1) {
      const gv = t.closest('[data-vid]'),
        gs = t.closest('[data-sid]');
      if (gv) {
        const v = this.d().items.find((x) => x.id === +gv.getAttribute('data-vid')!)!;
        this.sel.set(v.id);
        this.drag = { kind: 'v', id: v.id, dx: p[0] - v.x, dy: p[1] - v.y };
      } else if (gs) {
        const g = this.d().signs.find((x) => x.id === +gs.getAttribute('data-sid')!)!;
        this.sel.set(g.id);
        this.labelText = g.text || '';
        this.drag = { kind: 's', id: g.id, dx: p[0] - g.x, dy: p[1] - g.y };
      } else this.sel.set(null);
    } else if (s === 2) {
      const near = this.d()
        .items.map((v) => [v, Math.hypot(v.x - p[0], v.y - p[1])] as const)
        .sort((a, b) => a[1] - b[1])[0];
      const id = near && near[1] < 70 ? near[0].id : this.sel();
      if (id == null) return;
      this.sel.set(id);
      this.pathFor = id;
      this.mut((x) => (x.items.find((v) => v.id === id)!.path = []));
    } else if (s === 3) this.mut((x) => (x.impact = p));
  }
  move(e: PointerEvent) {
    if (this.drag) {
      const p = this.pt(e),
        dr = this.drag;
      this.mut((x) => {
        const o: any =
          dr.kind === 'v'
            ? x.items.find((v) => v.id === dr.id)
            : x.signs.find((v) => v.id === dr.id);
        o.x = p[0] - dr.dx;
        o.y = p[1] - dr.dy;
      });
    } else if (this.pathFor != null) {
      const p = this.pt(e),
        id = this.pathFor;
      const v = this.d().items.find((x) => x.id === id)!;
      const last = v.path[v.path.length - 1];
      if (!last || Math.hypot(last[0] - p[0], last[1] - p[1]) > 10)
        this.mut((x) => x.items.find((q) => q.id === id)!.path.push(p));
    }
  }
  up() {
    this.drag = null;
    if (this.pathFor != null) {
      const v = this.d().items.find((x) => x.id === this.pathFor)!;
      if (v.path.length < 2)
        this.mut((x) => (x.items.find((q) => q.id === this.pathFor)!.path = []));
    }
    this.pathFor = null;
  }
  addSign(k: string) {
    const n = this.d().signs.length;
    if (n >= 20) return;
    const g: DrawSign = {
      id: Date.now(),
      kind: k,
      x: 400 + (n % 5) * 30 - 60,
      y: 180 + Math.floor(n / 5) * 40,
      rot: 0,
      text: k === 'Text label' ? '' : undefined,
    };
    this.mut((x) => x.signs.push(g));
    this.sel.set(g.id);
    this.labelText = '';
  }
  setLabel() {
    const id = this.sel();
    if (this.labelText.trim())
      this.mut((x) => (x.signs.find((g) => g.id === id)!.text = this.labelText.trim()));
  }
  turn(deg: number) {
    const id = this.sel();
    this.mut((x) => {
      const o: any = x.items.find((v) => v.id === id) || x.signs.find((v) => v.id === id);
      if (o) o.rot = ((o.rot || 0) + deg + 360) % 360;
    });
  }
  delSign() {
    const id = this.sel();
    this.mut((x) => (x.signs = x.signs.filter((g) => g.id !== id)));
    this.sel.set(null);
  }
  clearPath() {
    const id = this.sel();
    this.mut((x) => (x.items.find((v) => v.id === id)!.path = []));
  }
  clearImpact() {
    this.mut((x) => (x.impact = null));
  }
  useAi() {
    const a = this.ai();
    if (!a) return;
    this.mut((x) => {
      x.items = x.items.map((v) => {
        const s = a.items.find((q) => q.label === v.label);
        return s ? { ...v, x: s.x, y: s.y, rot: s.rot, path: s.path } : v;
      });
      x.impact = a.impact;
    });
  }
  preview() {
    setTimeout(() => play('ed', this.d()));
  }
  back() {
    if (this.step() > 1) {
      this.step.update((s) => s - 1);
      this.sel.set(null);
    } else this.closed.emit();
  }
  next() {
    if (this.step() < 3) {
      this.step.update((s) => s + 1);
      this.sel.set(this.step() === 2 ? (this.d().items[0]?.id ?? null) : null);
    } else this.save();
  }
  save() {
    this.saved.emit(this.d());
  }
}
