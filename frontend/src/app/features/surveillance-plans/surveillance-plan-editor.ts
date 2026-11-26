import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiBaseUrl } from '../../core/auth/auth-api';
import { getCurrentSynoptiqueDraft, getSavedSynoptique } from '../synoptiques/synoptique-library';
import { createPlanFromDiagram, parseDiagram } from './diagram-to-plan';
import {
  createBlankPlan,
  SurveillancePlanDraft,
  SurveillancePlanRow
} from './surveillance-plan-template';
import { writeSurveillancePlanXlsx } from './surveillance-plan-xlsx-writer';

interface SavedSurveillancePlan extends SurveillancePlanDraft {
  id: string;
  sourceFmeaStudyId: string | null;
  sourceFmeaRevision: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

interface PdsCheck {
  severity: string;
  cell: string;
  value: string;
  message: string;
}

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="editor-page">
      <a class="back-link" routerLink="/plans-surveillance">← Tous les plans</a>
      <header class="page-header">
        <div>
          <div class="eyebrow">PHASE 2 · PLAN DE SURVEILLANCE</div>
          <h1>Plan de surveillance</h1>
          <p>{{ draft().articleReference || 'Référence à renseigner' }} · {{ draft().articleDesignation || 'Désignation à renseigner' }}</p>
        </div>
        <div class="actions">
          @if (planId()) { <span class="save-state" [class.problem]="saveError()">{{ saveState() }}</span> }
          <button type="button" class="secondary" (click)="exportWorkbook()" [disabled]="!draft().rows.length">Exporter Excel</button>
          <button type="button" class="primary" (click)="savePlan()" [disabled]="saving() || (!!sourceError() && !draft().rows.length)">{{ saving() ? 'Enregistrement…' : planId() ? 'Enregistrer' : 'Créer le plan' }}</button>
        </div>
      </header>

