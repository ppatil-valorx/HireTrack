import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  combineLatest,
  
  distinctUntilChanged,

  map,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { JobService } from '../job.service';
import { JobDetail } from '../job.models';
import { getJobApplyUrl, getJobDetailsUrl, getSafeReturnUrl } from '../job-navigation';
import { AuthService } from '../../../core/auth/auth.service';
import { CandidateApplicationsService } from '../../candidate/applications/services/candidate-applications.service';
import { BackButton } from '../../../core/navigation/back-button/back-button';
import { ConfirmationDialog } from '../../../core/confirmation/confirmation-dialog';
import { ToastService } from '../../../core/notifications/toast.service';
import { catchError, EMPTY, finalize, tap } from 'rxjs';

type JobDetailsState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; job: JobDetail };

function isJobNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }

  const response = error.error as { code?: unknown } | null;
  return response?.code === 'NOT_FOUND';
}

function getErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const response = error.error as { message?: unknown } | null;
    if (typeof response?.message === 'string') {
      return response.message;
    }
  }

  return 'Job details could not be loaded. Please try again.';
}

@Component({
  selector: 'app-job-details',
  imports: [BackButton, ConfirmationDialog, DatePipe, RouterLink],
  templateUrl: './job-details.html',
  styleUrl: './job-details.scss',
})
export class JobDetails implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly jobService = inject(JobService);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly candidateApplications = inject(CandidateApplicationsService);
  private readonly retryRequests = new Subject<void>();
  readonly isActing = signal(false);
  readonly pendingDelete = signal(false);
  readonly actionError = signal('');
  readonly statusOverride = signal<'open' | 'closed' | null>(null);
  readonly canShowApplyAction = computed(() => {
    const currentUser = this.authService.currentUser();
    return currentUser === null || currentUser.role === 'candidate';
  });
  readonly canManageApplicants = computed(() => {
    const currentUser = this.authService.currentUser();
    const state = this.detailState();
    return (
      currentUser?.role === 'recruiter' &&
      state.status === 'loaded' &&
      state.job.recruiter?.id === currentUser.id
    );
  });
  readonly returnUrl = toSignal(
    this.route.queryParamMap.pipe(
      map((params) =>
        getSafeReturnUrl(
          params.get('returnUrl') ?? params.get('listingUrl') ?? this.defaultReturnUrl(),
        ),
      ),
    ),
    {
      initialValue: getSafeReturnUrl(
        this.route.snapshot.queryParamMap.get('returnUrl') ??
          this.route.snapshot.queryParamMap.get('listingUrl') ??
          this.defaultReturnUrl(),
      ),
    },
  );
  readonly returnUrlTree = computed(() => this.router.parseUrl(this.returnUrl()));
  readonly backFallbackUrl = computed(() => this.defaultReturnUrl());
  readonly returnLinkLabel = computed(() =>
    this.returnUrl().split(/[?#]/, 1)[0] === '/recruiter'
      ? 'Back to recruiter dashboard'
      : 'Back to job listings',
  );

  readonly detailState = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
      ),
      this.retryRequests.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([jobId]) => {
        if (!jobId || !/^[1-9]\d*$/.test(jobId)) {
          return of<JobDetailsState>({ status: 'not-found' });
        }

        return this.jobService.getJobById(Number(jobId)).pipe(
          map((job): JobDetailsState => ({ status: 'loaded', job })),
          catchError((error: unknown) =>
            of<JobDetailsState>(
              isJobNotFound(error)
                ? { status: 'not-found' }
                : { status: 'error', message: getErrorMessage(error) },
            ),
          ),
          startWith<JobDetailsState>({ status: 'loading' }),
        );
      }),
    ),
    { initialValue: { status: 'loading' } },
  );

  ngOnInit(): void {
    if (this.authService.currentUser()?.role === 'candidate') {
      this.candidateApplications
        .loadMyApplications()
        .pipe(
          catchError((error: unknown) => {
            console.error('Unable to load candidate application status.', error);
            return EMPTY;
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe();
    }
  }

  retry(): void {
    this.retryRequests.next();
  }

  applyForJob(jobId: number): void {
    const currentUser = this.authService.currentUser();
    if (!currentUser) {
      void this.router.navigate(['/login'], {
        queryParams: {
          returnUrl: getJobDetailsUrl(this.router, jobId, this.returnUrl()),
        },
      });
      return;
    }

    if (currentUser.role === 'candidate') {
      void this.router.navigateByUrl(getJobApplyUrl(this.router, jobId, this.returnUrl()));
    }
  }

  editJob(jobId: number): void {
    void this.router.navigate(['/recruiter/jobs', jobId, 'edit']);
  }

  closeJob(job: JobDetail): void {
    if (this.isActing() || job.status === 'closed') return;
    this.isActing.set(true);
    this.jobService.closeRecruiterJob(job.id).pipe(
      tap((updatedJob) => {
        this.statusOverride.set(updatedJob.status);
        this.toastService.success(`"${job.title}" was closed.`);
      }),
      catchError((error: unknown) => {
        this.toastService.error(getErrorMessage(error));
        return EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.isActing.set(false)),
    ).subscribe();
  }

  reopenJob(job: JobDetail): void {
    if (this.isActing() || this.currentJobStatus(job) === 'open') return;
    this.isActing.set(true);
    this.jobService.reopenRecruiterJob(job.id).pipe(
      tap((updatedJob) => {
        this.statusOverride.set(updatedJob.status);
        this.toastService.success(`"${job.title}" was reopened.`);
      }),
      catchError((error: unknown) => {
        this.toastService.error(getErrorMessage(error));
        return EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.isActing.set(false)),
    ).subscribe();
  }

  currentJobStatus(job: JobDetail): JobDetail['status'] {
    return this.statusOverride() ?? job.status;
  }

  requestDelete(): void {
    if (!this.isActing()) this.pendingDelete.set(true);
  }

  cancelDelete(): void {
    if (!this.isActing()) this.pendingDelete.set(false);
  }

  deleteJob(job: JobDetail): void {
    if (this.isActing()) return;
    this.isActing.set(true);
    this.jobService.deleteRecruiterJob(job.id).pipe(
      tap(() => {
        this.pendingDelete.set(false);
        this.toastService.success(`"${job.title}" was deleted.`);
        void this.router.navigate(['/recruiter']);
      }),
      catchError((error: unknown) => {
        this.toastService.error(getErrorMessage(error));
        return EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.isActing.set(false)),
    ).subscribe();
  }

  formatSalary(job: JobDetail): string {
    const formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    });
    return `${formatter.format(job.salaryMin)} - ${formatter.format(job.salaryMax)}`;
  }

  formatJobType(type: JobDetail['type']): string {
    return type === 'full-time'
      ? 'Full-time'
      : type === 'part-time'
        ? 'Part-time'
        : type === 'internship'
          ? 'Internship'
          : 'Contract';
  }

  private defaultReturnUrl(): string {
    return this.authService.currentUser()?.role === 'recruiter' ? '/recruiter' : '/jobs';
  }
}
