import { Component, OnInit, computed, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiBaseUrl } from '../../core/auth/auth-api';
import { getSelectableSynoptiques, SavedSynoptique } from '../synoptiques/synoptique-library';

interface SurveillancePlanSummary {
  id: string;
  planNumber: string;
  formReference: string;
  articleReference: string;
  articleDesignation: string;
  revision: string;
  updatedBy: string;
  updatedAt: string;
  rows: unknown[];
}

@Component({
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <div class="eyebrow">PHASE 2 · MAÎTRISE DU PROCESSUS</div>
          <h1>Plans de surveillance</h1>
          <p>Choisissez un synoptique pour préremplir les champs disponibles.</p>
        </div>
      </header>

      <section class="source-picker" id="source-selection">
        <div class="source-intro">
          <div class="eyebrow">ÉTAPE 1 · CHOISIR UN SYNOPTIQUE</div>
          <h2>Quel synoptique souhaitez-vous transformer ?</h2>
          <p>Les opérations, matières, codes et documents disponibles seront préremplis. Vous pourrez compléter les autres colonnes dans le plan Excel.</p>
        </div>
        @if (sourceError()) { <div class="error" role="alert">{{ sourceError() }}</div> }
        @if (synoptiques().length) {
          <div class="source-controls">
            <label for="synoptique-choice">Synoptique enregistré</label>
            <select id="synoptique-choice" [ngModel]="selectedSynoptiqueId()" (ngModelChange)="selectedSynoptiqueId.set($event)">
              <option value="">Choisir un synoptique…</option>
              @for (synoptique of synoptiques(); track synoptique.id) {
                <option [value]="synoptique.id">
                  {{ synoptique.data.reference }} · {{ synoptique.data.designation }} · Rev. {{ synoptique.data.revision }}{{ synoptique.isDraft ? ' · Brouillon actuel' : '' }}
                </option>
              }
            </select>
            <button type="button" class="button primary" (click)="createSelectedPlan()" [disabled]="!selectedSynoptique()">Générer le plan</button>
          </div>
          @if (selectedSynoptique(); as selected) {
            <div class="source-detail">
              <strong>{{ selected.data.reference }} · {{ selected.data.designation }}</strong>
              <span>{{ selected.data.inputs.length }} matière{{ selected.data.inputs.length === 1 ? '' : 's' }} · {{ selected.data.steps.length }} étape{{ selected.data.steps.length === 1 ? '' : 's' }} · Révision {{ selected.data.revision }}</span>
            </div>
          }
        } @else {
          <div class="source-empty">
            <span>Aucun synoptique enregistré dans ce navigateur.</span>
            <a routerLink="/synoptiques/nouveau">Créer ou enregistrer un synoptique →</a>
          </div>
        }
        <a class="button secondary blank-plan" routerLink="/plans-surveillance/nouveau" [queryParams]="{ modele: 'vide' }">Créer un plan vierge</a>
      </section>

      <div class="section-heading"><div><h2>Vos plans</h2><p>{{ plans().length }} plan{{ plans().length === 1 ? '' : 's' }} dans votre organisation</p></div></div>
      @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
      @if (loading()) {
        <div class="empty">Chargement de vos plans…</div>
      } @else if (plans().length) {
        <section class="plan-list">
          @for (plan of plans(); track plan.id) {
            <a class="plan-card" [routerLink]="['/plans-surveillance', plan.id]">
              <span class="doc-mark">P</span>
              <span class="plan-identity"><strong>{{ plan.planNumber || 'Plan sans numéro' }}</strong><small>{{ plan.articleReference || 'Référence à compléter' }} · {{ plan.articleDesignation || 'Désignation à compléter' }}</small></span>
              <span class="plan-revision"><small>RÉVISION</small><strong>{{ plan.revision }}</strong></span>
              <span class="plan-lines"><strong>{{ plan.rows.length }}</strong><small>lignes de contrôle</small></span>
              <span class="plan-updated"><small>Modifié par {{ plan.updatedBy }}</small><span>{{ plan.updatedAt | date:'dd/MM/yyyy · HH:mm' }}</span></span>
              <span class="open-arrow" aria-hidden="true">→</span>
            </a>
          }
        </section>
      } @else {
        <section class="empty-state">
          <div class="empty-icon">P</div>
          <h2>Votre premier plan commence ici</h2>
          <p>Sélectionnez un synoptique ci-dessus. Ses matières et étapes apparaîtront dans le plan, regroupées par phase et prêtes à compléter.</p>
        </section>
      }
    </div>
  `,
  styles: [`
    :host{display:block}.page{max-width:1500px;margin:auto}.page-header{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:20px}.eyebrow{font-size:10px;color:var(--brand);font-weight:750;letter-spacing:.13em}.page-header h1{margin:7px 0}.page-header p,.section-heading p{color:var(--text-muted);margin:0;font-size:13px}.button{min-height:40px;padding:0 15px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;gap:12px;text-decoration:none;font-size:12px;font-weight:650;white-space:nowrap;cursor:pointer}.button.primary{color:white;background:var(--brand);border:1px solid var(--brand)}.button.primary:hover:not(:disabled){background:var(--brand-hover)}.button.primary:disabled{opacity:.55;cursor:not-allowed}.button.secondary{color:var(--text);background:var(--surface-raised);border:1px solid var(--border)}.source-picker{display:grid;grid-template-columns:minmax(0,1fr);gap:13px;border:1px solid #bee2dc;border-radius:12px;background:linear-gradient(110deg,var(--brand-subtle),var(--surface-raised) 85%);padding:20px 22px;margin-bottom:30px}.source-intro h2{font-size:17px;margin:6px 0}.source-intro p{max-width:800px;font-size:12px;line-height:1.6;color:var(--text-muted);margin:0}.source-controls{display:grid;grid-template-columns:160px minmax(0,1fr) auto;align-items:center;gap:10px}.source-controls label{font-size:12px;font-weight:650}.source-controls select{height:42px;min-width:0;border:1px solid var(--border);border-radius:7px;padding:0 10px;background:var(--surface-raised);color:var(--text);font:inherit}.source-detail{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--border);border-radius:7px;background:var(--surface-raised);font-size:12px}.source-detail span{color:var(--text-muted);font-size:11px}.source-empty{display:flex;align-items:center;justify-content:space-between;gap:12px;color:var(--text-muted);font-size:12px}.source-empty a{color:var(--brand);font-weight:650;text-decoration:none}.blank-plan{justify-self:end}.section-heading{display:flex;justify-content:space-between;align-items:end;margin-bottom:12px}.section-heading h2{font-size:17px;margin:0 0 4px}.section-heading p{font-size:11px}.plan-list{display:grid;gap:9px}.plan-card{min-height:76px;display:flex;align-items:center;gap:15px;padding:12px 16px;border:1px solid var(--border);border-radius:9px;background:var(--surface-raised);color:var(--text);text-decoration:none;transition:border-color .15s,transform .15s}.plan-card:hover{border-color:var(--brand);transform:translateY(-1px)}.doc-mark,.empty-icon{width:40px;height:40px;flex:none;border-radius:9px;background:var(--brand-subtle);color:var(--brand);display:grid;place-items:center;font-weight:750}.plan-identity{flex:1;min-width:0}.plan-identity strong,.plan-identity small,.plan-revision small,.plan-lines small,.plan-updated small,.plan-updated span{display:block}.plan-identity strong{font-size:12px}.plan-identity small{font-size:10px;color:var(--text-muted);margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.plan-revision,.plan-lines{min-width:94px}.plan-revision small,.plan-lines small,.plan-updated small{font-size:9px;color:var(--text-muted)}.plan-revision strong,.plan-lines strong{display:block;font-size:12px;margin-top:3px}.plan-updated{min-width:160px}.plan-updated span{font-size:10px;color:var(--text);margin-top:4px}.open-arrow{color:var(--brand);font-size:18px}.empty,.error{padding:18px;border:1px solid var(--border);border-radius:8px;color:var(--text-muted);background:var(--surface-raised);font-size:12px}.error{border-color:var(--danger);color:var(--danger)}.empty-state{min-height:290px;border:1px dashed var(--border-strong);border-radius:12px;background:var(--surface-raised);display:flex;align-items:center;flex-direction:column;justify-content:center;text-align:center;padding:28px}.empty-icon{width:50px;height:50px;font-size:18px}.empty-state h2{font-size:17px;margin:16px 0 7px}.empty-state p{max-width:510px;color:var(--text-muted);font-size:12px;line-height:1.7;margin:0 0 17px}@media(max-width:850px){.page-header{align-items:flex-start;flex-direction:column}.source-controls{grid-template-columns:1fr}.source-detail,.source-empty{align-items:flex-start;flex-direction:column}.blank-plan{justify-self:start}.plan-card{gap:10px}.plan-updated{display:none}}@media(max-width:560px){.page-header .button,.blank-plan{width:100%;white-space:normal}.plan-revision{min-width:52px}.plan-lines{display:none}.plan-identity small{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}}
  `]
})
export class PlansSurveillance implements OnInit {
  readonly plans = signal<SurveillancePlanSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly synoptiques = signal<SavedSynoptique[]>([]);
  readonly selectedSynoptiqueId = signal('');
  readonly sourceError = signal('');
  readonly selectedSynoptique = computed(() =>
    this.synoptiques().find(synoptique => synoptique.id === this.selectedSynoptiqueId()) ?? null
  );

  constructor(private readonly router: Router) {}

  ngOnInit(): void {
    this.loadSynoptiques();
    void this.loadPlans();
  }

  async createSelectedPlan(): Promise<void> {
    const selected = this.selectedSynoptique();
    if (!selected) return;
    this.sourceError.set('');
    try {
      const navigated = await this.router.navigate(['/plans-surveillance', 'nouveau'], {
        queryParams: { source: 'diagramme' },
        state: { synoptiqueData: selected.data, synoptiqueId: selected.id }
      });
      if (!navigated) throw new Error('La page de création du plan n’a pas pu être ouverte.');
    } catch (error) {
      this.sourceError.set(error instanceof Error ? error.message : 'Impossible de créer le plan depuis ce synoptique.');
    }
  }

  private loadSynoptiques(): void {
    try {
      this.synoptiques.set(getSelectableSynoptiques());
    } catch (error) {
      this.sourceError.set(error instanceof Error ? error.message : 'Impossible de charger les synoptiques enregistrés.');
    }
  }

  private async loadPlans(): Promise<void> {
    try {
      const response = await fetch(`${apiBaseUrl}/surveillance-plans`, { credentials: 'include' });
      if (!response.ok) throw new Error('Impossible de charger les plans de surveillance.');
      this.plans.set(await response.json() as SurveillancePlanSummary[]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Une erreur inattendue empêche le chargement.');
    } finally {
      this.loading.set(false);
    }
  }
}
