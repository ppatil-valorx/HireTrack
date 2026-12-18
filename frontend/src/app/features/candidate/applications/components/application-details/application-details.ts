import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  exhaustMap,
  finalize,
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
import { ToastService } from '../../../../../core/notifications/toast.service';
import { CandidateProfileService } from '../../../profile/services/candidate-profile.service';
import {
  ApplicationStage,
  CandidateApplication,
} from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';

const APPLICATION_REFRESH_INTERVAL_MS = 30_000;
const APPLICATION_PIPELINE: readonly ApplicationStage[] = [
  'applied',
  'screening',
  'interview',
  'offer',
  'hired',
];
const FINAL_APPLICATION_STAGES: readonly ApplicationStage[] = [
  'hired',
  'rejected',
  'withdrawn',
];

type ApplicationDetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'loaded';
      application: CandidateApplication;
      refreshError: string | null;
    };

type ApplicationRefreshEvent =
  | { type: 'loaded'; application: CandidateApplication }
  | { type: 'error'; message: string };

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
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './application-details.html',
  styleUrl: './application-details.scss',
})
export class ApplicationDetails {
  private readonly route = inject(ActivatedRoute);
  private readonly applicationsService = inject(CandidateApplicationsService);
  readonly profileService = inject(CandidateProfileService);
  private readonly toastService = inject(ToastService);
  private readonly refreshRequests = new Subject<void>();

  readonly isWithdrawing = signal(false);
  readonly withdrawalError = signal('');
  readonly applicationPipeline = APPLICATION_PIPELINE;
  readonly detailState = toSignal(
    this.route.paramMap.pipe(
      map((params) => params.get('applicationId')),
      map((applicationId) => applicationId?.trim() ?? ''),
      switchMap((applicationId) => this.createRefreshStream(applicationId)),
    ),
    { initialValue: { status: 'loading' } as ApplicationDetailState },
  );

  canWithdraw(stage: ApplicationStage): boolean {
    return stage === 'applied' || stage === 'screening';
  }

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

  withdraw(application: CandidateApplication): void {
    if (!this.canWithdraw(application.stage) || this.isWithdrawing()) {
      return;
    }

    this.isWithdrawing.set(true);
    this.withdrawalError.set('');
    this.applicationsService
      .withdrawApplication(application.id)
      .pipe(finalize(() => this.isWithdrawing.set(false)))
      .subscribe({
        next: () => {
          this.toastService.success('Your application has been withdrawn.');
          this.refreshRequests.next();
        },
        error: (error: unknown) => {
          this.withdrawalError.set(
            getApiMessage(error, 'This application could not be withdrawn.'),
          );
        },
      });
  }

  private createRefreshStream(applicationId: string): Observable<ApplicationDetailState> {
    if (!applicationId) {
      return of({ status: 'error', message: 'The application ID is invalid.' });
    }

    return merge(timer(0, APPLICATION_REFRESH_INTERVAL_MS), this.refreshRequests).pipe(
      exhaustMap(() =>
        this.applicationsService.getApplication(applicationId).pipe(
          map(
            (application): ApplicationRefreshEvent => ({
              type: 'loaded',
              application,
            }),
          ),
          catchError((error: unknown) =>
            of<ApplicationRefreshEvent>({
              type: 'error',
              message: getApiMessage(error, 'Application details could not be refreshed.'),
            }),
          ),
        ),
      ),
      scan((state, event): ApplicationDetailState => {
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
      }, { status: 'loading' } as ApplicationDetailState),
      takeWhile(
        (state) =>
          state.status !== 'loaded' ||
          !this.isFinalStage(state.application.stage),
        true,
      ),
    );
  }
}
