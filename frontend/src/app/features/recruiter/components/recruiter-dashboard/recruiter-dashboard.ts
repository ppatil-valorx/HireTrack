import { DecimalPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, tap } from 'rxjs';
import { ConfirmationDialog } from '../../../../core/confirmation/confirmation-dialog';
import { ToastService } from '../../../../core/notifications/toast.service';
import { JobService } from '../../../jobs/job.service';
import { RecruiterJob } from '../../../jobs/job.models';

interface ApiFailure {
  code: string;
  message: string;
}

type DashboardAction = { type: 'delete'; job: RecruiterJob } | null;

function getApiFailure(error: unknown): ApiFailure | null {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  const body = error.error as { code?: unknown; message?: unknown };
  return typeof body.code === 'string' && typeof body.message === 'string'
    ? { code: body.code, message: body.message }
    : null;
}

@Component({
  selector: 'app-recruiter-dashboard',
  imports: [ConfirmationDialog, DecimalPipe, DatePipe, RouterLink],
  templateUrl: './recruiter-dashboard.html',
  styleUrl: './recruiter-dashboard.scss',
})
export class RecruiterDashboard implements OnInit {
  private readonly jobService = inject(JobService);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly jobs = signal<RecruiterJob[]>([]);
  readonly pageState = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly pageError = signal('');
  readonly action = signal<DashboardAction>(null);
  // /error while deleting a job.
  readonly actionError = signal('');
  readonly isActing = signal(false);

  readonly activeJobs = computed(() => this.jobs().filter((job) => job.status === 'open').length);
  readonly closedJobs = computed(() => this.jobs().filter((job) => job.status === 'closed').length);
  readonly expiredJobs = computed(
    () => this.jobs().filter((job) => job.closedReason === 'deadline-passed').length,
  );

  ngOnInit(): void {
    this.loadJobs();
  }

  // Fetches all jobs posted by the recruiter and updates the dashboard with the results or an error.
  loadJobs(): void {
    this.pageState.set('loading');
    this.pageError.set('');
    this.jobService
      .getRecruiterJobs()
      .pipe(
        tap((page) => {
          this.jobs.set(page.data);
          this.pageState.set('loaded');
        }),
        catchError((error: unknown) => {
          this.pageError.set(getApiFailure(error)?.message ?? 'Your jobs could not be loaded.');
          this.pageState.set('error');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  // Closes an active job posting through the API and updates its status in the dashboard.
  requestClose(job: RecruiterJob): void {
    if (this.isActing()) return;
    this.isActing.set(true);
    this.jobService.closeRecruiterJob(job.id).pipe(
      tap((updatedJob) => {
        this.updateJob(updatedJob);
        this.toastService.success(`"${job.title}" was closed.`);
      }),
      catchError((error: unknown) => {
        this.toastService.error(getApiFailure(error)?.message ?? 'The job could not be closed.');
        return EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.isActing.set(false)),
    ).subscribe();
  }

  // Opens the selected job's details page when the user clicks a non-interactive area of the job card.
  openJobDetails(job: RecruiterJob, event: MouseEvent): void {
    if (this.isInteractiveTarget(event.target)) {
      return;
    }

    void this.router.navigate(['/recruiter/jobs', job.id, 'details'], {
      queryParams: { returnUrl: '/recruiter' },
    });
  }

  // Opens the confirmation dialog before permanently deleting the selected job.
  requestDelete(job: RecruiterJob): void {
    if (this.isActing()) {
      return;
    }
    this.actionError.set('');
    this.action.set({ type: 'delete', job });
  }

  // Closes the deletion confirmation dialog and clears its error message when deletion is not in progress.
  cancelAction(): void {
    if (!this.isActing()) {
      this.action.set(null);
      this.actionError.set('');
    }
  }

  // Deletes the selected job after confirmation and removes it from the dashboard when successful.
  confirmAction(): void {
    const currentAction = this.action();
    if (!currentAction || this.isActing()) {
      return;
    }

    this.isActing.set(true);
    this.actionError.set('');

    this.jobService
      .deleteRecruiterJob(currentAction.job.id)
      .pipe(
        tap(() => {
          this.jobs.update((jobs) => jobs.filter((job) => job.id !== currentAction.job.id));
          this.action.set(null);
          this.toastService.success(`"${currentAction.job.title}" was deleted.`);
        }),
        catchError((error: unknown) => {
          const failure = getApiFailure(error);
          this.actionError.set(failure?.message ?? 'The job could not be deleted.');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isActing.set(false)),
      )
      .subscribe();
  }

  // Reopens a previously closed job posting through the API and updates its status in the dashboard.
  reopenJob(job: RecruiterJob): void {
    if (this.isActing()) {
      return;
    }
    this.isActing.set(true);
    this.jobService
      .reopenRecruiterJob(job.id)
      .pipe(
        tap((updatedJob) => {
          this.updateJob(updatedJob);
          this.toastService.success(`"${job.title}" was reopened.`);
        }),
        catchError((error: unknown) => {
          const failure = getApiFailure(error);
          this.toastService.error(failure?.message ?? 'The job could not be reopened.');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isActing.set(false)),
      )
      .subscribe();
  }

  // Returns the title displayed in the job deletion confirmation dialog.
  actionTitle(): string {
    return 'Delete job permanently?';
  }

  // Returns the confirmation message explaining the consequences of permanently deleting a job.
  actionMessage(): string {
    const currentAction = this.action();
    if (!currentAction) {
      return '';
    }
    return 'Are you sure you want to permanently delete this job? This action cannot be undone.';
  }

// Returns the label displayed on the confirmation dialog's delete button.
  actionConfirmLabel(): string {
    return 'Delete job';
  }

  // Replaces the old job data with the updated job returned by the API.
  private updateJob(updatedJob: RecruiterJob): void {
    this.jobs.update((jobs) => jobs.map((job) => (job.id === updatedJob.id ? updatedJob : job)));
  }

  // Checks whether a click originated from a button, link, or other interactive element inside the job card.
  private isInteractiveTarget(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.closest('button, a, input, select, textarea, [contenteditable="true"]') !== null
    );
  }
}
