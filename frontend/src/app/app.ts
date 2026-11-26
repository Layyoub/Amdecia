import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { apiBaseUrl } from './core/auth/auth-api';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly router = inject(Router);
  readonly sidebarCollapsed = signal(this.readBoolean('amdecia-sidebar-collapsed'));
  readonly dark = signal(this.readTheme());
  readonly density = signal<'comfortable' | 'compact'>(this.readDensity());
  readonly textSize = signal(this.readTextSize());
  readonly commandOpen = signal(false);
  readonly search = signal('');
  readonly userMenuOpen = signal(false);
  readonly currentUser = signal<{ displayName: string; roles: string[] } | null>(null);
  readonly isLoginPage = signal(this.router.url.startsWith('/login'));

  constructor() {
    document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
    document.documentElement.dataset['density'] = this.density();
    this.applyTextSize();
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => {
        this.isLoginPage.set(event.urlAfterRedirects.startsWith('/login'));
        this.userMenuOpen.set(false);
        void this.loadCurrentUser();
      });
    void this.loadCurrentUser();
  }

  async loadCurrentUser(): Promise<void> {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/me`, { credentials: 'include' });
      if (response.ok) this.currentUser.set(await response.json() as { displayName: string; roles: string[] });
      else if (response.status === 401) this.currentUser.set(null);
    } catch {}
  }

  async logout(): Promise<void> {
    this.userMenuOpen.set(false);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/logout`, { method: 'POST', credentials: 'include' });
      if (!response.ok && response.status !== 401) throw new Error('La déconnexion a échoué.');
      this.currentUser.set(null);
      await this.router.navigate(['/login']);
    } catch {
      this.write('amdecia-logout-error', 'La déconnexion n’a pas pu être confirmée. Réessayez lorsque le serveur est disponible.');
      await this.router.navigate(['/login']);
    }
  }

  readonly navGroups: { title: string; items: { label: string; route: string; icon: string; future?: boolean }[] }[] = [
    { title: 'Pilotage', items: [{ label: 'Tableau de bord', route: '/tableau-de-bord', icon: 'grid' }] },
    { title: 'Documents', items: [
      { label: 'Articles', route: '/articles', icon: 'file' },
      { label: 'Synoptiques', route: '/synoptiques', icon: 'diagram' },
      { label: 'Plans de surveillance', route: '/plans-surveillance', icon: 'table' },
      { label: 'AMDEC processus', route: '/amdec', icon: 'risk' }
    ] },
    { title: 'Suivi', items: [
      { label: 'Actions', route: '/phase-4-actions', icon: 'check' },
      { label: 'Revues et approbations', route: '/phase-4-reviews', icon: 'review' }
    ] },
    { title: 'Référentiels', items: [
      { label: 'Catalogue des étapes', route: '/catalogue', icon: 'catalog' },
      { label: 'Équipes', route: '/equipe', icon: 'users' },
      { label: 'Clients', route: '/clients', icon: 'building' }
    ] },
    { title: 'Administration', items: [
      { label: 'Utilisateurs', route: '/utilisateurs', icon: 'users' },
      { label: 'Paramètres', route: '/parametres', icon: 'settings' }
    ] }
  ];

  toggleSidebar(): void {
    this.sidebarCollapsed.update(value => !value);
    this.write('amdecia-sidebar-collapsed', String(this.sidebarCollapsed()));
  }

  toggleTheme(): void {
    this.dark.update(value => !value);
    document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
    this.write('amdecia-theme', this.dark() ? 'dark' : 'light');
  }

  toggleDensity(): void {
    this.density.update(value => value === 'comfortable' ? 'compact' : 'comfortable');
    document.documentElement.dataset['density'] = this.density();
    this.write('amdecia-density', this.density());
  }

  decreaseTextSize(): void {
    this.setTextSize(this.textSize() - 10);
  }

  increaseTextSize(): void {
    this.setTextSize(this.textSize() + 10);
  }

  resetTextSize(): void {
    this.setTextSize(100);
  }

  openCommand(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.commandOpen.set(true);
    }
  }

  private readBoolean(key: string): boolean {
    try { return localStorage.getItem(key) === 'true'; } catch { return false; }
  }

  private readTheme(): boolean {
    try {
      const saved = localStorage.getItem('amdecia-theme');
      return saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    } catch { return false; }
  }

  private readDensity(): 'comfortable' | 'compact' {
    try { return localStorage.getItem('amdecia-density') === 'compact' ? 'compact' : 'comfortable'; } catch { return 'comfortable'; }
  }

  private readTextSize(): number {
    try {
      const saved = Number(localStorage.getItem('amdecia-text-size'));
      return [80, 90, 100, 110, 120, 130].includes(saved) ? saved : 100;
    } catch {
      return 100;
    }
  }

  private setTextSize(size: number): void {
    this.textSize.set(Math.max(80, Math.min(130, size)));
    this.applyTextSize();
    this.write('amdecia-text-size', String(this.textSize()));
  }

  private applyTextSize(): void {
    document.documentElement.style.setProperty('zoom', `${this.textSize()}%`);
  }

  private write(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch {}
  }
}
