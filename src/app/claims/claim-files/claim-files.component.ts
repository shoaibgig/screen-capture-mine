import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../../core/auth';
import { FileNode } from '../../core/models';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { dmy, todayIso } from '../../core/util';

@Component({
  selector: 'sc-claim-files',
  imports: [FormsModule],
  templateUrl: './claim-files.component.html',
  styleUrl: './claim-files.component.scss',
})
export class ClaimFilesComponent {
  id = input.required<string>();
  private store = inject(Store);
  readonly toast = inject(Toast);
  private auth = inject(Auth);
  readonly path = signal<string[]>([]);
  q = '';
  readonly dialog = signal<{ kind: 'new' | 'rename' | 'delete'; it?: FileNode } | null>(null);
  name = '';
  nameErr = '';
  readonly c = computed(() => this.store.claim(this.id())!);
  readonly folders = computed(() => this.c().files.filter((f) => f.folder));
  private node(files: FileNode[], p: string[]): FileNode[] {
    let cur = files;
    for (const s of p) cur = cur.find((f) => f.name === s)?.children || [];
    return cur;
  }
  ro() {
    return this.path()[0] === 'SceneCapture';
  }
  items() {
    return this.node(this.c().files, this.path())
      .filter((f) => !this.q || f.name.toLowerCase().includes(this.q.toLowerCase()))
      .sort((a, b) => +b.folder - +a.folder || a.name.localeCompare(b.name));
  }
  private mut(fn: (list: FileNode[]) => void) {
    const p = this.path();
    this.store.mut((st) => {
      const c = st.claims.find((x) => x.id === this.id())!;
      fn(this.node(c.files, p));
    });
  }
  newFolder() {
    this.name = '';
    this.nameErr = '';
    this.dialog.set({ kind: 'new' });
  }
  private add(files: FileList | null | undefined) {
    if (!files?.length) return;
    const list = Array.from(files);
    const big = list.filter((f) => f.size > 25 * 1048576);
    const okf = list.filter((f) => f.size <= 25 * 1048576);
    this.mut((l) =>
      okf.forEach((f) => {
        const i = l.findIndex((x) => x.name === f.name);
        const n: FileNode = {
          name: f.name,
          folder: false,
          size: (f.size / 1048576).toFixed(1) + ' MB',
          date: dmy(todayIso()),
          by: this.auth.name(),
        };
        i > -1 ? l.splice(i, 1, n) : l.push(n);
      }),
    );
    this.toast.show(
      `${okf.length} file${okf.length === 1 ? '' : 's'} uploaded${big.length ? `; ${big.length} over 25 MB skipped` : ''}.`,
      big.length ? 'info' : 'ok',
    );
  }
  upload(e: Event) {
    this.add((e.target as HTMLInputElement).files);
    (e.target as HTMLInputElement).value = '';
  }
  dropFiles(e: DragEvent) {
    e.preventDefault();
    if (this.ro()) {
      this.toast.show('You can’t add files to the SceneCapture folder.', 'err');
      return;
    }
    this.add(e.dataTransfer?.files);
  }
  rename(it: FileNode) {
    this.name = it.name;
    this.nameErr = '';
    this.dialog.set({ kind: 'rename', it });
  }
  del(it: FileNode) {
    this.dialog.set({ kind: 'delete', it });
  }
  closeDialog() {
    this.dialog.set(null);
  }
  /** Validates and applies the open new-folder / rename dialog. */
  saveName() {
    const d = this.dialog()!;
    const n = this.name.trim();
    if (!n) {
      this.nameErr = 'Enter a name.';
      return;
    }
    if (/[\\/:*?"<>|]/.test(n)) {
      this.nameErr = 'A name can’t contain any of: \\ / : * ? " < > |';
      return;
    }
    if (d.kind === 'rename' && n === d.it!.name) {
      this.closeDialog();
      return;
    }
    if (this.items().some((f) => f.name.toLowerCase() === n.toLowerCase() && f !== d.it)) {
      this.nameErr = 'A file or folder with that name already exists here.';
      return;
    }
    if (d.kind === 'new') {
      this.mut((l) =>
        l.push({
          name: n,
          folder: true,
          date: dmy(todayIso()),
          by: this.auth.name(),
          children: [],
        }),
      );
      this.toast.show('Folder created.');
    } else {
      this.mut((l) => {
        l.find((x) => x.name === d.it!.name)!.name = n;
      });
      this.toast.show('Renamed.');
    }
    this.closeDialog();
  }
  confirmDelete() {
    const it = this.dialog()!.it!;
    this.mut((l) =>
      l.splice(
        l.findIndex((x) => x.name === it.name),
        1,
      ),
    );
    this.closeDialog();
    this.toast.show('Deleted.', 'info');
  }
}
