import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { CandidateProfileService } from '../../../candidate/profile/services/candidate-profile.service';
import { ApplicationStage, CandidateInterview } from '../../../candidate/applications/models/application.models';
import { CandidateResume } from '../../../candidate/profile/models/candidate-profile.models';
import { BackButton } from '../../../../layout/navigation/back-button/back-button';
import {
  RECRUITER_APPLICANT_STAGES,
  RecruiterApplicationDetails,
} from '../../models/recruiter-applicant.models';
import { RecruiterApplicantsService } from '../../services/recruiter-applicants.service';
import { InterviewScheduler } from '../applicant-board/interview-scheduler/interview-scheduler';

type ApplicantDetailsState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; jobId: number; application: RecruiterApplicationDetails };

function isNotFound(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

function getApiMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Applicant details could not be loaded. Please try again.';
  }
  const response: unknown = error.error;
  return response &&
    typeof response === 'object' &&
    'message' in response &&
    typeof response.message === 'string'
    ? response.message
    : 'Applicant details could not be loaded. Please try again.';
}

@Component({
  selector: 'app-applicant-details',
  imports: [BackButton, CurrencyPipe, DatePipe, InterviewScheduler],
  templateUrl: './applicant-details.html',
  styleUrl: './applicant-details.scss',
})
export class ApplicantDetails {
  private readonly route = inject(ActivatedRoute);
  private readonly applicantsService = inject(RecruiterApplicantsService);
  private readonly profileService = inject(CandidateProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly retryRequests = new Subject<void>();
  readonly isInterviewSchedulerOpen = signal(false);
  readonly interviewBeingRescheduled = signal<CandidateInterview | null>(null);

  readonly state = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map((params) => ({
          jobId: Number(params.get('jobId')),
          applicationId: params.get('applicationId'),
        })),
      ),
      this.retryRequests.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([routeParams]) => {
        const { jobId, applicationId } = routeParams;
        if (!Number.isSafeInteger(jobId) || jobId < 1 || !applicationId) {
          return of<ApplicantDetailsState>({ status: 'not-found' });
        }

        return this.applicantsService.getApplicationDetails(applicationId).pipe(
          map((application): ApplicantDetailsState => {
            if (application.job?.id !== jobId) {
              return { status: 'not-found' };
            }
            return { status: 'loaded', jobId, application };
          }),
          catchError((error: unknown) =>
            of<ApplicantDetailsState>(
              isNotFound(error)
                ? { status: 'not-found' }
                : { status: 'error', message: getApiMessage(error) },
            ),
          ),
          startWith<ApplicantDetailsState>({ status: 'loading' }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ),
    { initialValue: { status: 'loading' } },
  );

  retry(): void {
    this.retryRequests.next();
  }

  openInterviewScheduler(): void {
    const currentState = this.state();
    if (
      currentState.status !== 'loaded' ||
      this.hasActiveInterview(currentState.application.interviews)
    ) {
      return;
    }
    this.interviewBeingRescheduled.set(null);
    this.isInterviewSchedulerOpen.set(true);
  }

  rescheduleInterview(interview: CandidateInterview): void {
    this.interviewBeingRescheduled.set(interview);
    this.isInterviewSchedulerOpen.set(true);
  }

  closeInterviewScheduler(): void {
    this.isInterviewSchedulerOpen.set(false);
    this.interviewBeingRescheduled.set(null);
  }

  onInterviewSaved(): void {
    this.closeInterviewScheduler();
    this.retryRequests.next();
  }

  canRescheduleInterview(interview: CandidateInterview): boolean {
    return interview.status !== 'cancelled' && Date.parse(interview.endAt) > Date.now();
  }

  hasActiveInterview(interviews: readonly CandidateInterview[]): boolean {
    return interviews.some((interview) => this.canRescheduleInterview(interview));
  }

  getStageLabel(stage: ApplicationStage): string {
    return RECRUITER_APPLICANT_STAGES.find((item) => item.value === stage)?.label ?? 'Withdrawn';
  }

  getResumeUrl(resume: CandidateResume): string {
    return this.profileService.getResumeUrl(resume);
  }
}
