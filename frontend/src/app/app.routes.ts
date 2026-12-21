import { Routes } from '@angular/router';
import { Login } from './features/auth/components/login/login';
import { Register } from './features/auth/components/register/register';
import { authGuard } from './core/auth/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'jobs',
  },
  {
    path: 'jobs',
    loadChildren: () => import('./features/jobs/jobs.routes').then((feature) => feature.jobsRoutes),
  },
  {
    path: 'candidate',
    loadChildren: () =>
      import('./features/candidate/candidate.routes').then((feature) => feature.candidateRoutes),
  },
  {
    path: 'recruiter',
    loadChildren: () =>
      import('./features/recruiter/recruiter.routes').then((feature) => feature.recruiterRoutes),
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'register',
    component: Register,
  },
  {
    path: 'no-access',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./core/error-pages/no-access/no-access').then((page) => page.NoAccess),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./core/error-pages/not-found/not-found').then((page) => page.NotFound),
  },
];
