import { CanDeactivateFn } from '@angular/router';
import { CandidateProfile } from '../components/candidate-profile/candidate-profile';

export const profileCanDeactivateGuard: CanDeactivateFn<CandidateProfile> = (component) =>
  component.canDeactivate();
