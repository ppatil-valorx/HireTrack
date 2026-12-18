import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { JobDetail } from '../../../../jobs/job.models';
import { JobService } from '../../../../jobs/job.service';
import { CandidateProfileService } from '../../../profile/services/candidate-profile.service';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';

interface ApiFailure {
  code: string;
  message: string;
  details?: unknown;
}

function getApiFailure(error: unknown): ApiFailure | null {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  const body: unknown = error.error;
  if (
    !body ||
    typeof body !== 'object' ||
    !('code' in body) ||
    typeof body.code !== 'string' ||
    !('message' in body) ||
    typeof body.message !== 'string'
  ) {
    return null;
  }
  return {
    code: body.code,
    message: body.message,
    ...('details' in body ? { details: body.details } : {}),
  };
}

@Component({
  selector: 'app-apply-to-job',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './apply-to-job.html',
  styleUrl: './apply-to-job.scss',
})
export class ApplyToJob implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly jobService = inject(JobService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly profileService = inject(CandidateProfileService);
  private readonly applicationsService = inject(CandidateApplicationsService);

  readonly job = signal<JobDetail | null>(null);
  readonly jobState = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly profileState = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly isSubmitting = signal(false);
  readonly submissionError = signal('');
  readonly isEligible = computed(
    () => (this.profileService.profile()?.completeness.percent ?? 0) >= 70,
  );
  readonly applicationForm = this.formBuilder.nonNullable.group({
    resumeId: ['', Validators.required],
    coverNote: ['', Validators.maxLength(500)],
  });

  private readonly jobId = Number(this.route.snapshot.paramMap.get('jobId'));

  ngOnInit(): void {
    if (!Number.isSafeInteger(this.jobId) || this.jobId < 1) {
      this.jobState.set('error');
      return;
    }

    this.jobService.getJobById(this.jobId).subscribe({
      next: (job) => {
        this.job.set(job);
        this.jobState.set('loaded');
      },
      error: () => this.jobState.set('error'),
    });

    this.profileService.loadProfile().subscribe({
      next: () => this.profileState.set('loaded'),
      error: () => this.profileState.set('error'),
    });

    if (this.authService.currentUser()?.role === 'candidate') {
      this.applicationsService.loadMyApplications().subscribe({
        error: (error: unknown) =>
          this.submissionError.set(
            getApiFailure(error)?.message ??
              'Application status could not be checked. The server will still verify duplicates.',
          ),
      });
    }
  }

  submitApplication(): void {
    this.submissionError.set('');
    if (this.applicationForm.invalid || this.isSubmitting()) {
      this.applicationForm.markAllAsTouched();
      return;
    }

    if (!this.isEligible()) {
      this.submissionError.set('Your profile must be at least 70% complete before you can apply.');
      return;
    }

    const job = this.job();
    if (!job || job.status !== 'open') {
      this.submissionError.set('This job is no longer accepting applications.');
      return;
    }

    if (this.applicationsService.hasApplied(this.jobId)) {
      this.submissionError.set('You have already applied for this job.');
      return;
    }

    const formValue = this.applicationForm.getRawValue();
    this.isSubmitting.set(true);
    this.applicationsService
      .createApplication(this.jobId, {
        resumeId: formValue.resumeId,
        ...(formValue.coverNote.trim() ? { coverNote: formValue.coverNote.trim() } : {}),
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (application) => {
          this.toastService.success('Your application has been submitted.');
          void this.router.navigate(['/candidate/applications', application.id]);
        },
        error: (error: unknown) => this.handleSubmissionError(error),
      });
  }

  private handleSubmissionError(error: unknown): void {
    const failure = getApiFailure(error);
    if (failure?.code === 'PROFILE_INCOMPLETE') {
      this.submissionError.set(failure.message);
      this.profileState.set('loading');
      this.profileService.loadProfile().subscribe({
        next: () => this.profileState.set('loaded'),
        error: () => this.profileState.set('error'),
      });
      return;
    }

    if (failure?.code === 'ALREADY_APPLIED') {
      this.submissionError.set(failure.message);
      this.applicationsService.loadMyApplications(true).subscribe({
        error: () =>
          this.submissionError.set(
            'You have already applied, but your application details could not be refreshed.',
          ),
      });
      return;
    }

    if (failure?.code === 'JOB_CLOSED') {
      this.job.update((currentJob) =>
        currentJob ? { ...currentJob, status: 'closed' } : currentJob,
      );
    }

    this.submissionError.set(failure?.message ?? 'Your application could not be submitted.');
  }
}
