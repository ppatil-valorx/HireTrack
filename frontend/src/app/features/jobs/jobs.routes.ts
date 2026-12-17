import { Routes } from '@angular/router';

export const jobsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./job-list/job-list').then((component) => component.JobList),
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./job-details/job-details').then((component) => component.JobDetails),
  },
];
