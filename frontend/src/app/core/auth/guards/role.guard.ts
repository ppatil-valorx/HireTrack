import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth.service';
import { UserRole } from '../models/auth.models';

export const roleGuard: CanActivateFn = async (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  await authService.initialize();
  const allowedRoles = route.data['allowedRoles'] as UserRole[] | undefined;
  const currentUser = authService.currentUser();

  if (!authService.isAuthenticated() || !currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url },
    });
  }

  if (!allowedRoles?.includes(currentUser.role)) {
    return router.createUrlTree(['/no-access']);
  }

  return true;
};
