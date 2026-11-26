import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { apiBaseUrl } from './auth-api';

export const authGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  try {
    const response = await fetch(`${apiBaseUrl}/auth/me`, { credentials: 'include' });
    if (response.ok) return true;
  } catch {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
