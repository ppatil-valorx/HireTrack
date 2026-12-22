import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, map, merge, of, switchMap, tap } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import {
  CandidateProfile as CandidateProfileData,
  CandidateProfileUpdate,
  ProfileEducation,
  ProfileEducationUpdate,
  ProfileExperience,
  ProfileExperienceUpdate,
} from '../../models/candidate-profile.models';
import { CandidateProfileService } from '../../services/candidate-profile.service';

type PersonalDetailsForm = FormGroup<{
  email: FormControl<string>;
  name: FormControl<string>;
  phone: FormControl<string>;
  location: FormControl<string>;
  headline: FormControl<string>;
}>;

type CandidateProfileForm = FormGroup<{
  personalDetails: PersonalDetailsForm;
  skillDraft: FormControl<string>;
  experienceEntries: FormArray<ExperienceForm>;
  educationEntries: FormArray<EducationForm>;
}>;

type ExperienceForm = FormGroup<{
  id: FormControl<string>;
  company: FormControl<string>;
  title: FormControl<string>;
  startDate: FormControl<string>;
  endDate: FormControl<string>;
  current: FormControl<boolean>;
  description: FormControl<string>;
}>;

type EducationForm = FormGroup<{
  id: FormControl<string>;
  institute: FormControl<string>;
  degree: FormControl<string>;
  fieldOfStudy: FormControl<string>;
  startYear: FormControl<number | null>;
  endYear: FormControl<number | null>;
  grade: FormControl<string>;
}>;

const MAX_RESUME_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_RESUMES = 5;
const MAX_SKILLS = 30;
const MAX_EXPERIENCE_ENTRIES = 20;
const MAX_EDUCATION_ENTRIES = 10;

