import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { writeXlsx } from '../../core/xlsx-writer';
import { getCurrentSynoptiqueDraft, getSavedSynoptique, saveSynoptique } from './synoptique-library';
import { MaterialInput, ProcessStep, StepKind, SynoptiqueData } from './synoptique-model';

const starter: SynoptiqueData = {
  reference: 'ST010679/ST010680',
  designation: 'Capot Arrière DN15 Première Prise colorée PS1',
  formRef: 'FOR-MI-014',
  revision: '00',
  title: 'SYNOPTIQUE DE FABRICATION',
  revisionDate: '08/02/2024',
  elaboratedBy: 'Mohamed Firas Lahmer',
  verifiedBy: 'Bassem Ben Miled',
  validatedBy: 'Tarek Aziz Hadded',
  inputs: [
    { id: 'asa', label: 'ASA KIBILAC PW-997 S', reference: '2240982', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true },
    { id: 'etiq', label: 'Etiquette', reference: '2240982', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true },
    { id: 'kraft', label: 'Séparation intercalaire kraft', reference: '2262694', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true },
    { id: 'separation', label: 'Séparation double', reference: '2260922', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true },
    { id: 'bac', label: 'Bac vert', reference: 'EQUI313', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true },
    { id: 'palette', label: 'PALETTE 800×1200', reference: '2264002', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true }
  ],
  steps: [
    { id: 'prep', kind: 'OPERATION', label: 'Préparation matière', operationCode: 'OP1200', performerTag: 'OP', phase: 'Préparation', nok: false, document: 'FOR-PD-001' },
    { id: 'mount', kind: 'OPERATION', label: 'Montage moule', operationCode: 'OP1300', performerTag: 'OP', phase: 'Production', nok: false, document: 'FOR-PD-007' },
    { id: 'adjust', kind: 'OPERATION', label: 'Réglage machine', operationCode: 'OP1300', performerTag: 'OP', phase: 'Production', nok: false, document: 'FOR-PD-002' },
    { id: 'injection', kind: 'OPERATION', label: 'Injection', operationCode: 'OP1300', performerTag: 'OP', phase: 'Production', nok: true, document: 'FOR-MI-006' },
    { id: 'control', kind: 'CONTROL', label: 'Contrôle produit', operationCode: 'OP1300', performerTag: 'CQ', phase: 'Production', nok: true, document: 'FOR-CQ-028' },
    { id: 'packaging', kind: 'PACKAGING', label: 'Conditionnement', operationCode: 'OP1400', performerTag: 'OP', phase: 'Conditionnement', nok: false, document: 'FOR-PD-005' },
    { id: 'release', kind: 'RELEASE_CONTROL', label: 'Contrôle libératoire', operationCode: 'OP1500', performerTag: 'CQ', phase: 'Expédition', nok: true, document: 'FOR-CQ-002' },
    { id: 'stock', kind: 'FINAL_STOCK', label: 'Stock PF', operationCode: '', performerTag: '', phase: 'Expédition', nok: false, document: '' }
  ]
};

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="editor-page">
      <header class="page-header">
        <div><div class="eyebrow">DOCUMENTS · SYNOPTIQUE</div><h1>Synoptique de fabrication</h1><p>Construisez le flux depuis les données du formulaire.</p></div>
        <div class="actions"><button type="button" (click)="createPlan()" class="primary">Créer le plan de surveillance</button><button type="button" (click)="exportPdf()">Exporter PDF</button><button type="button" (click)="exportSvg()" class="secondary">Exporter SVG</button><button type="button" (click)="exportExcel()" class="secondary">Exporter Excel</button><button type="button" (click)="save()" class="primary">Enregistrer</button></div>
      </header>
      @if (loadError()) { <div class="save-error" role="alert">{{ loadError() }}</div> }
      @if (saveError()) { <div class="save-error" role="alert">{{ saveError() }}</div> }
      <div class="editor-grid">
        <aside class="stepper">
          <strong>CHAPITRES</strong>
          @for (section of sections; track section; let i = $index) {
            <button type="button" [class.active]="active() === i" (click)="active.set(i)">
              <span>{{ i + 1 }}</span><div>{{ section }}<small>{{ i === 0 ? 'En-tête' : i === 1 ? data().inputs.length + ' matières' : i === 2 ? data().steps.length + ' étapes' : i === 3 ? '20 étapes' : 'Live' }}</small></div>
            </button>
          }
        </aside>

        <section class="form-zone">
          @if (active() === 0) {
            <h2>En-tête du document</h2>
            <div class="form-grid">
              <label>Référence article<input [(ngModel)]="data().reference" (ngModelChange)="touch()" /></label>
              <label>Désignation<input [(ngModel)]="data().designation" (ngModelChange)="touch()" /></label>
              <label>Référence formulaire<input [(ngModel)]="data().formRef" (ngModelChange)="touch()" /></label>
              <label>Révision<input [(ngModel)]="data().revision" (ngModelChange)="touch()" /></label>
            </div>
            <h3>Signataires</h3>
            <div class="form-grid">
              <label>Élaboré par<input [(ngModel)]="data().elaboratedBy" (ngModelChange)="touch()" /></label>
              <label>Vérifié par<input [(ngModel)]="data().verifiedBy" (ngModelChange)="touch()" /></label>
              <label>Validé par<input [(ngModel)]="data().validatedBy" (ngModelChange)="touch()" /></label>
              <label>Date de révision<input [(ngModel)]="data().revisionDate" (ngModelChange)="touch()" /></label>
            </div>
          }

          @if (active() === 1) {
            <div class="section-title"><h2>Matières entrantes</h2><button type="button" (click)="addInput()">+ Ajouter</button></div>
            @for (input of data().inputs; track input.id; let i = $index) {
              <div class="card">
                <div class="card-title"><strong>M{{ i + 1 }}</strong><button type="button" class="remove" (click)="removeInput(input.id)" aria-label="Supprimer la matière">×</button></div>
                <div class="form-grid">
                  <label>Désignation<input [(ngModel)]="input.label" (ngModelChange)="touch()" /></label>
                  <label>Référence<input [(ngModel)]="input.reference" (ngModelChange)="touch()" /></label>
                  <label>Contrôle<input [(ngModel)]="input.controlForm" (ngModelChange)="touch()" /></label>
                  <label>Procédure NOK<input [(ngModel)]="input.procedure" (ngModelChange)="touch()" /></label>
                </div>
              </div>
            }
          }

          @if (active() === 2) {
            <div class="section-title"><h2>Étapes du processus</h2><button type="button" (click)="addStep()">+ Ajouter</button></div>
            @for (step of data().steps; track step.id; let i = $index) {
              <div class="step-card">
                <div class="step-number">{{ i + 1 }}</div>
                <div class="step-fields">
                  <select [(ngModel)]="step.kind" (ngModelChange)="touch()">
                    <option value="OPERATION">Opération</option><option value="CONTROL">Contrôle</option><option value="PACKAGING">Conditionnement</option><option value="RELEASE_CONTROL">Contrôle libératoire</option><option value="FINAL_STOCK">Stock final</option>
                  </select>
                  <input [(ngModel)]="step.label" (ngModelChange)="touch()" placeholder="Nom de l'étape" />
                  <input [(ngModel)]="step.operationCode" (ngModelChange)="step.operationCode = $event.toUpperCase(); touch()" placeholder="OP1300" />
                  <input [(ngModel)]="step.document" (ngModelChange)="touch()" placeholder="FOR-MI-006" />
                  <button type="button" class="move" (click)="moveStep(i, -1)" [disabled]="i === 0">↑</button>
                  <button type="button" class="move" (click)="moveStep(i, 1)" [disabled]="i === data().steps.length - 1">↓</button>
                  <button type="button" class="remove" (click)="removeStep(step.id)">×</button>
                </div>
              </div>
            }
          }

          @if (active() === 3) {
            <h2>Catalogue des étapes</h2>
            <p class="hint">Sélectionnez une étape pour l'ajouter au processus.</p>
            <div class="catalogue">
              @for (item of catalogue; track item.number) {
                <button type="button" (click)="addCatalogueItem(item)">
                  <strong>{{ item.number }}.0</strong><span>{{ item.label }}</span><b>+</b>
                </button>
              }
            </div>
          }

          @if (active() === 4) {
            <h2>Aperçu du document</h2>
            <div class="preview-full" [innerHTML]="scene()"></div>
          }
        </section>

        <aside class="preview">
          <header><strong>Aperçu en direct</strong><span class="live">●</span></header>
          <div class="canvas" [innerHTML]="scene()"></div>
          <div class="shape-legend" aria-label="Légende des formes">
            <div><svg viewBox="0 0 60 34"><path d="M14 5H56L48 29H6Z" fill="#9ebce8" stroke="#333"/></svg><span>Matière entrante</span></div>
            <div><svg viewBox="0 0 60 34"><polygon points="30,2 58,17 30,32 2,17" fill="#ffd966" stroke="#333"/></svg><span>Contrôle</span></div>
            <div><svg viewBox="0 0 60 34"><polygon points="8,3 52,3 30,32" fill="#70ad47" stroke="#333"/></svg><span>Stock</span></div>
            <div><svg viewBox="0 0 60 34"><path d="M8 3H44V22H35L23 31H8Z" fill="#ffffcc" stroke="#333"/></svg><span>Document</span></div>
            <div><svg viewBox="0 0 60 34"><rect x="5" y="7" width="50" height="20" fill="#00b0f0" stroke="#333"/></svg><span>Opération</span></div>
            <div><svg viewBox="0 0 60 34"><rect x="5" y="11" width="50" height="20" fill="#00b0f0" stroke="#333"/><polygon points="30,1 52,12 30,23 8,12" fill="#ffd966" stroke="#333"/></svg><span>Opération avec contrôle</span></div>
          </div>
        </aside>
      </div>
      <footer class="action-bar"><span [class.dirty]="dirty()">● {{ dirty() ? 'Modifications non enregistrées' : 'Enregistré à ' + savedTime }}</span><div><button type="button" (click)="save()">Enregistrer</button></div></footer>
    </div>
  `,
  styles: [`
    .editor-page{max-height:calc(100vh - 104px)}.save-error{padding:10px 12px;border:1px solid var(--danger);border-radius:7px;color:var(--danger);font-size:12px;margin:0 0 10px;background:var(--surface-raised)}
    .page-header{height:72px;display:flex;justify-content:space-between;align-items:start}.eyebrow{font-size:10px;color:var(--brand);font-weight:700}.page-header h1{font-size:24px;margin:5px 0}.page-header p{color:var(--text-muted);margin:0}.actions{display:flex;gap:8px}.actions button,.actions a,.action-bar button{height:36px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);padding:0 12px;display:inline-flex;align-items:center;text-decoration:none;color:var(--text);font-size:12px}.actions .primary{background:var(--brand);color:white;border-color:var(--brand)}.actions .secondary{color:var(--brand)}
    .editor-grid{height:calc(100vh - 212px);display:grid;grid-template-columns:220px minmax(360px,1fr) minmax(330px,38%);border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);overflow:hidden}.stepper{border-right:1px solid var(--border);padding:16px 10px}.stepper>strong{font-size:9px;color:var(--text-muted);padding:6px 10px}.stepper button{width:100%;height:58px;border:0;border-radius:6px;background:transparent;display:flex;align-items:center;gap:10px;text-align:left;color:var(--text);margin:3px 0}.stepper button.active{background:var(--brand-subtle);color:var(--brand)}.stepper button>span{width:28px;height:28px;border:1px solid var(--border);border-radius:50%;display:grid;place-items:center;font-size:10px}.stepper button div{font-size:12px;font-weight:600}.stepper button small{display:block;font-size:9px;color:var(--text-muted);margin-top:4px}
    .form-zone{overflow:auto;padding:20px}.form-zone h2{font-size:17px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.form-grid label{display:grid;gap:7px;font-size:11px;font-weight:600}.form-grid input,.step-fields input,.step-fields select{height:38px;border:1px solid var(--border);border-radius:6px;padding:0 10px;background:var(--surface-raised);color:var(--text)}.form-grid input{width:100%}.form-zone h3{font-size:13px;margin-top:20px}.section-title{display:flex;justify-content:space-between;align-items:center}.section-title button{height:34px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--brand)}
    .card,.step-card{border:1px solid var(--border);border-radius:7px;padding:12px;margin-bottom:8px}.card-title{display:flex;justify-content:space-between;margin-bottom:8px}.remove,.move{width:28px;height:28px;border:1px solid var(--border);border-radius:5px;background:var(--surface-raised);color:var(--text)}.remove{color:var(--danger)}.step-card{display:flex;gap:10px}.step-number{width:28px;height:28px;border-radius:50%;background:var(--brand-subtle);color:var(--brand);display:grid;place-items:center;font-size:11px;flex:none}.step-fields{display:grid;grid-template-columns:140px 1fr 100px 120px 28px 28px 28px;gap:6px;flex:1}.move:disabled{opacity:.35}
    .catalogue{display:grid;grid-template-columns:1fr 1fr;gap:8px}.catalogue button{min-height:52px;border:1px solid var(--border);border-radius:7px;background:var(--surface-raised);color:var(--text);display:grid;grid-template-columns:52px 1fr 24px;text-align:left;align-items:center;padding:8px}.catalogue strong{color:var(--brand)}.catalogue b{font-size:18px;text-align:center}.hint{color:var(--text-muted);font-size:11px}
    .preview{border-left:1px solid var(--border);display:grid;grid-template-rows:48px minmax(180px,1fr) auto}.preview header{display:flex;align-items:center;justify-content:space-between;padding:0 12px;border-bottom:1px solid var(--border)}.live{color:var(--success)}.canvas{padding:10px;overflow:auto;background:var(--neutral-50)}.canvas svg,.preview-full svg{display:block;width:100%;height:auto;background:white}.preview-full{overflow:auto;border:1px solid var(--border);background:var(--neutral-50);padding:12px}.shape-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;padding:10px;border-top:1px solid var(--border)}.shape-legend div{display:flex;align-items:center;gap:6px;font-size:9px;color:var(--text-muted)}.shape-legend svg{width:38px;height:24px;flex:none}.action-bar{height:56px;display:flex;align-items:center;justify-content:space-between}.action-bar span{font-size:10px;color:var(--success)}.action-bar span.dirty{color:var(--warning)}
    @media(max-width:1024px){.editor-grid{grid-template-columns:210px 1fr}.preview{display:none}}@media(max-width:760px){.editor-grid{display:block;overflow:auto}.stepper{display:none}.preview{display:none}.form-zone{min-height:480px}.step-fields{grid-template-columns:1fr 1fr}.catalogue{grid-template-columns:1fr}.form-grid{grid-template-columns:1fr}}
  `]
})
export class Editor {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly active = signal(0);
  readonly dirty = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly sections = ['En-tête', 'Matières entrantes', 'Processus', 'Catalogue', 'Aperçu'];
  readonly recordId = signal(
    this.route.snapshot.paramMap.get('id') === 'nouveau'
      ? ''
      : this.route.snapshot.paramMap.get('id') || ''
  );
  readonly data = signal<SynoptiqueData>(this.load());
  readonly scene = computed(() => this.buildSvg(this.data()));
  savedTime = this.loadSavedTime();

  readonly catalogue = [
    { number: 1, label: 'CONTRÔLE RECEPTION MATIERE', kind: 'CONTROL' as StepKind },
    { number: 2, label: 'STOCKAGE Matière', kind: 'FINAL_STOCK' as StepKind },
    { number: 3, label: 'APPROVISIONNEMENT MATIERE', kind: 'OPERATION' as StepKind },
    { number: 4, label: 'PREPARATION MATIERE', kind: 'OPERATION' as StepKind },
    { number: 5, label: 'DEMARRAGE INJECTION', kind: 'OPERATION' as StepKind },
    { number: 6, label: 'INJECTION', kind: 'OPERATION' as StepKind },
    { number: 7, label: 'ASSEMBLAGE', kind: 'OPERATION' as StepKind },
    { number: 8, label: 'CONTROLE PRODUIT SEMI FINI', kind: 'CONTROL' as StepKind },
    { number: 9, label: 'CONTRÔLE RECEPTION PF', kind: 'CONTROL' as StepKind },
    { number: 10, label: 'CONDITIONNEMENT', kind: 'PACKAGING' as StepKind },
    { number: 11, label: 'FLUX', kind: 'OPERATION' as StepKind },
    { number: 12, label: 'STOCKAGE PSF', kind: 'FINAL_STOCK' as StepKind },
    { number: 13, label: 'EXPEDITION PSF', kind: 'OPERATION' as StepKind },
    { number: 14, label: 'SOUS TRAITANCE', kind: 'OPERATION' as StepKind },
    { number: 15, label: 'ANALYSE DU BESOIN', kind: 'CONTROL' as StepKind },
    { number: 16, label: 'STOCKAGE PF', kind: 'FINAL_STOCK' as StepKind },
    { number: 17, label: 'EXPEDITION PF', kind: 'OPERATION' as StepKind },
    { number: 18, label: 'TAMPOGRAPHIE', kind: 'OPERATION' as StepKind },
    { number: 19, label: 'RETOUCHE', kind: 'OPERATION' as StepKind },
    { number: 20, label: 'Mur Qualité / contrôle libératoire', kind: 'RELEASE_CONTROL' as StepKind }
  ];

  touch(): void {
    this.dirty.set(true);
    this.saveError.set('');
  }

  save(): void {
    try {
      const saved = saveSynoptique(this.data(), this.recordId() || undefined);
      this.recordId.set(saved.id);
      const now = new Date();
      this.savedTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      this.dirty.set(false);
      this.saveError.set('');
      if (this.route.snapshot.paramMap.get('id') === 'nouveau') {
        void this.router.navigate(['/synoptiques', saved.id], { replaceUrl: true });
      }
    } catch (error) {
      this.saveError.set(error instanceof Error ? error.message : 'Impossible d’enregistrer ce synoptique dans ce navigateur.');
    }
  }

  async createPlan(): Promise<void> {
    try {
      const saved = saveSynoptique(this.data(), this.recordId() || undefined);
      this.recordId.set(saved.id);
      this.savedTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      this.dirty.set(false);
      this.saveError.set('');
      const navigated = await this.router.navigate(['/plans-surveillance', 'nouveau'], {
        queryParams: { source: 'diagramme' },
        state: { synoptiqueData: this.data(), synoptiqueId: saved.id }
      });
      if (!navigated) this.saveError.set('Synoptique enregistré, mais la page de création du plan n’a pas pu être ouverte.');
    } catch (error) {
      this.saveError.set(error instanceof Error ? error.message : 'Impossible de préparer le plan de surveillance.');
    }
  }

  addInput(): void {
    this.data.update(d => ({ ...d, inputs: [...d.inputs, { id: crypto.randomUUID(), label: 'Nouvelle matière', reference: '', controlForm: 'FOR-CQ-004', procedure: 'PR0 002', withStock: true }] }));
    this.touch();
  }

  removeInput(id: string): void {
    this.data.update(d => ({ ...d, inputs: d.inputs.filter(x => x.id !== id) }));
    this.touch();
  }

  addStep(): void {
    this.data.update(d => ({ ...d, steps: [...d.steps, { id: crypto.randomUUID(), kind: 'OPERATION', label: 'Nouvelle opération', operationCode: 'OP0000', performerTag: 'OP', phase: 'Production', nok: false, document: '' }] }));
    this.touch();
  }

  removeStep(id: string): void {
    this.data.update(d => ({ ...d, steps: d.steps.filter(x => x.id !== id) }));
    this.touch();
  }

  moveStep(index: number, delta: number): void {
    this.data.update(d => {
      const target = index + delta;
      if (target < 0 || target >= d.steps.length) return d;
      const steps = [...d.steps];
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...d, steps };
    });
    this.touch();
  }

  addCatalogueItem(item: { number: number; label: string; kind: StepKind }): void {
    this.data.update(d => ({ ...d, steps: [...d.steps, { id: crypto.randomUUID(), kind: item.kind, label: item.label, operationCode: `OP${String(item.number).padStart(4, '0')}`, performerTag: item.kind === 'CONTROL' || item.kind === 'RELEASE_CONTROL' ? 'CQ' : 'OP', phase: 'Production', nok: item.kind === 'CONTROL' || item.kind === 'RELEASE_CONTROL', document: item.kind === 'CONTROL' ? 'FOR-CQ-028' : '' }] }));
    this.touch();
  }

  exportSvg(): void {
    this.save();
    this.download(new Blob([this.scene()], { type: 'image/svg+xml;charset=utf-8' }), `Synoptique_${this.slug()}.svg`);
  }

  exportPdf(): void {
    this.save();
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>Synoptique</title><style>body{margin:10mm;font-family:Arial}svg{width:100%;height:auto}@page{size:A4 portrait;margin:10mm}</style></head><body>${this.scene()}</body></html>`);
    win.document.close();
    win.onload = () => win.print();
  }

  exportExcel(): void {
    this.save();
    const d = this.data();
    const blob = new Blob([writeXlsx(d) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    this.download(blob, `Synoptique_${this.slug()}.xlsx`);
  }

  private load(): SynoptiqueData {
    try {
      const id = this.recordId();
      if (id && id !== 'nouveau') {
        const saved = getSavedSynoptique(id);
        if (!saved) {
          this.loadError.set('Ce synoptique n’est pas enregistré dans ce navigateur. Ouvrez un synoptique enregistré ou créez-en un nouveau.');
          return starter;
        }
        return saved.data;
      }
      const draft = getCurrentSynoptiqueDraft();
      if (draft) return draft;
      return starter;
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : 'Impossible de charger ce synoptique.');
      return starter;
    }
  }

  private loadSavedTime(): string {
    try { return localStorage.getItem('amdecia-synoptique-saved-time') || '12:02'; } catch { return '12:02'; }
  }

  private slug(): string {
    return this.data().designation.trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'Sans_designation';
  }

  private download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private escape(value: string): string {
    return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character] || character));
  }

  private wrap(value: string, max = 20): string[] {
    const words = value.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > max && line) { lines.push(line); line = word; }
      else line = (line + ' ' + word).trim();
    }
    if (line) lines.push(line);
    return lines;
  }

  private buildSvg(d: SynoptiqueData): string {
    const width = 1200;
    const left = 165;
    const top = 34;
    const stepGap = 112;
    const height = top + 520 + Math.max(1, d.steps.length) * stepGap + 80;
    const text = (value: string, x: number, y: number, max = 20, size = 12, bold = false, anchor = 'middle') =>
      this.wrap(value, max).map((line, i) => `<text x="${x}" y="${y + i * (size + 3)}" text-anchor="${anchor}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" ${bold ? 'font-weight="700"' : ''} fill="#111">${this.escape(line)}</text>`).join('');
    const documentShape = (x: number, y: number, lines: string[], code = '') => {
      let out = '';
      for (let layer = 2; layer >= 0; layer--) {
        const px = x + layer * 7, py = y - layer * 6;
        out += `<path d="M${px} ${py}h118v86l-21 18H${px}v-104z" fill="#ffffcc" stroke="#111" stroke-width="1.2"/>`;
        if (layer === 0) {
          lines.slice(0, 4).forEach((line, i) => { out += text(line, px + 8, py + 16 + i * 15, 16, 10, false, 'start'); });
          if (code) out += text(code, px + 8, py + 78, 16, 9, true, 'start');
        }
      }
      return out;
    };
    const incoming = (cx: number, y: number, label: string, reference: string) =>
      `<path d="M${cx - 64} ${y}h128l-22 92h-128z" fill="#9ebce8" stroke="#111" stroke-width="1.2"/>${text(label, cx, y + 38, 17, 11, true)}${reference ? text(reference, cx, y + 58, 17, 10) : ''}`;
    const control = (cx: number, cy: number, label: string) =>
      `<polygon points="${cx},${cy - 42} ${cx + 62},${cy} ${cx},${cy + 42} ${cx - 62},${cy}" fill="#ffd966" stroke="#111" stroke-width="1.4"/>${text(label, cx, cy + 4, 14, 11, true)}`;
    const stock = (cx: number, cy: number, label: string) =>
      `<polygon points="${cx - 58},${cy - 36} ${cx + 58},${cy - 36} ${cx},${cy + 58}" fill="#70ad47" stroke="#111" stroke-width="1.4"/>${text(label, cx, cy + 20, 12, 11, true)}`;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto"><path d="M0 0L0 7L7 3.5z" fill="#111"/></marker></defs><rect width="${width}" height="${height}" fill="#fff"/><rect x="5" y="5" width="${width - 10}" height="${height - 10}" fill="#dceaf7" stroke="#111" stroke-width="1.5"/><rect x="${left}" y="${top}" width="${width - left - 5}" height="${height - top - 20}" fill="#dceaf7"/><rect x="${left}" y="${top + 300}" width="${width - left - 5}" height="185" fill="#e7e6e6"/><rect x="5" y="${top}" width="${left - 5}" height="${height - top - 55}" fill="#dceaf7"/><path d="M${left} ${top}V${height - 45}" stroke="#111" stroke-width="1.5"/><rect x="5" y="${height - 45}" width="${width - 10}" height="30" fill="#99ccff" stroke="#111"/>`;
    svg += text(d.title, 390, 24, 28, 16, true);
    svg += text(d.reference, 320, 48, 24, 11, false, 'start');
    svg += text(d.designation, 520, 48, 38, 11, false, 'start');
    svg += text(`${d.formRef} · Rév. ${d.revision}`, width - 16, 48, 22, 11, false, 'end');

    const count = Math.max(1, d.inputs.length);
    const pitch = (width - left - 110) / count;
    const matY = top + 205;
    d.inputs.forEach((input, i) => {
      const cx = left + 58 + pitch * (i + 0.5);
      svg += documentShape(cx - 56, top + 76, [input.label], input.controlForm);
      svg += incoming(cx, matY, input.label, input.reference);
      svg += `<path d="M${cx} ${matY + 92}V${top + 292}" stroke="#111" stroke-width="1.4" marker-end="url(#arrow)"/>`;
      svg += control(cx, top + 330, 'Contrôle');
      svg += text(input.controlForm, cx, top + 338, 14, 9, true);
      svg += `<path d="M${cx} ${top + 372}V${top + 452}" stroke="#111" stroke-width="1.4" marker-end="url(#arrow)"/>`;
      svg += stock(cx, top + 480, input.withStock ? 'Stock' : '');
    });

    const spineX = left + 245;
    const processY = top + 520;
    if (d.inputs.length) {
      const firstX = left + 58 + pitch * 0.5;
      svg += `<path d="M${firstX} ${top + 538}V${processY - 24}H${spineX}" fill="none" stroke="#111" stroke-width="2" marker-end="url(#arrow)"/>`;
    }

    d.steps.forEach((step, i) => {
      const cy = processY + i * stepGap + 40;
      if (i > 0) svg += `<path d="M${spineX} ${cy - stepGap + 48}V${cy - 36}" stroke="#111" stroke-width="1.7" marker-end="url(#arrow)"/>`;

      if (step.kind === 'FINAL_STOCK') {
        svg += stock(spineX, cy - 20, 'Stock');
        svg += text('PF', spineX + 70, cy + 35, 8, 25, true);
      } else if (step.kind === 'PACKAGING') {
        svg += `<rect x="${spineX - 90}" y="${cy - 42}" width="180" height="84" fill="#00b0f0" stroke="#111" stroke-width="1.5"/>`;
        svg += text(step.label, spineX, cy - 10, 20, 13, true);
        svg += text('Bac client', spineX, cy + 12, 20, 11);
      } else if (step.kind === 'CONTROL' || step.kind === 'RELEASE_CONTROL') {
        svg += control(spineX, cy, step.label);
        svg += `<path d="M${spineX} ${cy + 42}V${cy + 64}" stroke="#111" stroke-width="1.5" marker-end="url(#arrow)"/><text x="${spineX + 34}" y="${cy + 60}" font-size="12" font-weight="700">OK</text>`;
      } else {
        svg += `<rect x="${spineX - 90}" y="${cy - 34}" width="180" height="68" fill="#00b0f0" stroke="#111" stroke-width="1.5"/>${text(step.label, spineX, cy + 5, 22, 13, true)}`;
      }

      svg += `<rect x="20" y="${cy - 16}" width="105" height="32" fill="#fff" stroke="#bcbcbc"/>${text(step.operationCode || step.performerTag, 72, cy + 5, 16, 11, true)}`;
      svg += documentShape(spineX + 115, cy - 38, [step.document || 'Dossier Fab'], step.document);

      if (step.nok) {
        svg += `<path d="M${spineX - 90} ${cy}H${left + 74}" stroke="#111" stroke-width="1.8" marker-end="url(#arrow)"/>`;
        svg += text('NOK', spineX - 154, cy - 8, 8, 17, true);
        svg += `<polygon points="${left + 74},${cy - 44} ${left + 118},${cy - 44} ${left + 145},${cy} ${left + 118},${cy + 44} ${left + 74},${cy + 44} ${left + 47},${cy}" fill="#ff0000" stroke="#111" stroke-width="1.5"/>`;
        svg += text('Rebuts isolés', left + 96, cy - 4, 9, 12, true);
      }
    });

    svg += `<text x="16" y="${height - 24}" font-family="Arial" font-size="11">${this.escape(d.formRef)} · Révision ${this.escape(d.revision)} · Élaboré par ${this.escape(d.elaboratedBy)} · Vérifié par ${this.escape(d.verifiedBy)} · Validé par ${this.escape(d.validatedBy)}</text></svg>`;
    return svg;
  }
}
