import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'tableau-de-bord' },
  { path: 'tableau-de-bord', loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard) },
  { path: 'articles', loadComponent: () => import('./features/articles/articles').then(m => m.Articles) },
  { path: 'synoptiques', loadComponent: () => import('./features/synoptiques/synoptiques').then(m => m.Synoptiques) },
  { path: 'synoptiques/:id', loadComponent: () => import('./features/synoptiques/editor').then(m => m.Editor) },
  { path: 'plans-surveillance', loadComponent: () => import('./features/surveillance-plans/plans-surveillance').then(m => m.PlansSurveillance) },
  { path: 'plans-surveillance/nouveau', loadComponent: () => import('./features/surveillance-plans/surveillance-plan-editor').then(m => m.SurveillancePlanEditor) },
  { path: 'plans-surveillance/:id', loadComponent: () => import('./features/surveillance-plans/surveillance-plan-editor').then(m => m.SurveillancePlanEditor) },
  { path: 'amdec', loadComponent: () => import('./features/amdec-demo/amdec-demo').then(m => m.AmdecDemo) },
  { path: 'amdec/:id', loadComponent: () => import('./features/amdec-demo/amdec-demo').then(m => m.AmdecDemo) },
  { path: 'amdec-demo', redirectTo: 'amdec', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./features/login/login').then(m => m.Login) },
  { path: 'parametres', loadComponent: () => import('./features/settings/settings').then(m => m.Settings) },
  { path: 'ui-kit', loadComponent: () => import('./features/ui-kit/ui-kit').then(m => m.UiKit) },
  { path: '403', loadComponent: () => import('./features/errors/errors').then(m => m.Forbidden) },
  { path: '404', loadComponent: () => import('./features/errors/errors').then(m => m.NotFound) },
  { path: 'phase-2', redirectTo: 'plans-surveillance', pathMatch: 'full' },
  { path: 'phase-3', redirectTo: 'amdec', pathMatch: 'full' },
  { path: 'phase-4-actions', loadComponent: () => import('./features/phase-4-actions/actions').then(m => m.Actions) },
  { path: 'phase-4-reviews', loadComponent: () => import('./features/phase-4-actions/reviews').then(m => m.Reviews) },
  { path: 'catalogue', loadComponent: () => import('./features/errors/errors').then(m => m.FuturePhase) },
  { path: 'equipe', loadComponent: () => import('./features/errors/errors').then(m => m.FuturePhase) },
  { path: 'clients', loadComponent: () => import('./features/errors/errors').then(m => m.FuturePhase) },
  { path: 'utilisateurs', loadComponent: () => import('./features/backoffice/backoffice').then(m => m.Backoffice) },
  { path: '**', redirectTo: '404' }
];

for (const route of routes) {
  if (route.path && route.path !== 'login' && route.path !== '**' && !route.redirectTo) {
    route.canActivate = [authGuard];
  }
}
