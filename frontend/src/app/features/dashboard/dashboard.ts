import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-header"><div><div class="eyebrow">PILOTAGE</div><h1>Tableau de bord</h1><p>Vue globale des documents, risques et actions qualité.</p></div><button class="primary">+ Nouveau document</button></header>
      <section class="kpis">
        @for (kpi of kpis; track kpi.label) {
          <article class="kpi"><div class="kpi-icon">{{kpi.icon}}</div><div><span>{{kpi.label}}</span><strong>{{kpi.value}}</strong><small [class.positive]="kpi.trendPositive">{{kpi.trend}}</small></div></article>
        }
      </section>
      <section class="dashboard-grid">
        <article class="card"><header><div><h2>Répartition des priorités AP</h2><p>40 lignes analysées</p></div><button class="more">•••</button></header><div class="donut-layout"><div class="donut"><span>40<small>risques</small></span></div><div class="legend"><span><i class="h"></i><b>H</b><strong>8</strong></span><span><i class="m"></i><b>M</b><strong>19</strong></span><span><i class="l"></i><b>L</b><strong>13</strong></span></div></div></article>
        <article class="card"><header><div><h2>Actions par statut</h2><p>Les 6 derniers mois</p></div></header><div class="bars">@for (bar of bars; track bar.label) {<div><span>{{bar.label}}</span><div class="bar-track"><i [style.width.%]="bar.value"></i></div><strong>{{bar.value}}</strong></div>}</div></article>
        <article class="card recent"><header><div><h2>Activité récente</h2><p>Derniers changements</p></div><a routerLink="/articles">Tout voir</a></header><div class="timeline">@for (item of activity; track item.title) {<div><span class="activity-dot"></span><div><strong>{{item.title}}</strong><p>{{item.detail}}</p></div><time>{{item.time}}</time></div>}</div></article>
        <article class="card resume"><header><h2>Reprendre où vous en étiez</h2></header><div class="resume-body"><span class="doc-icon">▤</span><div><strong>Synoptique — Capot AR</strong><p>FOR-MI-014 · Révision 02</p></div><button routerLink="/synoptiques/ST010679">Continuer →</button></div></article>
      </section>
    </div>
  `,
  styles: [`
    .page{max-width:1600px;margin:auto}.page-header{display:flex;justify-content:space-between;align-items:end;margin-bottom:24px}.eyebrow{font-size:10px;color:var(--brand);font-weight:700;letter-spacing:.12em}.page-header h1{margin:6px 0}.page-header p{margin:0;color:var(--text-muted)}button.primary{height:40px;border:0;border-radius:6px;padding:0 16px;background:var(--brand);color:white;font-weight:600}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.kpi{height:112px;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);display:flex;align-items:center;gap:14px;padding:16px}.kpi-icon{width:44px;height:44px;border-radius:8px;display:grid;place-items:center;background:var(--brand-subtle);color:var(--brand);font-size:18px}.kpi span,.kpi small{display:block;color:var(--text-muted);font-size:11px}.kpi strong{display:block;font-size:26px;margin:5px 0}.kpi small.positive{color:var(--success)}
    .dashboard-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}.card{border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);padding:20px}.card header{display:flex;justify-content:space-between;align-items:start}.card header h2{font-size:15px;margin:0 0 5px}.card header p{font-size:10px;color:var(--text-muted);margin:0}.more{border:0;background:transparent;color:var(--text-muted)}.donut-layout{height:180px;display:flex;align-items:center;justify-content:center;gap:48px}.donut{width:132px;height:132px;border-radius:50%;background:conic-gradient(var(--ap-h) 0 20%,var(--ap-m) 20% 68%,var(--ap-l) 68% 100%);display:grid;place-items:center}.donut:before{content:"";position:absolute;width:82px;height:82px;border-radius:50%;background:var(--surface-raised)}.donut span{z-index:1;text-align:center;font-size:24px;font-weight:700}.donut small{display:block;font-size:9px;color:var(--text-muted)}.legend{display:grid;gap:12px}.legend span{display:grid;grid-template-columns:10px 24px 40px;align-items:center;font-size:12px}.legend i{width:8px;height:8px;border-radius:50%}.legend i.h{background:var(--ap-h)}.legend i.m{background:var(--ap-m)}.legend i.l{background:var(--ap-l)}.legend strong{text-align:right}
    .bars{display:grid;gap:12px;margin-top:22px}.bars div{display:grid;grid-template-columns:100px 1fr 30px;align-items:center;gap:10px;font-size:11px}.bar-track{height:8px;background:var(--neutral-100);border-radius:5px}.bar-track i{display:block;height:100%;background:var(--brand);border-radius:5px}.bars strong{text-align:right}.recent,.resume{grid-column:1}.timeline{margin-top:14px}.timeline>div{position:relative;display:grid;grid-template-columns:12px 1fr 70px;gap:10px;padding:10px 0}.activity-dot{width:8px;height:8px;border-radius:50%;background:var(--brand);margin-top:5px}.timeline strong{font-size:12px}.timeline p{font-size:10px;color:var(--text-muted);margin:3px 0}.timeline time{text-align:right;font-size:10px;color:var(--text-muted)}.resume-body{display:flex;align-items:center;gap:12px;margin-top:18px}.doc-icon{width:38px;height:38px;border-radius:7px;background:var(--neutral-100);display:grid;place-items:center}.resume-body div{flex:1}.resume-body strong{font-size:12px}.resume-body p{font-size:10px;color:var(--text-muted);margin:4px 0}.resume-body button{border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--brand);height:34px;padding:0 10px}
    @media(max-width:1100px){.kpis{grid-template-columns:repeat(2,1fr)}}@media(max-width:760px){.kpis,.dashboard-grid{grid-template-columns:1fr}.recent,.resume{grid-column:1}.page-header{align-items:flex-start}.donut-layout{gap:20px}}
  `],
})
export class Dashboard {
  kpis=[{icon:'▤',label:'Documents actifs',value:'128',trend:'+12 cette semaine',trendPositive:true},{icon:'↻',label:'Révisions en attente',value:'7',trend:'3 nécessitent vérification',trendPositive:false},{icon:'✓',label:'Actions ouvertes',value:'34',trend:'5 échues',trendPositive:false},{icon:'!',label:'Risques AP = H',value:'8',trend:'À traiter prioritairement',trendPositive:false}];
  bars=[{label:'Ouvertes',value:72},{label:'En cours',value:56},{label:'Terminées',value:88},{label:'Échues',value:18}];
  activity=[{title:'Synoptique validé',detail:'Capot AR · Révision 02',time:'12:02'},{title:'Action créée',detail:'Contrôle périodique de la presse P-140',time:'Hier'},{title:'Article modifié',detail:'ST010679 · Désignation mise à jour',time:'Hier'}];
}
