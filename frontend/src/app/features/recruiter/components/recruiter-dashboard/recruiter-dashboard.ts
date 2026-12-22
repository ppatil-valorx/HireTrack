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

type DashboardAction =
  { type: 'close'; job: RecruiterJob } | { type: 'delete'; job: RecruiterJob } | null;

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

  requestClose(job: RecruiterJob): void {
    if (this.isActing()) {
      return;
    }
    this.actionError.set('');
    this.action.set({ type: 'close', job });
  }

  openJobDetails(job: RecruiterJob, event: MouseEvent): void {
    if (this.isInteractiveTarget(event.target)) {
      return;
    }

    void this.router.navigate(['/recruiter/jobs', job.id, 'details'], {
      queryParams: { returnUrl: '/recruiter' },
    });
  }

  onJobCardKeydown(job: RecruiterJob, event: KeyboardEvent): void {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) {
      return;
    }

    event.preventDefault();
    void this.router.navigate(['/recruiter/jobs', job.id, 'details'], {
      queryParams: { returnUrl: '/recruiter' },
    });
  }

  requestDelete(job: RecruiterJob): void {
    if (this.isActing()) {
      return;
    }
    this.actionError.set('');
    this.action.set({ type: 'delete', job });
  }

  cancelAction(): void {
    if (!this.isActing()) {
      this.action.set(null);
      this.actionError.set('');
    }
  }

  confirmAction(): void {
    const currentAction = this.action();
    if (!currentAction || this.isActing()) {
      return;
    }

    this.isActing.set(true);
    this.actionError.set('');

    if (currentAction.type === 'close') {
      this.jobService
        .closeRecruiterJob(currentAction.job.id)
        .pipe(
          tap((updatedJob) => this.updateJob(updatedJob)),
          tap(() => {
            this.action.set(null);
            this.toastService.success(`"${currentAction.job.title}" was closed.`);
          }),
          catchError((error: unknown) => {
            this.actionError.set(getApiFailure(error)?.message ?? 'The job could not be closed.');
            return EMPTY;
          }),
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.isActing.set(false)),
        )
        .subscribe();
      return;
    }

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
          this.actionError.set(
            failure?.code === 'JOB_HAS_APPLICATIONS'
              ? failure.message
              : (failure?.message ?? 'The job could not be deleted.'),
          );
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isActing.set(false)),
      )
      .subscribe();
  }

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

  actionTitle(): string {
    const currentAction = this.action();
    return currentAction?.type === 'delete' ? 'Delete job permanently?' : 'Close this job?';
  }

  actionMessage(): string {
    const currentAction = this.action();
    if (!currentAction) {
      return '';
    }
    if (currentAction.type === 'delete') {
      return `Deleting "${currentAction.job.title}" is permanent and cannot be undone.`;
    }
    return `Closing "${currentAction.job.title}" will stop candidates from applying.`;
  }

  actionConfirmLabel(): string {
    return this.action()?.type === 'delete' ? 'Delete job' : 'Close job';
  }

  private updateJob(updatedJob: RecruiterJob): void {
    this.jobs.update((jobs) => jobs.map((job) => (job.id === updatedJob.id ? updatedJob : job)));
  }

  private isInteractiveTarget(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.closest('button, a, input, select, textarea, [contenteditable="true"]') !== null
    );
  }
}
