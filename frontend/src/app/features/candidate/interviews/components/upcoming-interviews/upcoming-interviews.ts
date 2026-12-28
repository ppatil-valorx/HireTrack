import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize, tap } from 'rxjs';
import { CandidateInterview } from '../../../../candidate/applications/models/application.models';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { BackButton } from '../../../../../layout/navigation/back-button/back-button';
import { CandidateInterviewResponseRequest } from '../../../../interviews/models/interview.models';
import { InterviewsService } from '../../../../interviews/services/interviews.service';

type PageState = 'loading' | 'loaded' | 'error';

const RESCHEDULE_REASONS = [
  {
    value: 'unavailable',
    label: 'Unavailable at scheduled time',
    message: "I won't be available at the scheduled time. Could we please reschedule?",
  },
  {
    value: 'prior-commitment',
    label: 'Prior commitment',
    message: 'I have a prior commitment at that time. Could we schedule the interview for another time?',
  },
  {
    value: 'afternoon',
    label: 'Request afternoon slot',
    message: 'Could we please reschedule the interview to an afternoon slot?',
  },
  {
    value: 'morning',
    label: 'Request morning slot',
    message: 'Could we please reschedule the interview to a morning slot?',
  },
  {
    value: 'personal',
    label: 'Personal reason',
    message: "Due to personal reasons, I won't be able to attend at the scheduled time. Could we reschedule?",
  },
  {
    value: 'technical',
    label: 'Technical issue',
    message: 'I am experiencing technical difficulties and would like to request a rescheduled interview.',
  },
] as const;

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && typeof error.error === 'object' && error.error !== null) {
    const message: unknown = 'message' in error.error ? error.error.message : null;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return fallback;
}

@Component({
  selector: 'app-upcoming-interviews',
  imports: [BackButton, DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './upcoming-interviews.html',
  styleUrl: './upcoming-interviews.scss',
})
export class UpcomingInterviews implements OnInit {
  private readonly interviewsService = inject(InterviewsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageState = signal<PageState>('loading');
  readonly pageError = signal('');
  readonly interviews = signal<CandidateInterview[]>([]);
  readonly busyInterviewIds = signal<ReadonlySet<string>>(new Set());
  readonly reschedulingInterview = signal<CandidateInterview | null>(null);
  readonly rescheduleReasons = RESCHEDULE_REASONS;
  readonly responseForm = new FormGroup({
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  ngOnInit(): void {
    this.loadInterviews();
  }

  loadInterviews(): void {
    this.pageState.set('loading');
    this.pageError.set('');
    this.interviewsService
      .getMyUpcomingInterviews()
      .pipe(
        tap((page) => {
          this.interviews.set(
            page.data.slice().sort((first, second) => Date.parse(first.startAt) - Date.parse(second.startAt)),
          );
          this.pageState.set('loaded');
        }),
        catchError((error: unknown) => {
          this.pageError.set(
            getErrorMessage(error, 'Your upcoming interviews could not be loaded. Please try again.'),
          );
          this.pageState.set('error');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  // /Checks whether a particular interview is currently processing.
  isBusy(interview: CandidateInterview): boolean {
    return this.busyInterviewIds().has(interview.id);
  }

  confirmInterview(interview: CandidateInterview): void {
    this.respond(interview, { response: 'confirm' });
  }

  openRescheduleRequest(interview: CandidateInterview): void {
    this.responseForm.reset({ reason: '' });
    this.reschedulingInterview.set(interview);
  }

  cancelRescheduleRequest(): void {
    this.reschedulingInterview.set(null);
    this.responseForm.reset({ reason: '' });
  }

  submitRescheduleRequest(): void {
    const interview = this.reschedulingInterview();
    this.responseForm.controls.reason.markAsTouched();
    if (!interview || this.responseForm.invalid || this.isBusy(interview)) {
      return;
    }
    const selectedReason = this.rescheduleReasons.find(
      (reason) => reason.value === this.responseForm.controls.reason.value,
    );
    if (!selectedReason) {
      this.responseForm.controls.reason.setErrors({ required: true });
      return;
    }
    this.respond(interview, {
      response: 'reschedule',
      note: selectedReason.message,
    });
  }

  private respond(interview: CandidateInterview, request: CandidateInterviewResponseRequest): void {
    if (this.isBusy(interview)) {
      return;
    }
    this.setBusy(interview.id, true);
    this.interviewsService
      .respond(interview.id, request)
      .pipe(
        tap((updatedInterview) => {
          this.interviews.update((current) =>
            current
              .map((item) => (item.id === updatedInterview.id ? updatedInterview : item))
              .filter((item) => item.status !== 'cancelled'),
          );
          this.cancelRescheduleRequest();
          this.toastService.success(
            request.response === 'confirm'
              ? 'Your interview is confirmed.'
              : 'Your reschedule request was sent to the recruiter.',
          );
        }),
        catchError((error: unknown) => {
          this.toastService.error(getErrorMessage(error, 'Your interview response could not be sent. Please try again.'));
          return EMPTY;
        }),
        // finalize(
        //   () => this.setBusy(interview.id, false)
        // ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private setBusy(interviewId: string, busy: boolean): void {
    this.busyInterviewIds.update((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(interviewId);
      } else {
        next.delete(interviewId);
      }
      return next;
    });
  }
}
