import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiBaseUrl } from '../../core/auth/auth-api';

interface UserView {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  active: boolean;
  tenantId: string | null;
  tenantName: string | null;
}

interface AuditView {
  id: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

interface TenantView {
  id: string;
  name: string;
  code: string;
  active: boolean;
}

interface MaintenanceStatus {
  database: string;
  databaseProduct: string;
  activeUsers: number;
  tenants: number;
  articles: number;
  synoptiques: number;
  auditEvents: number;
  startedAt: string;
  checkedAt: string;
  heapUsedMb: number;
  heapMaxMb: number;
}

interface MaintenanceInfo {
  javaVersion: string;
  javaVendor: string;
  os: string;
  processors: number;
  timezone: string;
  profile: string;
  mode: string;
}

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page">
      <header class="page-header">
        <div><div class="eyebrow">ADMINISTRATION</div><h1>Back-office</h1><p>Gestion des utilisateurs, rôles, organisations et journalisation.</p></div>
        <button type="button" class="primary" (click)="showCreate.set(true)">+ Nouvel utilisateur</button>
      </header>

      @if (notice()) { <div class="notice">{{ notice() }}</div> }

      <section class="stats">
        <article><span>UTILISATEURS</span><strong>{{ users().length }}</strong><small>{{ activeCount() }} comptes actifs</small></article>
        <article><span>ORGANISATIONS</span><strong>{{ tenants().length }}</strong><small>Isolation des données</small></article>
        <article><span>ÉVÉNEMENTS</span><strong>{{ audit().length }}</strong><small>Journal d'activité</small></article>
      </section>
      <nav class="tabs" aria-label="Sections du back-office">
        <button type="button" [class.active]="tab() === 'users'" (click)="tab.set('users')">Utilisateurs</button>
        <button type="button" [class.active]="tab() === 'audit'" (click)="tab.set('audit')">Journalisation</button>
        @if (isSuperadmin()) {
          <button type="button" [class.active]="tab() === 'organizations'" (click)="tab.set('organizations')">Organisations</button>
          <button type="button" [class.active]="tab() === 'maintenance'" (click)="tab.set('maintenance')">Maintenance</button>
        }
      </nav>

