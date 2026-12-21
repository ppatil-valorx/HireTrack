import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  exhaustMap,
  map,
  merge,
  Observable,
  of,
  scan,
  Subject,
  switchMap,
  takeWhile,
  timer,
} from 'rxjs';
import { ApplicationWithdrawal } from '../application-withdrawal/application-withdrawal';
import { CandidateProfileService } from '../../../profile/services/candidate-profile.service';
import { ApplicationStage, CandidateApplication } from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';
import { getSafeReturnUrl } from '../../../../jobs/job-navigation';

const APPLICATION_REFRESH_INTERVAL_MS = 30_000;
const APPLICATION_PIPELINE: readonly ApplicationStage[] = [
  'applied',
  'screening',
  'interview',
  'offer',
  'hired',
];
const FINAL_APPLICATION_STAGES: readonly ApplicationStage[] = ['hired', 'rejected', 'withdrawn'];

type ApplicationDetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'loaded';
      application: CandidateApplication;
      refreshError: string | null;
    };

type ApplicationRefreshEvent =
  { type: 'loaded'; application: CandidateApplication } | { type: 'error'; message: string };

type ApplicationReturnDestination = {
  path: string;
  label:
    | 'Back to Jobs'
    | 'Back to recruiter dashboard'
    | 'Back to profile'
    | 'Back to application details'
    | 'Back to My Applications'
    | 'Back to application form';
};

function getApplicationReturnDestination(returnUrl: string | null): ApplicationReturnDestination {
  const path = getSafeReturnUrl(returnUrl);
  const basePath = path.split(/[?#]/, 1)[0].replace(/\/+$/, '');

  if (basePath === '/jobs' || /^\/jobs\/[1-9]\d*$/.test(basePath)) {
    return { path, label: 'Back to Jobs' };
  }
  if (basePath === '/recruiter') {
    return { path, label: 'Back to recruiter dashboard' };
  }
  if (basePath === '/candidate/profile') {
    return { path, label: 'Back to profile' };
  }
  if (basePath === '/candidate/apply' || /^\/candidate\/apply\/[1-9]\d*$/.test(basePath)) {
    return { path, label: 'Back to application form' };
  }
  if (basePath.startsWith('/candidate/applications/')) {
    return { path, label: 'Back to application details' };
  }
  if (basePath === '/candidate/applications') {
    return { path, label: 'Back to My Applications' };
  }
  return { path: '/jobs', label: 'Back to Jobs' };
}

function getApiMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  const response: unknown = error.error;
  if (
    response &&
    typeof response === 'object' &&
    'message' in response &&
    typeof response.message === 'string'
  ) {
    return response.message;
  }
  return fallback;
}

@Component({
  selector: 'app-application-details',
  imports: [ApplicationWithdrawal, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './application-details.html',
  styleUrl: './application-details.scss',
})
export class ApplicationDetails {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly applicationsService = inject(CandidateApplicationsService);
  readonly profileService = inject(CandidateProfileService);
  private readonly refreshRequests = new Subject<void>();

  readonly returnDestination = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => getApplicationReturnDestination(params.get('returnUrl'))),
    ),
    {
      initialValue: getApplicationReturnDestination(
        this.route.snapshot.queryParamMap.get('returnUrl'),
      ),
    },
  );
  readonly returnUrlTree = computed(() => this.router.parseUrl(this.returnDestination().path));
  readonly applicationPipeline = APPLICATION_PIPELINE;
  readonly detailState = toSignal(
    this.route.paramMap.pipe(
      map((params) => params.get('applicationId')),
      map((applicationId) => applicationId?.trim() ?? ''),
      switchMap((applicationId) => this.createRefreshStream(applicationId)),
    ),
    { initialValue: { status: 'loading' } as ApplicationDetailState },
  );

  isFinalStage(stage: ApplicationStage): boolean {
    return FINAL_APPLICATION_STAGES.includes(stage);
  }

  getStageLabel(stage: ApplicationStage): string {
    return stage[0].toLocaleUpperCase() + stage.slice(1);
  }

  getStageIndex(stage: ApplicationStage): number {
    return APPLICATION_PIPELINE.indexOf(stage);
  }

  retry(): void {
    this.refreshRequests.next();
  }

  private createRefreshStream(applicationId: string): Observable<ApplicationDetailState> {
    if (!applicationId) {
      return of({ status: 'error', message: 'The application ID is invalid.' });
    }

    return merge(timer(0, APPLICATION_REFRESH_INTERVAL_MS), this.refreshRequests).pipe(
      exhaustMap(() =>
        this.applicationsService.getApplication(applicationId).pipe(
          map((application): ApplicationRefreshEvent => ({
            type: 'loaded',
            application,
          })),
          catchError((error: unknown) =>
            of<ApplicationRefreshEvent>({
              type: 'error',
              message: getApiMessage(error, 'Application details could not be refreshed.'),
            }),
          ),
        ),
      ),
      scan(
        (state, event): ApplicationDetailState => {
          if (event.type === 'loaded') {
            return {
              status: 'loaded',
              application: event.application,
              refreshError: null,
            };
          }

          if (state.status === 'loaded') {
            return { ...state, refreshError: event.message };
          }

          return { status: 'error', message: event.message };
        },
        { status: 'loading' } as ApplicationDetailState,
      ),
      takeWhile(
        (state) => state.status !== 'loaded' || !this.isFinalStage(state.application.stage),
        true,
      ),
    );
  }
}
