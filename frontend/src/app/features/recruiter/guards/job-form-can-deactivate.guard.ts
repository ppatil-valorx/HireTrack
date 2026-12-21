import { CanDeactivateFn } from '@angular/router';
import { JobForm } from '../components/job-form/job-form';

export const jobFormCanDeactivateGuard: CanDeactivateFn<JobForm> = (component) =>
  component.canDeactivate();
