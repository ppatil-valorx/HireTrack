import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth.service';

export const candidateJobsGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  await authService.initialize();

  if (authService.isAuthenticated() && authService.currentUser()?.role === 'recruiter') {
    return router.createUrlTree(['/recruiter']);
  }

  return true;
};
