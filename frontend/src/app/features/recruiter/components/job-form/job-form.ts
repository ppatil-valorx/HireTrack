import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, HostListener, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, finalize, tap } from 'rxjs';
import { ConfirmationDialog } from '../../../../core/confirmation/confirmation-dialog';
import { getApiErrorMessage } from '../../../../core/http/api-error.util';
import { ToastService } from '../../../../core/notifications/toast.service';
import { BackButton } from '../../../../layout/navigation/back-button/back-button';
import {
  EXPERIENCE_LEVEL_OPTIONS,
  JOB_TYPES,
  ExperienceLevel,
  JobDetail,
  JobType,
  RecruiterJobRequest,
} from '../../../jobs/job.models';
import { JobService } from '../../../jobs/job.service';

interface ApiFailure {
  code: string;
  fieldErrors?: Record<string, string>;
}

function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function validateSalaryRange(control: AbstractControl): ValidationErrors | null {
  const minimum = control.get('salaryMin')?.value;
  const maximum = control.get('salaryMax')?.value;
  return typeof minimum === 'number' && typeof maximum === 'number' && maximum <= minimum
    ? { salaryRangeInvalid: true }
    : null;
}

function validateWholeSalary(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 100_000_000
    ? null
    : { salaryInvalid: true };
}

function getApiFailure(error: unknown): ApiFailure | null {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  const body = error.error as {
    code?: unknown;
    message?: unknown;
    fieldErrors?: unknown;
  };
  return typeof body.code === 'string' && typeof body.message === 'string'
    ? {
        code: body.code,
        ...(body.fieldErrors && typeof body.fieldErrors === 'object'
          ? { fieldErrors: body.fieldErrors as Record<string, string> }
          : {}),
      }
    : null;
}

