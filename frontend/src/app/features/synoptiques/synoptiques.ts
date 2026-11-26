import { DatePipe } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { getSavedSynoptiques, SavedSynoptique } from './synoptique-library';

@Component({
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <div class="page">
      <header class="page-header">
        <div><div class="eyebrow">DOCUMENTS</div><h1>Synoptiques</h1><p>Chaînes de fabrication et flux de surveillance.</p></div>
        <a class="primary" [routerLink]="['/synoptiques','nouveau']">+ Nouveau synoptique</a>
      </header>
      @if (error()) { <div class="error" role="alert">{{ error() }}</div> }
      <section class="table-card">
        <table>
          <thead><tr><th>Référence</th><th>Désignation</th><th>Révision</th><th>Modifié</th><th></th></tr></thead>
          <tbody>
            @for (record of rows(); track record.id) {
              <tr>
                <td class="mono">{{ record.data.reference }}</td>
                <td><strong>{{ record.data.designation }}</strong><small>{{ record.data.formRef }}</small></td>
                <td>{{ record.data.revision }}</td>
                <td>{{ record.updatedAt | date:'dd/MM/yyyy HH:mm' }}</td>
                <td><a [routerLink]="['/synoptiques', record.id]">Ouvrir</a></td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">Aucun synoptique enregistré. Créez-en un et enregistrez-le pour le retrouver ici.</td></tr>
            }
          </tbody>
        </table>
      </section>
    </div>
  `,
  styles: [`
    .page{max-width:1600px;margin:auto}.page-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}.eyebrow{font-size:10px;color:var(--brand);font-weight:700}.page-header h1{margin:6px 0}.page-header p{color:var(--text-muted)}.primary{height:40px;border-radius:6px;background:var(--brand);color:white;padding:0 14px;display:inline-flex;align-items:center;text-decoration:none;font-size:12px}.table-card{border:1px solid var(--border);border-radius:10px;overflow:auto;background:var(--surface-raised)}table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid var(--border)}th{height:42px;font-size:10px;color:var(--text-muted);background:var(--neutral-50)}td{height:64px;font-size:12px}td strong,td small{display:block}td small{color:var(--text-muted);margin-top:4px}.mono{font-family:ui-monospace,monospace}.table-card td a{color:var(--brand);text-decoration:none}.empty{text-align:center;color:var(--text-muted);padding:30px}.error{padding:12px;border:1px solid var(--danger);border-radius:7px;color:var(--danger);margin-bottom:12px}@media(max-width:760px){.page-header{align-items:flex-start;gap:12px;flex-direction:column}}
  `]
})
export class Synoptiques implements OnInit {
  readonly rows = signal<SavedSynoptique[]>([]);
  readonly error = signal('');

  ngOnInit(): void {
    try {
      this.rows.set(getSavedSynoptiques());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de charger les synoptiques.');
    }
  }
}
