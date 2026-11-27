import { AfterViewInit, Component, ElementRef, output, viewChild } from '@angular/core';
/** Simple signature pad: draw with mouse, pen or finger. Emits whether anything has been drawn. */
@Component({
  selector: 'sc-signature-pad',
  templateUrl: './signature-pad.component.html',
  styleUrl: './signature-pad.component.scss',
})
export class SignaturePadComponent implements AfterViewInit {
  changed = output<boolean>();
  private c = viewChild.required<ElementRef<HTMLCanvasElement>>('c'); private ctx!: CanvasRenderingContext2D; private drawing = false; private has = false;
  ngAfterViewInit() { const cv = this.c().nativeElement, r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; this.ctx = cv.getContext('2d')!; this.ctx.scale(d, d); this.ctx.lineWidth = 2.4; this.ctx.lineCap = 'round'; this.ctx.strokeStyle = '#17222d'; }
  private pt(e: PointerEvent) { const r = this.c().nativeElement.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e: PointerEvent) { this.drawing = true; const [x, y] = this.pt(e); this.ctx.beginPath(); this.ctx.moveTo(x, y); (e.target as HTMLElement).setPointerCapture(e.pointerId); }
  move(e: PointerEvent) { if (!this.drawing) return; const [x, y] = this.pt(e); this.ctx.lineTo(x, y); this.ctx.stroke(); if (!this.has) { this.has = true; this.changed.emit(true); } }
  up() { this.drawing = false; }
  clear() { const cv = this.c().nativeElement; this.ctx.clearRect(0, 0, cv.width, cv.height); this.has = false; this.changed.emit(false); }
}
