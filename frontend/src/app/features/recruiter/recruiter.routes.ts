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
    path: 'jobs/:id/details',
    canActivate: [roleGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('../jobs/job-details/job-details').then((component) => component.JobDetails),
  },
  {
    path: 'jobs/:jobId/applicants/:applicationId',
    canActivate: [roleGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('./components/applicant-details/applicant-details').then(
        (component) => component.ApplicantDetails,
      ),
  },
  {
    path: 'jobs/:jobId/applicants',
    canActivate: [roleGuard],
    data: RECRUITER_ROLE_DATA,
    loadComponent: () =>
      import('./components/applicant-board/applicant-board').then(
        (component) => component.ApplicantBoard,
      ),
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
