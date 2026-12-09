import { AfterViewInit, Component, ElementRef, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'sc-signature-pad',
  templateUrl: './signature-pad.component.html',
  styleUrl: './signature-pad.component.scss',
})
export class SignaturePadComponent implements AfterViewInit {
  changed = output<boolean>();
  image = output<string>();

  initial = input<string>('');
  private c = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private ctx!: CanvasRenderingContext2D;
  private drawing = false;
  private has = false;
  ngAfterViewInit() {
    const cv = this.c().nativeElement,
      r = cv.getBoundingClientRect(),
      d = devicePixelRatio || 1;
    cv.width = r.width * d;
    cv.height = r.height * d;
    this.ctx = cv.getContext('2d')!;
    this.ctx.scale(d, d);
    this.ctx.lineWidth = 2.4;
    this.ctx.lineCap = 'round';
    this.ctx.strokeStyle = '#17222d';
    const init = this.initial();
    if (init) {
      const img = new Image();
      img.onload = () => {
        this.ctx.drawImage(img, 0, 0, r.width, r.height);
        this.has = true;
      };
      img.src = init;
    }
  }
  private pt(e: PointerEvent) {
    const r = this.c().nativeElement.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  down(e: PointerEvent) {
    this.drawing = true;
    const [x, y] = this.pt(e);
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  move(e: PointerEvent) {
    if (!this.drawing) return;
    const [x, y] = this.pt(e);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    if (!this.has) {
      this.has = true;
      this.changed.emit(true);
    }
  }
  up() {
    if (!this.drawing) return;
    this.drawing = false;
    if (this.has) this.image.emit(this.c().nativeElement.toDataURL('image/png'));
  }
  upload(ev: Event) {
    const input = ev.target as HTMLInputElement,
      f = input.files?.[0];
    input.value = '';
    if (!f || !f.type.startsWith('image/')) return;
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const cv = this.c().nativeElement,
          r = cv.getBoundingClientRect(),
          s = Math.min(r.width / img.width, r.height / img.height),
          w = img.width * s,
          h = img.height * s;
        this.ctx.clearRect(0, 0, r.width, r.height);
        this.ctx.drawImage(img, (r.width - w) / 2, (r.height - h) / 2, w, h);
        this.has = true;
        this.changed.emit(true);
        this.image.emit(cv.toDataURL('image/png'));
      };
      img.src = fr.result as string;
    };
    fr.readAsDataURL(f);
  }
  clear() {
    const cv = this.c().nativeElement;
    this.ctx.clearRect(0, 0, cv.width, cv.height);
    this.has = false;
    this.changed.emit(false);
    this.image.emit('');
  }
}
