import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards/role.guard';
import { profileCanDeactivateGuard } from './profile/guards/profile-can-deactivate.guard';

const CANDIDATE_ROLE_DATA = { allowedRoles: ['candidate'] };

export const candidateRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'profile',
  },
  {
    path: 'profile',
    canActivate: [roleGuard],
    canDeactivate: [profileCanDeactivateGuard],
    data: CANDIDATE_ROLE_DATA,
    loadComponent: () =>
      import('./profile/components/candidate-profile/candidate-profile').then(
        (component) => component.CandidateProfile,
      ),
  },
  {
    path: 'applications',
    pathMatch: 'full',
    canActivate: [roleGuard],
    data: CANDIDATE_ROLE_DATA,
    loadComponent: () =>
      import('./applications/components/my-applications/my-applications').then(
        (component) => component.MyApplications,
      ),
  },
  {
    path: 'interviews',
    canActivate: [roleGuard],
    data: CANDIDATE_ROLE_DATA,
    loadComponent: () =>
      import('./interviews/components/upcoming-interviews/upcoming-interviews').then(
        (component) => component.UpcomingInterviews,
      ),
  },
  {
    path: 'applications/:applicationId',
    canActivate: [roleGuard],
    data: CANDIDATE_ROLE_DATA,
    loadComponent: () =>
      import('./applications/components/application-details/application-details').then(
        (component) => component.ApplicationDetails,
      ),
  },
  {
    path: 'apply/:jobId',
    canActivate: [roleGuard],
    data: CANDIDATE_ROLE_DATA,
    loadComponent: () =>
      import('./applications/components/apply-to-job/apply-to-job').then(
        (component) => component.ApplyToJob,
      ),
  },
];