      @if (tab() === 'users') {
      <div class="grid">
        <section class="panel">
          <header><div><h2>Utilisateurs</h2><p>Accès et responsabilités</p></div></header>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Utilisateur</th><th>Organisation</th><th>Rôle</th><th>Statut</th><th></th></tr></thead>
              <tbody>
                @for (user of users(); track user.id) {
                  <tr>
                    <td><div class="user"><span>{{ initials(user.displayName) }}</span><div><strong>{{ user.displayName }}</strong><small>{{ user.email }}</small></div></div></td>
                    <td>{{ user.tenantName || 'Non affecté' }}</td>
                    <td>
                      <select [ngModel]="user.roles[0]" (ngModelChange)="changeRole(user, $event)">
                        @for (role of roles; track role.value) { <option [value]="role.value">{{ role.label }}</option> }
                      </select>
                    </td>
                    <td><button type="button" class="status" [class.off]="!user.active" (click)="toggleUser(user)"><i></i>{{ user.active ? 'Actif' : 'Suspendu' }}</button></td>
                    <td><button type="button" class="remove" (click)="deleteUser(user)" [disabled]="currentUser()?.id === user.id">×</button></td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="empty">Aucun utilisateur chargé. Connectez-vous avec un compte administrateur.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <aside class="panel roles">
          <header><div><h2>Hiérarchie des rôles</h2><p>Principe du moindre privilège</p></div></header>
          @for (role of roles; track role.value) {
            <div class="role"><strong>{{ role.label }}</strong><span>{{ role.description }}</span></div>
          }
        </aside>
      </div>
      }

      @if (tab() === 'audit') {
      <section class="panel audit">
        <header><div><h2>Journalisation</h2><p>Créations, modifications, connexions et suppressions</p></div><button type="button" class="export" (click)="exportAudit()">Exporter CSV</button></header>
        <div class="audit-list">
          @for (event of audit(); track event.id) {
            <div class="event">
              <span class="action" [class]="event.action.toLowerCase()">{{ event.action }}</span>
              <div><strong>{{ event.actorName || 'Système' }}</strong><p>{{ event.details || event.entityType }}</p></div>
              <time>{{ formatDate(event.createdAt) }}</time>
            </div>
          } @empty {
            <div class="empty">Aucune activité enregistrée.</div>
          }
        </div>
      </section>
      }

      @if (tab() === 'organizations' && isSuperadmin()) {
      <section class="panel organizations">
        <header><div><h2>Organisations</h2><p>Gestion des tenants et isolation des données</p></div></header>
        <div class="tenant-layout">
          <div class="tenant-list">
            @for (tenant of tenants(); track tenant.id) {
              <article><span class="tenant-mark">{{ tenant.code.slice(0, 2) }}</span><div><strong>{{ tenant.name }}</strong><small>{{ tenant.code }}</small></div><span class="status" [class.off]="!tenant.active">{{ tenant.active ? 'Active' : 'Suspendue' }}</span></article>
            }
          </div>
          <form (submit)="createTenant($event)">
            <h3>Nouvelle organisation</h3>
            <label>Nom<input [(ngModel)]="tenantForm.name" name="tenantName" required /></label>
            <label>Code<input [(ngModel)]="tenantForm.code" name="tenantCode" required placeholder="Ex. DECO-TUNIS" /></label>
            <button type="submit" class="primary">Créer l'organisation</button>
          </form>
        </div>
      </section>
      }

      @if (tab() === 'maintenance' && isSuperadmin()) {
      <section class="panel maintenance">
        <header><div><h2>Maintenance système</h2><p>Diagnostic technique réservé au superadministrateur</p></div><button type="button" class="export" (click)="refresh()">Actualiser</button></header>
        @if (maintenance()) {
          <div class="maintenance-grid">
            <article><span>Base de données</span><strong [class.danger]="maintenance()?.database !== 'Disponible'">{{ maintenance()?.database }}</strong><small>{{ maintenance()?.databaseProduct }}</small></article>
            <article><span>Mémoire JVM</span><strong>{{ maintenance()?.heapUsedMb }} / {{ maintenance()?.heapMaxMb }} Mo</strong><small>Utilisation actuelle / maximum</small></article>
            <article><span>Démarrage API</span><strong>{{ formatDate(maintenance()?.startedAt || '') }}</strong><small>Dernier diagnostic {{ formatDate(maintenance()?.checkedAt || '') }}</small></article>
          </div>
          <div class="maintenance-counters">
            <div><strong>{{ maintenance()?.activeUsers }}</strong><span>Utilisateurs actifs</span></div>
            <div><strong>{{ maintenance()?.tenants }}</strong><span>Organisations</span></div>
            <div><strong>{{ maintenance()?.articles }}</strong><span>Articles</span></div>
            <div><strong>{{ maintenance()?.synoptiques }}</strong><span>Synoptiques</span></div>
            <div><strong>{{ maintenance()?.auditEvents }}</strong><span>Événements</span></div>
          </div>
        }
        @if (maintenanceInfo()) {
          <div class="environment">
            <h3>Environnement d'exécution</h3>
            <dl><div><dt>Java</dt><dd>{{ maintenanceInfo()?.javaVersion }} — {{ maintenanceInfo()?.javaVendor }}</dd></div><div><dt>Système</dt><dd>{{ maintenanceInfo()?.os }}</dd></div><div><dt>Processeurs</dt><dd>{{ maintenanceInfo()?.processors }}</dd></div><div><dt>Fuseau horaire</dt><dd>{{ maintenanceInfo()?.timezone }}</dd></div><div><dt>Profil</dt><dd>{{ maintenanceInfo()?.profile }}</dd></div></dl>
          </div>
        }
      </section>
      }

      @if (showCreate()) {
        <div class="overlay" (click)="showCreate.set(false)">
          <aside (click)="$event.stopPropagation()">
            <header><div><div class="eyebrow">NOUVEL ACCÈS</div><h2>Créer un utilisateur</h2></div><button type="button" (click)="showCreate.set(false)">×</button></header>
            <form (submit)="createUser($event)">
              <label>Nom complet<input [(ngModel)]="form.displayName" name="displayName" required /></label>
              <label>Adresse e-mail<input type="email" [(ngModel)]="form.email" name="email" required /></label>
              <label>Mot de passe provisoire<input type="password" [(ngModel)]="form.password" name="password" minlength="12" required /></label>
              <label>Rôle<select [(ngModel)]="form.role" name="role">@for (role of roles; track role.value) { <option [value]="role.value">{{ role.label }}</option> }</select></label>
              @if (currentUser()?.roles?.includes('SUPERADMIN')) {
                <label>Organisation<select [(ngModel)]="form.tenantId" name="tenant">@for (tenant of tenants(); track tenant.id) { <option [value]="tenant.id">{{ tenant.name }}</option> }</select></label>
              }
              <footer><button type="button" (click)="showCreate.set(false)">Annuler</button><button type="submit" class="primary">Créer le compte</button></footer>
            </form>
          </aside>
        </div>
      }
    </div>
  `,
  styles: [`
    .page{max-width:1500px;margin:auto}.page-header{display:flex;justify-content:space-between;align-items:end;margin-bottom:20px}.eyebrow{font-size:10px;color:var(--brand);font-weight:700;letter-spacing:.12em}.page-header h1{margin:6px 0}.page-header p{color:var(--text-muted);margin:0}.primary{height:40px;border:0;border-radius:6px;padding:0 14px;background:var(--brand);color:white}.notice{border:1px solid var(--border);border-radius:7px;background:var(--brand-subtle);color:var(--brand);padding:10px;margin-bottom:12px;font-size:11px}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}.stats article{height:104px;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);padding:16px}.stats span,.stats small{display:block;color:var(--text-muted);font-size:9px}.stats strong{display:block;font-size:26px;margin:8px 0}.grid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:12px}.panel{border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);overflow:hidden}.panel header{height:66px;padding:14px 16px;border-bottom:1px solid var(--border)}.panel header h2{font-size:14px;margin:0 0 4px}.panel header p{font-size:10px;color:var(--text-muted);margin:0}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{padding:10px 12px;border-bottom:1px solid var(--border);text-align:left;font-size:11px}th{height:40px;background:var(--neutral-50);color:var(--text-muted);font-size:9px;text-transform:uppercase}.user{display:flex;align-items:center;gap:8px}.user>span{width:32px;height:32px;border-radius:50%;background:var(--brand-subtle);color:var(--brand);display:grid;place-items:center;font-weight:700}.user strong,.user small{display:block}.user small{color:var(--text-muted);margin-top:3px}.table-wrap select{height:32px;border:1px solid var(--border);border-radius:5px;background:var(--surface-raised);color:var(--text);max-width:180px}.status{border:0;border-radius:20px;background:#dcf1e7;color:var(--success);height:28px;padding:0 8px;font-size:9px}.status i{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--success);margin-right:5px}.status.off{background:#fde4e7;color:var(--danger)}.status.off i{background:var(--danger)}.remove{width:28px;height:28px;border:1px solid var(--border);border-radius:5px;background:var(--surface-raised);color:var(--danger)}.empty{text-align:center;color:var(--text-muted);padding:30px}.roles{padding-bottom:8px}.role{min-height:54px;border-top:1px solid var(--border);display:flex;flex-direction:column;justify-content:center;padding:8px 14px}.role strong{font-size:11px}.role span{font-size:9px;color:var(--text-muted);margin-top:4px}.audit{margin-top:12px}.audit-list{max-height:260px;overflow:auto}.event{min-height:58px;border-bottom:1px solid var(--border);display:grid;grid-template-columns:92px 1fr 150px;align-items:center;padding:8px 12px}.event strong{font-size:11px}.event p{font-size:10px;color:var(--text-muted);margin:3px 0}.event time{font-size:10px;color:var(--text-muted);text-align:right}.action{width:max-content;border-radius:20px;background:var(--neutral-100);padding:5px 8px;font-size:8px;font-weight:700}.action.create{background:#dcf1e7;color:var(--success)}.action.update{background:#e5eefb;color:var(--info)}.action.delete{background:#fde4e7;color:var(--danger)}
    .overlay{position:fixed;inset:0;z-index:90;background:rgba(15,23,42,.38);display:flex;justify-content:flex-end}.overlay aside{width:480px;height:100%;background:var(--surface-raised);box-shadow:var(--shadow-3)}.overlay aside header{height:82px;padding:18px 22px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between}.overlay aside header h2{margin:5px 0}.overlay aside header button{border:0;background:transparent;font-size:22px}.overlay form{padding:22px}.overlay form label{display:grid;gap:7px;margin-bottom:14px;font-size:11px;font-weight:600}.overlay form input,.overlay form select{height:40px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--text);padding:0 10px}.overlay form footer{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}.overlay form footer button{height:38px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);padding:0 12px}.overlay form footer .primary{background:var(--brand);color:white;border-color:var(--brand)}
    .tabs{height:48px;display:flex;align-items:center;gap:4px;margin:4px 0 12px;border-bottom:1px solid var(--border)}.tabs button{height:40px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--text-muted);padding:0 12px;font-size:11px}.tabs button.active{border-bottom-color:var(--brand);color:var(--brand);font-weight:700}.export{height:32px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--brand);padding:0 10px}.audit>header,.maintenance>header{display:flex;justify-content:space-between;align-items:center}.organizations{margin-bottom:12px}.tenant-layout{display:grid;grid-template-columns:1fr 260px}.tenant-list article{min-height:68px;border-bottom:1px solid var(--border);display:grid;grid-template-columns:38px 1fr auto;align-items:center;gap:10px;padding:10px 14px}.tenant-mark{width:34px;height:34px;border-radius:8px;background:var(--brand-subtle);color:var(--brand);display:grid;place-items:center;font-size:10px;font-weight:700}.tenant-list strong,.tenant-list small{display:block}.tenant-list small{color:var(--text-muted);margin-top:3px}.tenant-layout form{border-left:1px solid var(--border);padding:16px}.tenant-layout form h3{font-size:13px;margin:0 0 14px}.tenant-layout form label{display:grid;gap:6px;font-size:10px;font-weight:600;margin-bottom:10px}.tenant-layout form input{height:38px;border:1px solid var(--border);border-radius:6px;background:var(--surface-raised);color:var(--text);padding:0 10px}.tenant-layout form button{width:100%;height:38px;margin-top:4px}.maintenance-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:12px}.maintenance-grid article{min-height:96px;border:1px solid var(--border);border-radius:8px;padding:12px}.maintenance-grid article span,.maintenance-grid article small{display:block;color:var(--text-muted);font-size:9px}.maintenance-grid article strong{display:block;font-size:16px;margin:10px 0}.maintenance-grid article strong.danger{color:var(--danger)}.maintenance-counters{display:grid;grid-template-columns:repeat(5,1fr);border-top:1px solid var(--border);border-bottom:1px solid var(--border)}.maintenance-counters div{min-height:72px;border-right:1px solid var(--border);display:flex;flex-direction:column;justify-content:center;align-items:center}.maintenance-counters strong{font-size:20px}.maintenance-counters span{font-size:9px;color:var(--text-muted);margin-top:5px}.environment{padding:16px}.environment h3{font-size:13px}.environment dl{margin:0}.environment dl div{min-height:36px;border-bottom:1px solid var(--border);display:grid;grid-template-columns:120px 1fr;align-items:center}.environment dt{font-size:10px;color:var(--text-muted)}.environment dd{margin:0;font-size:11px}
    @media(max-width:1100px){.grid{grid-template-columns:1fr}.roles{display:none}.maintenance-grid{grid-template-columns:1fr}.maintenance-counters{grid-template-columns:repeat(3,1fr)}.tenant-layout{grid-template-columns:1fr}}@media(max-width:760px){.stats{grid-template-columns:1fr}.page-header{align-items:flex-start}.event{grid-template-columns:82px 1fr}.event time{display:none}.overlay aside{width:100%}.tabs{overflow:auto}.tenant-layout form{border-left:0;border-top:1px solid var(--border)}.maintenance-counters{grid-template-columns:repeat(2,1fr)}}
  `]
})
export class Backoffice implements OnInit {
  readonly users = signal<UserView[]>([]);
  readonly audit = signal<AuditView[]>([]);
  readonly tenants = signal<TenantView[]>([]);
  readonly currentUser = signal<UserView | null>(null);
  readonly showCreate = signal(false);
  readonly notice = signal('');
  readonly tab = signal<'users' | 'audit' | 'organizations' | 'maintenance'>('users');
  readonly maintenance = signal<MaintenanceStatus | null>(null);
  readonly maintenanceInfo = signal<MaintenanceInfo | null>(null);
  readonly activeCount = () => this.users().filter(user => user.active).length;
  readonly isSuperadmin = () => this.currentUser()?.roles?.includes('SUPERADMIN') || false;

  readonly roles = [
    { value: 'SUPERADMIN', label: 'Superadministrateur', description: 'Toutes les organisations et fonctions système.' },
    { value: 'ADMIN', label: 'Administrateur', description: 'Gestion du site, des rôles et des utilisateurs.' },
    { value: 'BACKOFFICE', label: 'Back-office', description: 'Administration des données qualité.' },
    { value: 'EDITOR', label: 'Éditeur', description: 'Création et modification des documents.' },
    { value: 'VIEWER', label: 'Lecteur', description: 'Consultation uniquement.' }
  ];

  form = { displayName: '', email: '', password: '', role: 'EDITOR', tenantId: '' };
  tenantForm = { name: '', code: '' };

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    try {
      const [me, users, audit, tenants] = await Promise.all([
        fetch(`${apiBaseUrl}/auth/me`, { credentials: 'include' }),
        fetch(`${apiBaseUrl}/admin/users`, { credentials: 'include' }),
        fetch(`${apiBaseUrl}/admin/audit`, { credentials: 'include' }),
        fetch(`${apiBaseUrl}/admin/tenants`, { credentials: 'include' })
      ]);
      if (me.ok) this.currentUser.set(await me.json() as UserView);
      if (users.ok) this.users.set(await users.json() as UserView[]);
      if (audit.ok) this.audit.set(await audit.json() as AuditView[]);
      if (tenants.ok) this.tenants.set(await tenants.json() as TenantView[]);
      if (this.isSuperadmin()) {
        const [maintenance, maintenanceInfo] = await Promise.all([
          fetch(`${apiBaseUrl}/admin/maintenance/status`, { credentials: 'include' }),
          fetch(`${apiBaseUrl}/admin/maintenance/info`, { credentials: 'include' })
        ]);
        if (maintenance.ok) this.maintenance.set(await maintenance.json() as MaintenanceStatus);
        if (maintenanceInfo.ok) this.maintenanceInfo.set(await maintenanceInfo.json() as MaintenanceInfo);
      }
      if (!me.ok) this.notice.set('Connectez-vous avec un compte administrateur pour gérer le back-office.');
    } catch {
      this.notice.set('L’API back-office est indisponible.');
    }
  }

  initials(name: string): string {
    return name.split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  }

  async changeRole(user: UserView, role: string): Promise<void> {
    await this.updateUser(user, { roles: [role] });
  }

  async toggleUser(user: UserView): Promise<void> {
    await this.updateUser(user, { active: !user.active });
  }

  async deleteUser(user: UserView): Promise<void> {
    if (!confirm(`Supprimer définitivement ${user.displayName} ?`)) return;
    const response = await fetch(`${apiBaseUrl}/admin/users/${user.id}`, { method: 'DELETE', credentials: 'include' });
    this.notice.set(response.ok ? 'Utilisateur supprimé.' : 'Suppression refusée.');
    await this.refresh();
  }

  async createUser(event: Event): Promise<void> {
    event.preventDefault();
    const response = await fetch(`${apiBaseUrl}/admin/users`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: this.form.email, displayName: this.form.displayName, password: this.form.password, roles: [this.form.role], tenantId: this.form.tenantId || null })
    });
    this.notice.set(response.ok ? 'Utilisateur créé.' : 'Création refusée. Vérifiez les données.');
    if (response.ok) { this.showCreate.set(false); this.form = { displayName: '', email: '', password: '', role: 'EDITOR', tenantId: '' }; await this.refresh(); }
  }

  async createTenant(event: Event): Promise<void> {
    event.preventDefault();
    const response = await fetch(`${apiBaseUrl}/admin/tenants`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.tenantForm)
    });
    this.notice.set(response.ok ? 'Organisation créée.' : 'Création de l’organisation refusée.');
    if (response.ok) { this.tenantForm = { name: '', code: '' }; await this.refresh(); }
  }

  async exportAudit(): Promise<void> {
    const response = await fetch(`${apiBaseUrl}/admin/audit/export`, { credentials: 'include' });
    if (!response.ok) { this.notice.set('Export du journal refusé.'); return; }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'journal-amdecia.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private async updateUser(user: UserView, patch: Partial<UserView>): Promise<void> {
    const response = await fetch(`${apiBaseUrl}/admin/users/${user.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    this.notice.set(response.ok ? 'Utilisateur mis à jour.' : 'Modification refusée.');
    await this.refresh();
  }

  formatDate(value: string): string {
    if (!value) return '';
    const date = new Date(value);
    return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }
}