function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function validateExperienceDates(control: AbstractControl): ValidationErrors | null {
  const startDate = String(control.get('startDate')?.value ?? '');
  const endDate = String(control.get('endDate')?.value ?? '');
  const isCurrent = control.get('current')?.value === true;
  const errors: ValidationErrors = {};
  const today = localDateString();

  if (!startDate) {
    errors['startDateRequired'] = true;
  } else if (startDate > today) {
    errors['startDateInFuture'] = true;
  }

  if (isCurrent && endDate) {
    errors['currentEndDateMustBeEmpty'] = true;
  } else if (!isCurrent && !endDate) {
    errors['endDateRequired'] = true;
  } else if (endDate && endDate > today) {
    errors['endDateInFuture'] = true;
  }

  if (!isCurrent && startDate && endDate && endDate < startDate) {
    errors['endDateBeforeStartDate'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
}

function validateEducationYears(control: AbstractControl): ValidationErrors | null {
  const startYear = control.get('startYear')?.value;
  const endYear = control.get('endYear')?.value;
  return typeof startYear === 'number' && typeof endYear === 'number' && endYear < startYear
    ? { endYearBeforeStart: true }
    : null;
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

function areValuesEqual(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

@Component({
  selector: 'app-candidate-profile',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './candidate-profile.html',
  styleUrl: './candidate-profile.scss',
})
export class CandidateProfile implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly profileService = inject(CandidateProfileService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentDate = localDateString();
  readonly currentYear = new Date().getFullYear();
  readonly personalForm: PersonalDetailsForm = this.formBuilder.nonNullable.group({
    email: this.formBuilder.nonNullable.control({ value: '', disabled: true }),
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
    phone: ['', [Validators.pattern(/^\d{10}$/)]],
    location: ['', [Validators.maxLength(60)]],
    headline: ['', [Validators.maxLength(120)]],
  });
  readonly experienceEntries = new FormArray<ExperienceForm>([]);
  readonly educationEntries = new FormArray<EducationForm>([]);
  readonly skillDraft = this.formBuilder.nonNullable.control('');
  readonly profileForm: CandidateProfileForm = new FormGroup({
    personalDetails: this.personalForm,
    skillDraft: this.skillDraft,
    experienceEntries: this.experienceEntries,
    educationEntries: this.educationEntries,
  });
  private readonly profileChangeRevision = signal(0);
  private readonly savedProfileSnapshot = signal<CandidateProfileData | null>(null);
  readonly skills = signal<string[]>([]);
  readonly skillError = signal('');
  readonly profileStatus = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly profileError = signal('');
  readonly saveError = signal('');
  readonly saveAttempted = signal(false);
  readonly isSaving = signal(false);
  readonly isUploadingResume = signal(false);
  readonly selectedResumeFile = signal<File | null>(null);
  readonly resumeError = signal('');
  readonly resumeToDelete = signal<string | null>(null);
  readonly isDeletingResume = signal(false);
  readonly hasUnsavedChanges = computed(() => {
    this.profileChangeRevision();
    this.skills();
    const savedProfile = this.savedProfileSnapshot();
    const currentProfile = this.profileService.profile();
    if (!savedProfile || !currentProfile) {
      return false;
    }

    const hasProfileFieldChanges = Object.keys(this.createProfileChanges(savedProfile)).length > 0;
    const savedResumeIds = savedProfile.resumes.map((resume) => resume.id);
    const currentResumeIds = currentProfile.resumes.map((resume) => resume.id);
    return hasProfileFieldChanges || !areValuesEqual(currentResumeIds, savedResumeIds);
  });
  readonly hasPendingChanges = computed(
    () => this.hasUnsavedChanges() || this.selectedResumeFile() !== null,
  );
  readonly showUnsavedChangesDialog = signal(false);
  readonly returnToApplicationUrl = this.getSafeReturnUrl();

  private pendingNavigationDecision: ((shouldLeave: boolean) => void) | null = null;

  ngOnInit(): void {
    merge(
      this.personalForm.valueChanges,
      this.experienceEntries.valueChanges,
      this.educationEntries.valueChanges,
    )
      .pipe(
        tap(() => this.profileChangeRevision.update((revision) => revision + 1)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.loadProfile();
  }

  loadProfile(): void {
    this.profileStatus.set('loading');
    this.profileError.set('');
    this.profileService
      .loadProfile()
      .pipe(
        tap((profile) => {
          this.setProfileForms(profile);
          this.profileStatus.set('loaded');
        }),
        catchError((error: unknown) => {
          this.profileError.set(getApiMessage(error, 'Your profile could not be loaded.'));
          this.profileStatus.set('error');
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
      this.skillError.set('Enter a skill before adding it.');
      return;
    }

    if (
      this.skills().some(
        (existingSkill) => existingSkill.toLocaleLowerCase() === skill.toLocaleLowerCase(),
      )
    ) {
      this.skillError.set('That skill has already been added.');
      return;
    }

    if (this.skills().length >= MAX_SKILLS) {
      this.skillError.set(`You can add up to ${MAX_SKILLS} skills.`);
      return;
    }

    this.skills.update((currentSkills) => [...currentSkills, skill]);
    this.skillDraft.setValue('');
  }

  removeSkill(skillToRemove: string): void {
    this.skills.update((currentSkills) => currentSkills.filter((skill) => skill !== skillToRemove));
  }

  addExperience(): void {
    if (this.experienceEntries.length >= MAX_EXPERIENCE_ENTRIES) {
      return;
    }

    this.experienceEntries.push(this.createExperienceForm());
  }

  removeExperience(index: number): void {
    this.experienceEntries.removeAt(index);
  }

  setCurrentEmployment(index: number, isCurrent: boolean): void {
    const entry = this.experienceEntries.at(index);
    entry.controls.current.setValue(isCurrent);
    if (isCurrent) {
      entry.controls.endDate.setValue('');
    }
  }

  addEducation(): void {
    if (this.educationEntries.length >= MAX_EDUCATION_ENTRIES) {
      return;
    }

    this.educationEntries.push(this.createEducationForm());
  }

  removeEducation(index: number): void {
    this.educationEntries.removeAt(index);
  }

  saveProfile(): void {
    if (this.isSaving()) {
      return;
    }

    this.saveAttempted.set(true);
    this.saveError.set('');
    this.skillError.set('');

    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const currentProfile = this.profileService.profile();
    if (!currentProfile) {
      this.saveError.set('Load your profile before saving changes.');
      return;
    }

    const changes = this.createProfileChanges(currentProfile);
    if (Object.keys(changes).length === 0) {
      const savedResumeIds = this.savedProfileSnapshot()?.resumes.map((resume) => resume.id) ?? [];
      const currentResumeIds = currentProfile.resumes.map((resume) => resume.id);
      this.setProfileForms(currentProfile);
      this.toastService.info(
        areValuesEqual(savedResumeIds, currentResumeIds)
          ? 'Your profile has no unsaved changes.'
          : 'Your resume changes have already been saved.',
      );
      return;
    }

    this.isSaving.set(true);
    this.profileService
      .updateProfile(changes)
      .pipe(
        tap((profile) => {
          this.setProfileForms(profile);
          this.saveAttempted.set(false);
          this.toastService.success('Your profile has been updated.', undefined, 'profile');
        }),
        catchError((error: unknown) => {
          this.saveError.set(getApiMessage(error, 'Your profile could not be saved.'));
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSaving.set(false)),
      )
      .subscribe();
  }

  onResumeFileSelected(event: Event): void {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const file = input.files?.[0] ?? null;
    input.value = '';
    this.resumeError.set('');
    this.selectedResumeFile.set(null);

    if (!file) {
      return;
    }

    if (!file.name.toLocaleLowerCase().endsWith('.pdf') || file.type !== 'application/pdf') {
      this.resumeError.set('Choose a PDF file.');
      return;
    }

    if (file.size > MAX_RESUME_SIZE_BYTES) {
      this.resumeError.set('The resume must be 2 MB or smaller.');
      return;
    }

    if ((this.profileService.profile()?.resumes.length ?? 0) >= MAX_RESUMES) {
      this.resumeError.set(`You can keep up to ${MAX_RESUMES} resumes. Delete one first.`);
      return;
    }

    this.selectedResumeFile.set(file);
  }

  uploadResume(): void {
    const file = this.selectedResumeFile();
    if (!file || this.isUploadingResume()) {
      return;
    }

    this.isUploadingResume.set(true);
    this.resumeError.set('');
    this.profileService
      .uploadResume(file)
      .pipe(
        switchMap((resume) =>
          this.profileService.loadProfile().pipe(
            map(() => resume),
            catchError((error: unknown) => {
              this.profileError.set(
                getApiMessage(
                  error,
                  'The resume was uploaded, but profile details did not refresh.',
                ),
              );
              return of(resume);
            }),
          ),
        ),
        tap(() => {
          this.selectedResumeFile.set(null);
          this.toastService.success('Your resume has been uploaded.');
        }),
        catchError((error: unknown) => {
          this.resumeError.set(getApiMessage(error, 'Your resume could not be uploaded.'));
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isUploadingResume.set(false)),
      )
      .subscribe();
  }

  requestResumeDeletion(resumeId: string): void {
    this.resumeToDelete.set(resumeId);
  }

  cancelResumeDeletion(): void {
    this.resumeToDelete.set(null);
  }

  deleteResume(resumeId: string): void {
    if (this.isDeletingResume()) {
      return;
    }

    this.isDeletingResume.set(true);
    this.resumeError.set('');
    this.profileService
      .deleteResume(resumeId)
      .pipe(
        switchMap(() =>
          this.profileService.loadProfile().pipe(
            catchError((error: unknown) => {
              this.profileError.set(
                getApiMessage(
                  error,
                  'The resume was deleted, but profile details did not refresh.',
                ),
              );
              return of(this.profileService.profile());
            }),
          ),
        ),
        tap(() => this.toastService.success('Your resume has been deleted.')),
        catchError((error: unknown) => {
          this.resumeError.set(getApiMessage(error, 'Your resume could not be deleted.'));
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isDeletingResume.set(false);
          this.resumeToDelete.set(null);
        }),
      )
      .subscribe();
  }

  formatFileSize(size: number): string {
    return `${(size / 1024).toFixed(0)} KB`;
  }

  canDeactivate(): boolean | Promise<boolean> {
    if (!this.authService.isAuthenticated()) {
      this.resolveUnsavedNavigation(true);
      return true;
    }

    if (!this.hasPendingChanges()) {
      return true;
    }

    if (this.pendingNavigationDecision) {
      return new Promise<boolean>((resolve) => {
        const previousDecision = this.pendingNavigationDecision;
        this.pendingNavigationDecision = (shouldLeave) => {
          previousDecision?.(shouldLeave);
          resolve(shouldLeave);
        };
      });
    }

    this.showUnsavedChangesDialog.set(true);
    return new Promise<boolean>((resolve) => {
      this.pendingNavigationDecision = resolve;
    });
  }

  resolveUnsavedNavigation(shouldLeave: boolean): void {
    this.showUnsavedChangesDialog.set(false);
    this.pendingNavigationDecision?.(shouldLeave);
    this.pendingNavigationDecision = null;
  }

  @HostListener('window:beforeunload', ['$event'])
  handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  }

  private setProfileForms(profile: CandidateProfileData): void {
    this.personalForm.reset(
      {
        email: profile.email,
        name: profile.name,
        phone: profile.phone,
        location: profile.location,
        headline: profile.headline,
      },
      { emitEvent: false },
    );
    this.experienceEntries.clear({ emitEvent: false });
    profile.experience.forEach((entry) =>
      this.experienceEntries.push(this.createExperienceForm(entry), { emitEvent: false }),
    );
    this.educationEntries.clear({ emitEvent: false });
    profile.education.forEach((entry) =>
      this.educationEntries.push(this.createEducationForm(entry), { emitEvent: false }),
    );
    this.skills.set([...profile.skills]);
    this.savedProfileSnapshot.set(profile);
    this.profileChangeRevision.update((revision) => revision + 1);
    this.saveAttempted.set(false);
    this.profileForm.markAsPristine();
    this.profileForm.markAsUntouched();
  }

  private createExperienceForm(value?: ProfileExperience): ExperienceForm {
    return this.formBuilder.nonNullable.group(
      {
        id: [value?.id ?? ''],
        company: [value?.company ?? '', [Validators.required, Validators.maxLength(80)]],
        title: [value?.title ?? '', [Validators.required, Validators.maxLength(80)]],
        startDate: [value?.startDate ?? ''],
        endDate: [value?.endDate ?? ''],
        current: [value?.current ?? false],
        description: [value?.description ?? '', [Validators.maxLength(1000)]],
      },
      { validators: validateExperienceDates },
    );
  }

  private createEducationForm(value?: ProfileEducation): EducationForm {
    return new FormGroup(
      {
        id: new FormControl(value?.id ?? '', { nonNullable: true }),
        institute: new FormControl(value?.institute ?? '', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(100)],
        }),
        degree: new FormControl(value?.degree ?? '', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(80)],
        }),
        fieldOfStudy: new FormControl(value?.fieldOfStudy ?? '', {
          nonNullable: true,
          validators: [Validators.maxLength(80)],
        }),
        startYear: new FormControl<number | null>(value?.startYear ?? null, [
          Validators.required,
          Validators.min(1950),
          Validators.max(this.currentYear),
        ]),
        endYear: new FormControl<number | null>(value?.endYear ?? null, [
          Validators.required,
          Validators.min(1950),
          Validators.max(this.currentYear + 6),
        ]),
        grade: new FormControl(value?.grade ?? '', {
          nonNullable: true,
          validators: [Validators.maxLength(20)],
        }),
      },
      { validators: validateEducationYears },
    );
  }

  private createProfileChanges(profile: CandidateProfileData): CandidateProfileUpdate {
    const changes: CandidateProfileUpdate = {};
    const personalDetails = this.personalForm.getRawValue();
    const normalizedDetails = {
      name: personalDetails.name.trim(),
      phone: personalDetails.phone.trim(),
      location: personalDetails.location.trim(),
      headline: personalDetails.headline.trim(),
    };

    if (normalizedDetails.name !== profile.name) changes.name = normalizedDetails.name;
    if (normalizedDetails.phone !== profile.phone) changes.phone = normalizedDetails.phone;
    if (normalizedDetails.location !== profile.location)
      changes.location = normalizedDetails.location;
    if (normalizedDetails.headline !== profile.headline)
      changes.headline = normalizedDetails.headline;

    const nextSkills = this.skills()
      .map((skill) => skill.trim())
      .filter(Boolean);
    if (!areValuesEqual(nextSkills, profile.skills)) changes.skills = nextSkills;

    const nextExperience: ProfileExperienceUpdate[] = this.experienceEntries
      .getRawValue()
      .map((entry) => ({
        ...(entry.id ? { id: entry.id } : {}),
        company: entry.company.trim(),
        title: entry.title.trim(),
        startDate: entry.startDate,
        endDate: entry.current ? null : entry.endDate,
        current: entry.current,
        description: entry.description.trim(),
      }));
    if (!areValuesEqual(nextExperience, profile.experience)) {
      changes.experience = nextExperience;
    }

    const nextEducation: ProfileEducationUpdate[] = this.educationEntries
      .getRawValue()
      .map((entry) => ({
        ...(entry.id ? { id: entry.id } : {}),
        institute: entry.institute.trim(),
        degree: entry.degree.trim(),
        fieldOfStudy: entry.fieldOfStudy.trim(),
        startYear: entry.startYear ?? 0,
        endYear: entry.endYear ?? 0,
        grade: entry.grade.trim(),
      }));
    if (!areValuesEqual(nextEducation, profile.education)) {
      changes.education = nextEducation;
    }

    return changes;
  }

  private getSafeReturnUrl(): string | null {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    return returnUrl?.startsWith('/candidate/apply/') && !returnUrl.startsWith('//')
      ? returnUrl
      : null;
  }
}
