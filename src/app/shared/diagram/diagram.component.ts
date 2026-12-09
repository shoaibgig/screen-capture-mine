import { Component, computed, input, signal } from '@angular/core';
import { Drawing } from '../../core/models';
import { drawingSvg, play } from '../scene';
import { SafeHtmlPipe } from '../safe-html.pipe';

let uid = 0;
/** Read-only accident diagram with a Play button that replays the vehicles along their paths. */
@Component({
  selector: 'sc-diagram',
  imports: [SafeHtmlPipe],
  templateUrl: './diagram.component.html',
  styleUrl: './diagram.component.scss',
})
export class DiagramComponent {
  drawing = input.required<Drawing>();
  roadName = input('');
  cross = input('');
  label = input('AI generated from the answers');
  private id = 'dg' + ++uid;
  readonly playing = signal(false);
  readonly played = signal(false);
  readonly svg = computed(() =>
    drawingSvg(this.id, this.drawing(), this.roadName(), this.cross(), { final: true }),
  );
  replay() {
    const D = this.drawing();
    this.playing.set(true);
    const ok = play(this.id, D, () => {
      this.playing.set(false);
      this.played.set(true);
    });
    if (!ok) this.playing.set(false);
  }
}
