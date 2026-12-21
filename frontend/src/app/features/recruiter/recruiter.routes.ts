import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards/role.guard';
import { jobFormCanDeactivateGuard } from './guards/job-form-can-deactivate.guard';

const RECRUITER_ROLE_DATA = { allowedRoles: ['recruiter'] };

export const recruiterRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [roleGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('./components/recruiter-dashboard/recruiter-dashboard').then(
        (component) => component.RecruiterDashboard,
      ),
  },
  {
    path: 'jobs/new',
    canActivate: [roleGuard],
    canDeactivate: [jobFormCanDeactivateGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('./components/job-form/job-form').then((component) => component.JobForm),
  },
  {
    path: 'jobs/:jobId/edit',
    canActivate: [roleGuard],
    canDeactivate: [jobFormCanDeactivateGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('./components/job-form/job-form').then((component) => component.JobForm),
  },
];