@Component({
  selector: 'app-job-form',
  imports: [BackButton, ConfirmationDialog, ReactiveFormsModule, RouterLink],
  templateUrl: './job-form.html',
  styleUrl: './job-form.scss',
})
export class JobForm implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly jobService = inject(JobService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly jobTypes = JOB_TYPES;
  readonly experienceLevels = EXPERIENCE_LEVEL_OPTIONS;
  readonly minimumDate = localDateString();
  readonly isEdit = signal(false);
  readonly pageState = signal<'loading' | 'loaded' | 'error'>('loaded');
  readonly pageError = signal('');
  readonly isSubmitting = signal(false);
  readonly submitError = signal('');
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly skills = signal<string[]>([]);
  readonly skillDraft = this.formBuilder.nonNullable.control('');
  readonly skillError = signal('');
  readonly showUnsavedDialog = signal(false);
  readonly hasUnsavedChanges = signal(false);

  readonly jobForm = this.formBuilder.nonNullable.group(
    {
      title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
      description: [
        '',
        [Validators.required, Validators.minLength(30), Validators.maxLength(5000)],
      ],
      location: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
      type: this.formBuilder.nonNullable.control<JobType>(JOB_TYPES[0], Validators.required),
      experienceLevel: this.formBuilder.nonNullable.control<ExperienceLevel>(
        EXPERIENCE_LEVEL_OPTIONS[0].value,
        Validators.required,
      ),
      salaryMin: this.formBuilder.nonNullable.control(0, [
        Validators.required,
        validateWholeSalary,
      ]),
      salaryMax: this.formBuilder.nonNullable.control(1, [
        Validators.required,
        validateWholeSalary,
      ]),
      lastDateToApply: ['', [Validators.required]],
    },
    { validators: validateSalaryRange },
  );

  private readonly jobId = Number(this.route.snapshot.paramMap.get('jobId'));
  private pendingNavigationDecision: ((shouldLeave: boolean) => void) | null = null;
  //baselineRequest stores a snapshot of the original job details.
  private baselineRequest: RecruiterJobRequest | null = null;

  ngOnInit(): void {
    this.jobForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.hasUnsavedChanges.set(true));

    if (this.route.snapshot.routeConfig?.path?.includes(':jobId')) {
      this.isEdit.set(true);
      this.loadJob();
    }
  }

  loadJob(): void {
    if (!Number.isSafeInteger(this.jobId) || this.jobId < 1) {
      this.pageState.set('error');
      this.pageError.set('The job ID is invalid.');
      return;
    }

    this.pageState.set('loading');
    this.jobService
      .getJobById(this.jobId)
      .pipe(
        tap((job) => this.populateForm(job)),
        catchError((error: unknown) => {
          this.pageError.set(getApiErrorMessage(error, 'This job could not be loaded.'));
          this.pageState.set('error');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  addSkill(): void {
    const skill = this.skillDraft.value.trim();
    this.skillError.set('');
    if (!skill) {
      this.skillError.set('Enter a skill.');
      return;
    }
    if (
      this.skills().some((current) => current.toLocaleLowerCase() === skill.toLocaleLowerCase())
    ) {
      this.skillError.set('That skill has already been added.');
      return;
    }
    if (this.skills().length >= 15) {
      this.skillError.set('You can add up to 15 skills.');
      return;
    }
    this.skills.update((skills) => [...skills, skill]);
    this.skillDraft.setValue('');
    this.hasUnsavedChanges.set(true);
  }

  removeSkill(skillToRemove: string): void {
    this.skills.update((skills) => skills.filter((skill) => skill !== skillToRemove));
    this.hasUnsavedChanges.set(true);
  }

  //This method handles both job creation and job updating.
  saveJob(): void {
    if (this.isSubmitting()) {
      return;
    }
    this.submitError.set('');
    this.fieldErrors.set({});

    if (this.jobForm.invalid) {
      this.jobForm.markAllAsTouched();
      return;
    }
    if (this.skills().length === 0) {
      this.skillError.set('Add at least one required skill.');
      return;
    }
    if (this.jobForm.controls.lastDateToApply.value < this.minimumDate) {
      this.submitError.set('Last date to apply cannot be in the past.');
      this.jobForm.controls.lastDateToApply.markAsTouched();
      return;
    }

    const value = this.jobForm.getRawValue();
    const request: RecruiterJobRequest = {
      title: value.title.trim(),
      description: value.description.trim(),
      location: value.location.trim(),
      type: value.type,
      experienceLevel: value.experienceLevel,
      salaryMin: value.salaryMin,
      salaryMax: value.salaryMax,
      skills: [...this.skills()],
      lastDateToApply: value.lastDateToApply,
    };

    if (this.isEdit() && this.isUnchanged(request)) {
      this.toastService.info('This job has no unsaved changes.');
      return;
    }

    this.isSubmitting.set(true);
    const operation = this.isEdit()
      ? this.jobService.updateRecruiterJob(this.jobId, this.createPatchRequest(request))
      : this.jobService.createRecruiterJob(request);

    operation
      .pipe(
        tap((job) => {
          this.toastService.success(
            this.isEdit() ? `"${job.title}" was updated.` : `"${job.title}" was created.`,
          );
          this.jobForm.markAsPristine();
          this.hasUnsavedChanges.set(false);
          void this.router.navigate(['/recruiter']);
        }),
        catchError((error: unknown) => {
          const failure = getApiFailure(error);
          this.submitError.set(getApiErrorMessage(error, 'The job could not be saved.'));
          this.fieldErrors.set(failure?.fieldErrors ?? {});
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe();
  }

  canDeactivate(): boolean | Observable<boolean> {
    if (!this.hasUnsavedChanges() && !this.jobForm.dirty) {
      return true;
    }
    this.showUnsavedDialog.set(true);
     return new Observable<boolean>((subscriber) => {
    this.pendingNavigationDecision = (shouldLeave) => {
      subscriber.next(shouldLeave);
      subscriber.complete();
    };
  });
  }

  resolveUnsavedNavigation(shouldLeave: boolean): void {
    this.showUnsavedDialog.set(false);
    this.pendingNavigationDecision?.(shouldLeave);
    this.pendingNavigationDecision = null;
  }

  @HostListener('window:beforeunload', ['$event'])
  handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges() || this.jobForm.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  private populateForm(job: JobDetail): void {
    this.jobForm.reset(
      {
        title: job.title,
        description: job.description,
        location: job.location,
        type: job.type,
        experienceLevel: job.experienceLevel,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        lastDateToApply: job.lastDateToApply,
      },
      { emitEvent: false },
    );
    this.skills.set([...job.skills]);
    this.jobForm.markAsPristine();
    this.hasUnsavedChanges.set(false);
    this.pageState.set('loaded');
    this.baselineRequest = {
      title: job.title,
      description: job.description,
      location: job.location,
      type: job.type,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      skills: [...job.skills],
      lastDateToApply: job.lastDateToApply,
    };
  }

  //To avoid unnecessary update API calls when the recruiter hasn't changed anything.
  private isUnchanged(request: RecruiterJobRequest): boolean {
    if (!this.baselineRequest) {
      return false;
    }
    return JSON.stringify(request) === JSON.stringify(this.baselineRequest);
  }

  private createPatchRequest(request: RecruiterJobRequest): Partial<RecruiterJobRequest> {
    const baseline = this.baselineRequest;
    if (!baseline) {
      return request;
    }
    const patch: Partial<RecruiterJobRequest> = {};
    if (request.title !== baseline.title) patch.title = request.title;
    if (request.description !== baseline.description) patch.description = request.description;
    if (request.location !== baseline.location) patch.location = request.location;
    if (request.type !== baseline.type) patch.type = request.type;
    if (request.experienceLevel !== baseline.experienceLevel)
      patch.experienceLevel = request.experienceLevel;
    if (request.salaryMin !== baseline.salaryMin) patch.salaryMin = request.salaryMin;
    if (request.salaryMax !== baseline.salaryMax) patch.salaryMax = request.salaryMax;
    if (JSON.stringify(request.skills) !== JSON.stringify(baseline.skills))
      patch.skills = request.skills;
    if (request.lastDateToApply !== baseline.lastDateToApply) {
      patch.lastDateToApply = request.lastDateToApply;
    }
    return patch;
  }
}