      @if (pageError()) { <div class="alert error" role="alert">{{ pageError() }}</div> }
      @if (saveError()) { <div class="alert error" role="alert">{{ saveError() }}</div> }
      @if (exportError()) { <div class="alert error" role="alert">{{ exportError() }}</div> }
      @if (planId()) {
        <details class="consistency-panel">
          <summary>Contrôles de cohérence · {{ pdsChecks().length }} anomalie{{ pdsChecks().length === 1 ? '' : 's' }}</summary>
          @if (checksLoading()) { <p>Vérification du plan…</p> }
          @else if (pdsChecks().length) {
            <ul>@for (issue of pdsChecks(); track issue.cell + issue.message) {
              <li [class.warning]="issue.severity === 'WARNING'"><strong>{{ issue.cell || 'Ligne' }}</strong> · {{ issue.message }}</li>
            }</ul>
          } @else { <p>Aucune anomalie détectée.</p> }
        </details>
      }
      @if (sourceError()) {
        <div class="source-error" role="alert">
          <span>{{ sourceError() }}</span>
          <a routerLink="/synoptiques/nouveau">Ouvrir et enregistrer un synoptique →</a>
        </div>
      }
      @if (loading()) {
        <div class="loading">Ouverture du plan…</div>
      } @else {
        @if (sourceInfo(); as source) {
          <section class="source-summary">
            <span class="source-mark">↳</span>
            <div><strong>Données reprises du synoptique</strong><small>{{ source.reference }} · {{ source.designation }} · {{ source.materialCount }} matières · {{ source.stepCount }} étapes</small></div>
            <a [routerLink]="sourceSynoptiqueId() && sourceSynoptiqueId() !== 'current-draft' ? ['/synoptiques', sourceSynoptiqueId()] : ['/synoptiques','nouveau']">Modifier le diagramme</a>
          </section>
        }
        <section class="progress-card">
          <div class="progress-copy">
            <span class="progress-icon">✓</span>
            <div><strong>{{ completion() }}% des lignes ont leurs champs de base</strong><small>Les opérations et matières sont reprises du diagramme ; complétez les contrôles selon le modèle Excel.</small></div>
          </div>
          <div class="progress-track"><span [style.width.%]="completion()"></span></div>
          <strong class="progress-number">{{ completion() }}%</strong>
        </section>

        <section class="sheet plan-sheet">
            <header class="sheet-heading"><div><div class="eyebrow">OPÉRATIONS ET CONTRÔLES</div><h2>Plan de surveillance</h2><p>Les lignes suivent le flux du synoptique. Ouvrez une opération pour compléter les critères attendus par le modèle Excel.</p></div><span class="source-badge">{{ draft().rows.length }} lignes · {{ sourceStageCount() }} étapes</span></header>
            <div class="plan-toolbar">
              <label class="search"><span aria-hidden="true">⌕</span><input [ngModel]="searchText()" (ngModelChange)="searchText.set($event)" placeholder="Rechercher une opération, caractéristique…" /></label>
              <select aria-label="Filtrer par étape" [ngModel]="stageFilter()" (ngModelChange)="stageFilter.set($event)"><option value="">Toutes les étapes</option>@for(stage of stages();track stage){<option [value]="stage">{{stage}}</option>}</select>
              <button type="button" class="filter-toggle" [class.active]="incompleteOnly()" [attr.aria-pressed]="incompleteOnly()" (click)="incompleteOnly.update(value => !value)">À compléter</button>
              <button type="button" class="primary add-row" (click)="addRow()">+ Ajouter un contrôle</button>
            </div>
            @if (!filteredRows().length) {
              <div class="empty-rows">{{ draft().rows.length ? 'Aucun contrôle ne correspond à la recherche.' : 'Aucune ligne : ajoutez une première opération de surveillance.' }}</div>
            }
            @for(stage of filteredStages();track stage){
              <section class="operation-group">
                <header class="group-heading"><span class="group-dot"></span><h3>{{stage}}</h3><span>{{rowsForStage(stage).length}} contrôle{{rowsForStage(stage).length===1?'':'s'}}</span></header>
                @for(row of rowsForStage(stage);track row.id;let i=$index){
                  <details class="control-card" [class.needs-attention]="!row.designation.trim() || !row.measurementMethod.trim()">
                    <summary class="control-summary">
                      <span class="control-index">{{ rowNumber(row.id) }}</span>
                      <span class="control-main">
                        <span class="control-title">{{ row.designation || 'Contrôle sans désignation' }}</span>
                        <span class="control-meta"><span class="operation-code">{{ row.operationCode || 'Code à définir' }}</span><span>{{ row.equipment || 'Équipement à préciser' }}</span></span>
                        <span class="control-characteristic">{{ row.productCharacteristic || row.processCharacteristic || 'Caractéristiques à préciser' }}</span>
                      </span>
                      <span class="control-status" [class.needs-attention]="!row.designation.trim() || !row.measurementMethod.trim()">{{ !row.designation.trim() || !row.measurementMethod.trim() ? 'À compléter' : 'Essentiels remplis' }}</span>
                      <span class="control-chevron" aria-hidden="true">⌄</span>
                    </summary>
                    <div class="control-edit">
                      <div class="control-edit-header"><strong>Informations du contrôle</strong><button type="button" class="remove" (click)="removeRow(row.id)">Supprimer ce contrôle</button></div>
                      <div class="detail-grid">
                          <label class="wide">Désignation de l’opération / contrôle<input [(ngModel)]="row.designation" (ngModelChange)="changed()" placeholder="À renseigner" [class.missing]="!row.designation.trim()" /></label>
                          <label>Code opération<input [(ngModel)]="row.operationCode" (ngModelChange)="changed()" placeholder="OP…" /></label>
                          <label>Équipement / outillage<input [(ngModel)]="row.equipment" (ngModelChange)="changed()" placeholder="Machine, outil, gabarit…" /></label>
                          <label>Étape<select [(ngModel)]="row.stage" (ngModelChange)="changed()">@for(stage of allStages();track stage){<option [value]="stage">{{stage}}</option>}</select></label>
                          <label>N° caractéristique<input [(ngModel)]="row.characteristicNo" (ngModelChange)="changed()" placeholder="Ex. F1111" /></label>
                          <label>Caractéristique produit<input [(ngModel)]="row.productCharacteristic" (ngModelChange)="changed()" placeholder="Caractéristique contrôlée" /></label>
                          <label>Caractéristique processus<input [(ngModel)]="row.processCharacteristic" (ngModelChange)="changed()" placeholder="Paramètre de processus" /></label>
                          <label>Classe CS / CSR<input [(ngModel)]="row.criticality" (ngModelChange)="changed()" placeholder="NA, CS, CSR…" /></label>
                          <label class="wide">Spécification / tolérance produit<textarea rows="2" [(ngModel)]="row.productSpecification" (ngModelChange)="changed()" placeholder="Exigence, limite ou critère d’acceptation"></textarea></label>
                          <label class="wide">Spécification / tolérance processus<textarea rows="2" [(ngModel)]="row.processSpecification" (ngModelChange)="changed()" placeholder="Paramètre ou méthode à respecter"></textarea></label>
                          <label>Moyen de mesure<input [(ngModel)]="row.measurementMethod" (ngModelChange)="changed()" placeholder="Visuel, instrument…" [class.missing]="!row.measurementMethod.trim()" /></label>
                          <label>Taille d’échantillon<input [(ngModel)]="row.sampleSize" (ngModelChange)="changed()" placeholder="Ex. 1 pièce" /></label>
                          <label>Fréquence<input [(ngModel)]="row.frequency" (ngModelChange)="changed()" placeholder="Ex. chaque démarrage, 2 h…" /></label>
                          <label>Opérateur / contrôleur<input [(ngModel)]="row.operator" (ngModelChange)="changed()" placeholder="Rôle responsable" /></label>
                          <label>Procédure / instruction / mode opératoire<input [(ngModel)]="row.procedure" (ngModelChange)="changed()" placeholder="Référence documentaire" /></label>
                          <label>Formulaire d’enregistrement<input [(ngModel)]="row.recordForm" (ngModelChange)="changed()" placeholder="Référence formulaire" /></label>
                          <label class="wide">Plan de réaction / action si non-conformité<textarea rows="2" [(ngModel)]="row.reactionPlan" (ngModelChange)="changed()" placeholder="Action à appliquer en cas d’écart"></textarea></label>
                      </div>
                    </div>
                  </details>
                }
              </section>
            }
            <footer class="sheet-footer"><span>{{ draft().rows.length }} contrôles · {{ incompleteRows() }} à compléter</span><button type="button" class="primary" (click)="savePlan()" [disabled]="saving() || (!!sourceError() && !draft().rows.length)">{{ saving() ? 'Enregistrement…' : planId() ? 'Enregistrer le plan' : 'Créer le plan' }}</button></footer>
        </section>
      }
    </div>
  `,
  styles: [`
    :host{display:block}.editor-page{max-width:1600px;margin:auto}.back-link{display:inline-block;color:var(--text-muted);font-size:11px;text-decoration:none;margin-bottom:12px}.back-link:hover{color:var(--brand)}.page-header{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:19px}.eyebrow{font-size:10px;color:var(--brand);font-weight:750;letter-spacing:.13em}.page-header h1{font-size:25px;margin:6px 0}.page-header p{margin:0;color:var(--text-muted);font-size:12px}.actions{display:flex;align-items:center;gap:8px}.primary,.secondary{min-height:38px;border-radius:7px;padding:0 13px;font-size:11px;font-weight:650;cursor:pointer}.primary{border:1px solid var(--brand);background:var(--brand);color:white}.primary:hover:not(:disabled){background:var(--brand-hover)}.secondary{border:1px solid var(--border);background:var(--surface-raised);color:var(--text)}button:disabled{opacity:.55;cursor:wait}.save-state{font-size:10px;color:var(--success);white-space:nowrap}.save-state.problem{color:var(--danger)}.alert,.loading{padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:var(--surface-raised);font-size:11px;margin-bottom:12px}.error{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 45%,var(--border))}.progress-card{display:flex;align-items:center;gap:17px;padding:14px 18px;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);margin-bottom:14px}.progress-copy{display:flex;align-items:center;gap:11px;flex:1}.progress-icon{width:30px;height:30px;display:grid;place-items:center;border-radius:50%;background:var(--brand-subtle);color:var(--brand);font-size:13px}.progress-copy strong,.progress-copy small{display:block}.progress-copy strong{font-size:11px}.progress-copy small{font-size:9px;color:var(--text-muted);margin-top:4px}.progress-track{width:min(190px,20vw);height:6px;background:var(--neutral-100);border-radius:8px;overflow:hidden}.progress-track span{height:100%;display:block;background:var(--brand);transition:width .2s}.progress-number{font-size:11px;color:var(--brand);min-width:32px;text-align:right}.sheet-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}.sheet-tabs button{min-height:68px;display:flex;align-items:center;gap:12px;padding:10px 15px;text-align:left;border:1px solid var(--border);border-radius:9px;background:var(--surface-raised);color:var(--text);cursor:pointer}.sheet-tabs button.active{border-color:var(--brand);box-shadow:inset 0 -2px var(--brand);background:var(--brand-subtle)}.tab-number{font-size:10px;color:var(--brand);font-weight:750}.sheet-tabs strong,.sheet-tabs small{display:block}.sheet-tabs strong{font-size:11px}.sheet-tabs small{font-size:9px;color:var(--text-muted);margin-top:4px}.tab-count{margin-left:auto;font-size:9px;color:var(--text-muted);white-space:nowrap}.sheet{padding:20px;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised)}.sheet-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:20px}.sheet-heading h2{font-size:18px;margin:5px 0}.sheet-heading p{font-size:11px;color:var(--text-muted);margin:0;line-height:1.55}.source-badge{border:1px solid var(--border);border-radius:20px;padding:6px 9px;color:var(--text-muted);font-size:9px;white-space:nowrap}.form-section{padding:17px 0;border-top:1px solid var(--border)}.form-section h3{font-size:12px;margin:0 0 13px}.field-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}.field-grid label,.history-fields label,.control-summary label,.detail-grid label{display:grid;gap:6px;min-width:0;font-size:10px;font-weight:650;color:var(--text-muted)}.field-grid input,.field-grid textarea,.field-grid select,.history-fields input,.control-summary input,.detail-grid input,.detail-grid textarea,.detail-grid select{width:100%;min-width:0;min-height:36px;border:1px solid var(--border);border-radius:6px;padding:8px 9px;background:var(--surface-raised);color:var(--text);font:inherit;font-weight:450;font-size:11px;resize:vertical}.field-grid input:focus,.field-grid textarea:focus,.field-grid select:focus,.history-fields input:focus,.control-summary input:focus,.detail-grid input:focus,.detail-grid textarea:focus,.detail-grid select:focus{outline:2px solid color-mix(in srgb,var(--brand) 24%,transparent);border-color:var(--brand)}.wide{grid-column:span 2}.section-title{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-bottom:12px}.section-title h3{margin:0}.section-title p{font-size:10px;color:var(--text-muted);margin:4px 0 0}.history-entry{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--border)}.history-index{font-size:10px;color:var(--text-muted);font-weight:700}.history-fields{display:grid;grid-template-columns:.6fr 2fr 1fr 1fr 1fr;align-items:end;gap:9px;flex:1}.remove{width:29px;height:29px;flex:none;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--danger);font-size:17px;cursor:pointer}.sheet-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;margin-top:12px;border-top:1px solid var(--border);color:var(--text-muted);font-size:10px}.plan-toolbar{display:flex;align-items:center;gap:9px;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--neutral-50);margin-bottom:16px}.plan-toolbar .search{height:36px;display:flex;align-items:center;gap:7px;flex:1;min-width:180px;padding:0 9px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--text-muted)}.plan-toolbar .search input{width:100%;border:0;outline:0;background:transparent;color:var(--text);font-size:11px}.plan-toolbar select{height:36px;max-width:230px;border:1px solid var(--border);border-radius:6px;padding:0 8px;background:var(--surface-raised);color:var(--text);font-size:10px}.check-filter{display:flex;align-items:center;gap:5px;color:var(--text-muted);font-size:10px;white-space:nowrap}.add-row{white-space:nowrap}.empty-rows{padding:28px;text-align:center;border:1px dashed var(--border);border-radius:8px;color:var(--text-muted);font-size:11px}.operation-group{margin:19px 0}.group-heading{display:flex;align-items:center;gap:9px;padding:0 3px 8px;border-bottom:1px solid var(--border)}.group-dot{width:8px;height:8px;border-radius:50%;background:var(--brand)}.group-heading h3{font-size:12px;margin:0}.group-heading>span:nth-of-type(1){color:var(--text-muted);font-size:9px}.group-heading button{margin-left:auto;border:0;background:transparent;color:var(--brand);font-size:10px;cursor:pointer}.control-card{display:flex;gap:10px;padding:11px 0;border-bottom:1px solid var(--border)}.control-index{width:28px;height:28px;flex:none;border:1px solid var(--border);border-radius:7px;display:grid;place-items:center;color:var(--text-muted);font-size:9px;font-weight:700}.control-card.needs-attention .control-index{color:var(--warning);background:color-mix(in srgb,var(--warning) 9%,transparent);border-color:color-mix(in srgb,var(--warning) 35%,var(--border))}.control-content{min-width:0;flex:1}.control-summary{display:grid;grid-template-columns:minmax(210px,2fr) minmax(75px,.45fr) minmax(180px,1.3fr) 30px;align-items:end;gap:10px}.control-summary .remove{align-self:end}.control-summary input.missing,.detail-grid input.missing{border-color:color-mix(in srgb,var(--warning) 65%,var(--border));background:color-mix(in srgb,var(--warning) 5%,var(--surface-raised))}.control-content details{margin-top:9px}.control-content summary{display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;color:var(--text);font-size:10px;list-style:none}.control-content summary::-webkit-details-marker{display:none}.control-content summary>span:first-child{font-weight:650}.detail-action{color:var(--brand);font-size:9px}.detail-action b{margin-left:5px}.detail-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:13px 10px 4px;margin-top:9px;background:var(--neutral-50);border-radius:8px}.detail-grid .wide{grid-column:span 2}.detail-grid textarea{min-height:56px}.print-button{white-space:nowrap}.loading{padding:30px;text-align:center}
    @media print{.back-link,.actions,.progress-card,.sheet-tabs,.plan-toolbar,.sheet-footer,.remove{display:none!important}.editor-page{max-width:none}.sheet{border:0;padding:0}.form-section,.operation-group{break-inside:avoid}.sheet-tabs{display:block}.sheet-tabs button{display:none}.control-card details{display:block}.control-card details>summary{display:none}.detail-grid{display:grid!important;background:none}.editor-page .sheet{display:block!important}.editor-page .plan-sheet{break-before:page}}
    @media(max-width:980px){.page-header{align-items:flex-start;flex-direction:column}.actions{flex-wrap:wrap}.field-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.history-fields{grid-template-columns:.6fr 1.5fr 1fr 1fr}.history-fields label:last-child{grid-column:4}.plan-toolbar{flex-wrap:wrap}.plan-toolbar .search{flex-basis:100%}.plan-toolbar select{flex:1}.control-summary{grid-template-columns:minmax(170px,2fr) 70px minmax(130px,1.3fr) 30px}.detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:600px){.page-header h1{font-size:21px}.actions>*{flex:1}.progress-card{gap:9px;padding:11px}.progress-track{display:none}.sheet{padding:13px}.sheet-heading{flex-direction:column}.sheet-tabs{grid-template-columns:1fr}.tab-count{font-size:8px}.field-grid{grid-template-columns:1fr}.wide{grid-column:auto}.history-entry{align-items:flex-start}.history-fields{grid-template-columns:1fr 1fr}.history-description{grid-column:span 2}.history-fields label:last-child{grid-column:auto}.control-summary{grid-template-columns:1fr 1fr}.control-summary .summary-name{grid-column:span 2}.control-summary .remove{grid-column:2;grid-row:1;justify-self:end}.detail-grid{grid-template-columns:1fr}.detail-grid .wide{grid-column:auto}.control-content summary{align-items:flex-start;flex-direction:column}.sheet-footer{align-items:flex-start;flex-direction:column}}
  `, `
    .page-header h1{font-size:30px}
    .page-header p,.sheet-heading p{font-size:14px;line-height:1.55}
    .eyebrow{font-size:11px}
    .actions{gap:10px}
    .actions button,.sheet-footer button{min-height:44px;padding:0 16px;font-size:13px}
    .save-state,.sheet-footer,.alert{font-size:12px}
    .progress-card{gap:18px;padding:16px 20px}
    .progress-copy strong{font-size:14px}
    .progress-copy small{font-size:12px}
    .progress-track{height:8px}
    .sheet-tabs{gap:12px;margin-bottom:16px}
    .sheet-tabs button{min-height:78px;padding:14px 18px;gap:14px}
    .tab-number{font-size:12px}
    .sheet-tabs strong{font-size:14px}
    .sheet-tabs small,.tab-count{font-size:11px}
    .sheet{padding:26px}
    .sheet-heading{margin-bottom:24px}
    .sheet-heading h2{font-size:23px}
    .source-badge{padding:8px 12px;font-size:11px}
    .form-section{padding:22px 0}
    .form-section h3,.section-title h3{font-size:15px}
    .section-title p{font-size:12px}
    .field-grid{gap:16px}
    .field-grid label,.history-fields label,.detail-grid label{font-size:12px;gap:8px}
    .field-grid input,.field-grid textarea,.field-grid select,.history-fields input,.detail-grid input,.detail-grid textarea,.detail-grid select{min-height:42px;padding:10px 12px;font-size:13px}
    .history-fields{gap:12px}
    .plan-toolbar{gap:12px;padding:14px;margin-bottom:22px}
    .plan-toolbar .search{height:44px;padding:0 12px}
    .plan-toolbar .search input,.plan-toolbar select,.filter-toggle{font-size:13px}
    .plan-toolbar select,.filter-toggle{height:44px;padding:0 14px}
    .filter-toggle{border:1px solid var(--border);border-radius:7px;background:var(--surface-raised);color:var(--text);cursor:pointer}
    .filter-toggle.active{border-color:var(--brand);background:var(--brand-subtle);color:var(--brand);font-weight:650}
    .add-row{min-height:44px;padding:0 16px;font-size:13px}
    .operation-group{margin:28px 0}
    .group-heading{gap:12px;padding:0 4px 12px}
    .group-dot{width:9px;height:9px}
    .group-heading h3{font-size:16px}
    .group-heading>span:nth-of-type(1){font-size:12px}
    details.control-card{display:block;margin:10px 0;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);overflow:hidden}
    details.control-card[open]{border-color:var(--brand)}
    .control-summary{display:flex;align-items:center;gap:16px;padding:17px 18px;cursor:pointer;list-style:none}
    .control-summary::-webkit-details-marker{display:none}
    .control-summary:focus-visible{outline:3px solid color-mix(in srgb,var(--brand) 35%,transparent);outline-offset:-3px}
    .control-index{width:38px;height:38px;border-radius:9px;font-size:12px}
    .control-main{display:block;flex:1;min-width:0}
    .control-title{display:block;font-size:15px;font-weight:650;line-height:1.4;color:var(--text)}
    .control-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:7px;color:var(--text-muted);font-size:12px}
    .operation-code{padding:3px 7px;border-radius:5px;background:var(--neutral-100);font-size:11px;font-weight:650;color:var(--text)}
    .control-characteristic{display:block;margin-top:6px;color:var(--text-muted);font-size:12px}
    .control-status{white-space:nowrap;color:var(--success);font-size:12px;font-weight:600}
    .control-status.needs-attention{color:var(--warning)}
    .control-chevron{flex:none;color:var(--text-muted);font-size:17px;transition:transform .15s}
    .control-card[open] .control-chevron{transform:rotate(180deg)}
    .control-edit{padding:18px 20px 22px;border-top:1px solid var(--border);background:var(--neutral-50)}
    .control-edit-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
    .control-edit-header strong{font-size:14px}
    .control-edit-header .remove{width:auto;height:38px;padding:0 12px;color:var(--danger);font-size:12px}
    .detail-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;padding:0;margin:0;background:transparent}
    .detail-grid .wide{grid-column:span 2}
    .detail-grid textarea{min-height:74px}
    .empty-rows{padding:34px;font-size:14px}
    .sheet-footer{padding-top:20px;margin-top:18px}
    @media print{
      .control-card>summary{display:none!important}
      .control-edit{display:block!important;border:0;padding:0;background:none}
      .control-card:not([open]) .control-edit{display:block!important}
    }
    @media(max-width:980px){
      .detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
      .control-summary{gap:12px;padding:15px}
      .control-status{font-size:11px}
    }
    @media(max-width:600px){
      .sheet{padding:16px}
      .sheet-heading h2{font-size:21px}
      .progress-copy small{line-height:1.4}
      .control-summary{align-items:flex-start;gap:10px;padding:13px}
      .control-index{width:32px;height:32px}
      .control-title{font-size:14px}
      .control-meta,.control-characteristic{font-size:11px}
      .control-status{display:none}
      .control-edit{padding:14px}
      .detail-grid{grid-template-columns:1fr;gap:13px}
      .detail-grid .wide{grid-column:auto}
      .plan-toolbar .search{flex-basis:100%}
      .plan-toolbar select{max-width:none;flex:1}
    }
  `, `
    .consistency-panel{padding:12px 14px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px;background:var(--surface-raised);font-size:12px}
    .consistency-panel summary{cursor:pointer;font-weight:700}
    .consistency-panel p{margin:10px 0 0;color:var(--text-muted)}
    .consistency-panel ul{display:grid;gap:7px;margin:10px 0 0;padding-left:22px}
    .consistency-panel li{color:var(--danger)}
    .consistency-panel li.warning{color:var(--warning)}
  `]
})
export class SurveillancePlanEditor implements OnInit, OnDestroy {
  private static idFallbackCounter = 0;

  readonly draft = signal<SurveillancePlanDraft>(createBlankPlan());
  readonly planId = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly pageError = signal('');
  readonly sourceError = signal('');
  readonly saveError = signal('');
  readonly exportError = signal('');
  readonly pdsChecks = signal<PdsCheck[]>([]);
  readonly checksLoading = signal(false);
  readonly savedAt = signal('');
  readonly sourceInfo = signal<{ reference: string; designation: string; materialCount: number; stepCount: number } | null>(null);
  readonly sourceSynoptiqueId = signal('');
  readonly searchText = signal('');
  readonly stageFilter = signal('');
  readonly incompleteOnly = signal(false);
  readonly stages = computed(() => [...new Set(this.filteredRows().map(row => row.stage || 'Étape à définir'))]);
  readonly sourceStageCount = computed(() => new Set(this.draft().rows.map(row => row.stage)).size);
  readonly filteredRows = computed(() => {
    const query = this.searchText().toLocaleLowerCase().trim();
    const stage = this.stageFilter();
    return this.draft().rows.filter(row => {
      if (stage && row.stage !== stage) return false;
      if (this.incompleteOnly() && row.designation.trim() && row.measurementMethod.trim()) return false;
      if (!query) return true;
      return Object.values(row).some(value => String(value).toLocaleLowerCase().includes(query));
    });
  });
  readonly completion = computed(() => {
    const plan = this.draft();
    const total = plan.rows.length * 3;
    if (!total) return 0;
    const complete = plan.rows.reduce((count, row) => count + [
        row.stage,
        row.designation,
        row.measurementMethod
      ].filter(value => value.trim()).length, 0);
    return Math.round(complete * 100 / total);
  });
  readonly incompleteRows = computed(() =>
    this.draft().rows.filter(row => !row.designation.trim() || !row.measurementMethod.trim()).length
  );
  readonly saveState = computed(() => {
    if (this.saving()) return 'Enregistrement…';
    if (this.saveError()) return 'Échec de l’enregistrement';
    return this.savedAt() ? `Enregistré à ${this.savedAt()}` : 'Non enregistré';
  });

  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private saveAgain = false;

  constructor(private readonly route: ActivatedRoute, private readonly router: Router) {
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'nouveau') this.planId.set(id);
    else if (this.route.snapshot.queryParamMap.get('modele') === 'vide') this.draft.set(createBlankPlan());
    else if (this.route.snapshot.queryParamMap.get('source') === 'diagramme') this.loadDiagramSource();
  }

  ngOnInit(): void {
    const id = this.planId();
    if (id) void this.loadPlan(id);
  }

  ngOnDestroy(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
  }

  changed(): void {
    this.draft.update(plan => ({
      ...plan,
      cover: { ...plan.cover },
      history: [...plan.history],
      rows: [...plan.rows]
    }));
    this.saveError.set('');
    if (!this.planId()) {
      if (this.saving()) this.saveAgain = true;
      return;
    }
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.savePlan(), 900);
  }

  allStages(): string[] {
    return [...new Set([
      ...this.draft().rows.map(row => row.stage).filter(Boolean),
      'Contrôle réception',
      'Préparation matière',
      'Injection',
      'Conditionnement préservation',
      'Expédition / Livraison',
      'Étape à définir'
    ])];
  }

  filteredStages(): string[] {
    return [...new Set(this.filteredRows().map(row => row.stage || 'Étape à définir'))];
  }

  rowsForStage(stage: string): SurveillancePlanRow[] {
    return this.filteredRows().filter(row => (row.stage || 'Étape à définir') === stage);
  }

  rowNumber(id: string): string {
    const index = this.draft().rows.findIndex(row => row.id === id);
    return String(index + 1).padStart(2, '0');
  }

  addRow(stage?: string): void {
    this.draft.update(plan => ({
      ...plan,
      rows: [...plan.rows, {
        id: this.createId(),
        stage: stage || this.stageFilter() || 'Injection',
        operationCode: '',
        designation: '',
        equipment: '',
        characteristicNo: '',
        productCharacteristic: '',
        processCharacteristic: '',
        criticality: '',
        productSpecification: '',
        processSpecification: '',
        measurementMethod: '',
        sampleSize: '',
        frequency: '',
        operator: '',
        procedure: '',
        recordForm: '',
        reactionPlan: ''
      }]
    }));
    this.incompleteOnly.set(false);
    this.changed();
  }

  removeRow(id: string): void {
    this.draft.update(plan => ({ ...plan, rows: plan.rows.filter(row => row.id !== id) }));
    this.changed();
  }

  async savePlan(): Promise<void> {
    if (this.saving()) {
      this.saveAgain = true;
      return;
    }
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saving.set(true);
    this.saveError.set('');
    const id = this.planId();
    try {
      const requestBody = JSON.stringify(this.draft());
      const response = await fetch(id
        ? `${apiBaseUrl}/surveillance-plans/${encodeURIComponent(id)}`
        : `${apiBaseUrl}/surveillance-plans`, {
        method: id ? 'PUT' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { detail?: string; message?: string } | null;
        throw new Error(body?.detail || body?.message || 'Le plan n’a pas pu être enregistré.');
      }
      const saved = await response.json() as SavedSurveillancePlan;
      this.savedAt.set(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      if (!id) {
        this.planId.set(saved.id);
      }
      await this.loadChecks(saved.id);
      if (!this.saveAgain && this.route.snapshot.url.some(segment => segment.path === 'nouveau')) {
        await this.router.navigate(['/plans-surveillance', saved.id], { replaceUrl: true });
      }
    } catch (error) {
      this.saveError.set(error instanceof Error ? error.message : 'Une erreur inattendue empêche l’enregistrement.');
    } finally {
      this.saving.set(false);
      if (this.saveAgain) {
        this.saveAgain = false;
        this.saveTimer = setTimeout(() => void this.savePlan(), 300);
      }
    }
  }

  async exportWorkbook(): Promise<void> {
    this.exportError.set('');
    try {
      const templateUrl = new URL('templates/surveillance-plan-template.xlsx', document.baseURI);
      const response = await fetch(templateUrl);
      if (!response.ok) throw new Error('Le modèle Excel du plan de surveillance est indisponible.');
      const template = new Uint8Array(await response.arrayBuffer());
      const bytes = writeSurveillancePlanXlsx(this.draft(), template);
      const blob = new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const name = this.draft().articleReference.trim().replace(/[^\p{L}\p{N}-]+/gu, '_') || 'Plan_surveillance';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `PDS_${name}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.exportError.set(error instanceof Error ? error.message : 'Une erreur inattendue empêche l’export Excel.');
    }
  }

  private async loadPlan(id: string): Promise<void> {
    this.loading.set(true);
    try {
      const response = await fetch(`${apiBaseUrl}/surveillance-plans/${encodeURIComponent(id)}`, { credentials: 'include' });
      if (!response.ok) throw new Error(response.status === 404 ? 'Ce plan est introuvable.' : 'Impossible de charger ce plan.');
      const saved = await response.json() as SavedSurveillancePlan;
      this.draft.set({
        planNumber: saved.planNumber,
        formReference: saved.formReference,
        articleReference: saved.articleReference,
        articleDesignation: saved.articleDesignation,
        revision: saved.revision,
        revisionDate: saved.revisionDate || '',
        cover: saved.cover,
        history: saved.history,
        rows: saved.rows
      });
      this.sourceInfo.set(this.sourceInfoFromCover(saved.cover));
      this.savedAt.set(new Date(saved.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
      await this.loadChecks(saved.id);
    } catch (error) {
      this.pageError.set(error instanceof Error ? error.message : 'Une erreur inattendue empêche le chargement.');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadChecks(id: string): Promise<void> {
    this.checksLoading.set(true);
    try {
      const response = await fetch(`${apiBaseUrl}/surveillance-plans/${encodeURIComponent(id)}/checks`, { credentials: 'include' });
      if (!response.ok) throw new Error('Impossible de vérifier la cohérence du plan.');
      this.pdsChecks.set(await response.json() as PdsCheck[]);
    } catch (error) {
      this.pageError.set(error instanceof Error ? error.message : 'La vérification de cohérence a échoué.');
    } finally {
      this.checksLoading.set(false);
    }
  }

  private createId(): string {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();

    const randomBytes = new Uint8Array(5);
    let suffix: string;
    if (cryptoApi?.getRandomValues) {
      cryptoApi.getRandomValues(randomBytes);
      suffix = Array.from(randomBytes, value => value.toString(36).padStart(2, '0')).join('').slice(0, 6);
    } else {
      SurveillancePlanEditor.idFallbackCounter++;
      suffix = SurveillancePlanEditor.idFallbackCounter.toString(36).padStart(6, '0').slice(-6);
    }
    return `row-${Date.now()}-${suffix}`;
  }

  private loadDiagramSource(): void {
    const navigationState = this.router.currentNavigation()?.extras.state;
    let diagram = parseDiagram(navigationState?.['synoptiqueData']);
    const rawSynoptiqueId = navigationState?.['synoptiqueId'];
    const synoptiqueId = typeof rawSynoptiqueId === 'string' ? rawSynoptiqueId : '';
    if (!diagram && synoptiqueId) {
      const selectedDiagram = this.loadSelectedDiagram(synoptiqueId);
      if (selectedDiagram.error) {
        this.sourceError.set(selectedDiagram.error);
        return;
      }
      diagram = selectedDiagram.diagram;
    }
    if (!diagram) {
      const currentDiagram = this.loadCurrentDiagram();
      if (currentDiagram.error) {
        this.sourceError.set(currentDiagram.error);
        return;
      }
      diagram = currentDiagram.diagram;
    }
    if (!diagram) {
      this.sourceError.set('Les données du synoptique sont incomplètes. Ouvrez-le et enregistrez-le à nouveau.');
      return;
    }
    this.draft.set(createPlanFromDiagram(diagram, synoptiqueId));
    this.sourceSynoptiqueId.set(synoptiqueId);
    this.sourceInfo.set({
      reference: diagram.reference,
      designation: diagram.designation,
      materialCount: diagram.inputs.length,
      stepCount: diagram.steps.length
    });
  }

  private loadSelectedDiagram(synoptiqueId: string): { diagram: ReturnType<typeof parseDiagram>; error?: string } {
    try {
      const source = synoptiqueId === 'current-draft'
        ? getCurrentSynoptiqueDraft()
        : getSavedSynoptique(synoptiqueId)?.data;
      if (!source) {
        return {
          diagram: null,
          error: 'Le synoptique sélectionné n’est plus disponible dans ce navigateur.'
        };
      }
      const diagram = parseDiagram(source);
      return diagram
        ? { diagram }
        : { diagram: null, error: 'Le synoptique sélectionné n’est plus disponible dans ce navigateur.' };
    } catch {
      return {
        diagram: null,
        error: 'Le synoptique sélectionné est illisible. Ouvrez-le et enregistrez-le à nouveau.'
      };
    }
  }

  private loadCurrentDiagram(): { diagram: ReturnType<typeof parseDiagram>; error?: string } {
    try {
      const source = getCurrentSynoptiqueDraft();
      if (!source) {
        return {
          diagram: null,
          error: 'Aucun synoptique n’est enregistré. Ouvrez un synoptique, puis créez son plan de surveillance.'
        };
      }
      return { diagram: parseDiagram(source) };
    } catch {
      return {
        diagram: null,
        error: 'Le synoptique enregistré est illisible. Ouvrez-le et enregistrez-le à nouveau.'
      };
    }
  }

  private sourceInfoFromCover(cover: Record<string, string>): { reference: string; designation: string; materialCount: number; stepCount: number } | null {
    const reference = cover['sourceReference'];
    const designation = cover['sourceDesignation'];
    if (!reference || !designation) return null;
    this.sourceSynoptiqueId.set(cover['sourceSynoptiqueId'] || '');
    return {
      reference,
      designation,
      materialCount: Number(cover['sourceMaterialCount']) || 0,
      stepCount: Number(cover['sourceStepCount']) || 0
    };
  }
}
