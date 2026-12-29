import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { EMPTY, catchError, finalize, of, switchMap, tap } from 'rxjs';
import { CandidateInterview } from '../../../../candidate/applications/models/application.models';
import {
  InterviewConflict,
  InterviewDuration,
  InterviewMode,
  InterviewSlotRequest,
} from '../../../../interviews/models/interview.models';
import { InterviewsService } from '../../../../interviews/services/interviews.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { getApiErrorMessage } from '../../../../../core/http/api-error.util';

const INTERVIEW_DURATIONS: readonly InterviewDuration[] = [30, 45, 60, 90, 120, 150, 180];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

function dateValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string' || !value || !isValidLocalDate(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  const selectedDate = new Date(year, month - 1, day);
  const today = new Date();
  const todayAtMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (selectedDate < todayAtMidnight) {
    return { pastDate: true };
  }
  return selectedDate.getDay() === 0 || selectedDate.getDay() === 6
    ? { weekend: true }
    : null;
}

function meetingUrlValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }
  const candidate = value.trim();
  if (!candidate || /\s/.test(candidate)) {
    return { meetingUrl: true };
  }
  try {
    const url = new URL(candidate);
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname)
      ? null
      : { meetingUrl: true };
  } catch {
    return { meetingUrl: true };
  }
}

function trimmedRequired(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() ? null : { required: true };
}

function addressValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  const length = typeof value === 'string' ? value.trim().length : 0;
  if (length === 0) {
    return null;
  }
  if (length < 5) {
    return { minlength: { requiredLength: 5, actualLength: length } };
  }
  return length > 200
    ? { maxlength: { requiredLength: 200, actualLength: length } }
    : null;
}

function interviewWindowValidator(control: AbstractControl): ValidationErrors | null {
  const dateValue: unknown = control.get('date')?.value;
  const timeValue: unknown = control.get('time')?.value;
  const durationValue: unknown = control.get('durationMinutes')?.value;
  if (
    typeof dateValue !== 'string' ||
    !isValidLocalDate(dateValue) ||
    typeof timeValue !== 'string' ||
    !/^\d{2}:\d{2}$/.test(timeValue) ||
    typeof durationValue !== 'number'
  ) {
    return null;
  }

  const [hour, minute] = timeValue.split(':').map(Number);
  const startMinutes = hour * 60 + minute;
  if (startMinutes < 9 * 60 || startMinutes >= 18 * 60) {
    return { outsideHours: true };
  }
  if (startMinutes + durationValue > 18 * 60) {
    return { endsAfterHours: true };
  }

  const [year, month, day] = dateValue.split('-').map(Number);
  const localStart = new Date(year, month - 1, day, hour, minute, 0, 0);
  return localStart.getTime() <= Date.now() ? { pastTime: true } : null;
}

function readConflictList(error: unknown): InterviewConflict[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409 || !isRecord(error.error)) {
    return [];
  }
  const details = error.error['details'];
  if (!isRecord(details) || !Array.isArray(details['clashes'])) {
    return [];
  }
  return details['clashes'].filter(
    (item): item is InterviewConflict =>
      isRecord(item) &&
      typeof item['startAt'] === 'string' &&
      typeof item['endAt'] === 'string' &&
      typeof item['summary'] === 'string' &&
      (item['conflictFor'] === 'recruiter' ||
        item['conflictFor'] === 'candidate' ||
        item['conflictFor'] === 'both') &&
      (item['interviewId'] === null ||
        typeof item['interviewId'] === 'string' ||
        typeof item['interviewId'] === 'number'),
  );
}

interface InterviewFormControls {
  date: FormControl<string>;
  time: FormControl<string>;
  durationMinutes: FormControl<InterviewDuration>;
  mode: FormControl<InterviewMode>;
  meetingUrl: FormControl<string>;
  address: FormControl<string>;
}

@Component({
  selector: 'app-interview-scheduler',
  imports: [ReactiveFormsModule],
  templateUrl: './interview-scheduler.html',
  styleUrl: './interview-scheduler.scss',
})
export class InterviewScheduler implements OnInit, AfterViewInit {
  private readonly interviewsService = inject(InterviewsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly initialField = viewChild<ElementRef<HTMLInputElement>>('initialField');

  readonly applicationId = input.required<string>();
  readonly applicantName = input.required<string>();
  readonly existingInterview = input<CandidateInterview | null>(null);
  // This is the list of interviews that are already known to the board. It is used to detect conflicts before sending the request to the server.
  readonly existingInterviews = input<readonly CandidateInterview[]>([]);
  readonly closed = output<void>();
  readonly saved = output<CandidateInterview>();
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');
  readonly conflicts = signal<InterviewConflict[]>([]);
  readonly selectedMode = signal<InterviewMode>('online');
  readonly durationOptions = INTERVIEW_DURATIONS;
  readonly isRescheduling = computed(() => this.existingInterview() !== null);
  readonly today = this.getLocalDateString(new Date());

  readonly form = new FormGroup<InterviewFormControls>(
    {
      date: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, dateValidator],
      }),
      time: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      durationMinutes: new FormControl<InterviewDuration>(30, { nonNullable: true }),
      mode: new FormControl<InterviewMode>('online', { nonNullable: true }),
      meetingUrl: new FormControl('', { nonNullable: true }),
      address: new FormControl('', { nonNullable: true }),
    },
    { validators: [interviewWindowValidator] },
  );

  constructor() {
    this.form.controls.mode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((mode) => {
        this.selectedMode.set(mode);
        this.updateLocationValidators(mode);
      });
    this.updateLocationValidators(this.form.controls.mode.value);
  }

  ngOnInit(): void {
    this.populateForReschedule();
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.initialField()?.nativeElement.focus());
  }

  submit(): void {
    this.form.markAllAsTouched();
    this.errorMessage.set('');
    this.conflicts.set([]);
    if (this.form.invalid || this.isSubmitting()) {
      return;
    }

    const values = this.form.getRawValue();
    const [year, month, day] = values.date.split('-').map(Number);
    const [hour, minute] = values.time.split(':').map(Number);
    const localStart = new Date(year, month - 1, day, hour, minute, 0, 0);
    const request: InterviewSlotRequest = {
      startAt: localStart.toISOString(),
      durationMinutes: values.durationMinutes,
      mode: values.mode,
      location: (values.mode === 'online' ? values.meetingUrl : values.address).trim(),
    };

    this.isSubmitting.set(true);
    const existing = this.existingInterview();
    const save$ = existing
      ? this.interviewsService.reschedule(existing.id, request)
      : this.interviewsService.schedule(this.applicationId(), request);

    this.interviewsService
      .getMyUpcomingInterviews()
      .pipe(
        catchError(() => of(null)),
        switchMap((page) => {
          const conflicts = this.findLocalConflicts(
            localStart.getTime(),
            localStart.getTime() + values.durationMinutes * 60_000,
            page?.data ?? [],
            existing?.id ?? null,
          );
          if (conflicts.length > 0) {
            this.conflicts.set(conflicts);
            this.errorMessage.set(
              'This time overlaps an interview already known to the board. Choose another slot.',
            );
            return EMPTY;
          }
          return save$;
        }),
        tap((interview) => {
          this.toastService.success(
            existing ? 'The interview was rescheduled.' : 'The interview was scheduled.',
          );
          this.saved.emit(interview);
          this.closed.emit();
        }),
        catchError((error: unknown) => {
          const clashes = readConflictList(error);
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.conflicts.set(clashes);
            this.errorMessage.set(
              clashes.length > 0
                ? 'Scheduling conflict. Review the existing interview time below and choose another slot.'
                : getApiErrorMessage(
                    error,
                    'The interview could not be saved. Check the details and try again.',
                  ),
            );
          } else {
            this.errorMessage.set(
              getApiErrorMessage(
                error,
                'The interview could not be saved. Check the details and try again.',
              ),
            );
            this.toastService.error(this.errorMessage());
          }
          return EMPTY;
        }),
        finalize(() => this.isSubmitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  close(): void {
    if (!this.isSubmitting()) {
      this.closed.emit();
    }
  }

  formatDuration(duration: InterviewDuration): string {
    if (duration === 120) return '120 minutes (2 hours)';
    if (duration === 150) return '150 minutes (2 hours 30 minutes)';
    if (duration === 180) return '180 minutes (3 hours)';
    return `${duration} minutes`;
  }

  @HostListener('document:keydown', ['$event'])
  handleDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const dialog = this.dialog()?.nativeElement;
    if (!dialog) {
      return;
    }
    const focusable = dialog.querySelectorAll<HTMLElement>(
      'input:not(:disabled), select:not(:disabled), button:not(:disabled)',
    );
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);
    if (!first || !last) {
      event.preventDefault();
      dialog.focus();
    } else if (!(event.target instanceof Node) || !dialog.contains(event.target)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && event.target === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  }

  formatConflict(conflict: InterviewConflict): string {
    const who =
      conflict.conflictFor === 'both'
        ? 'the recruiter and applicant'
        : conflict.conflictFor === 'recruiter'
          ? 'the recruiter'
          : 'the applicant';
    const start = new Date(conflict.startAt);
    const dateTime = Number.isNaN(start.getTime()) ? '' : start.toLocaleString();
    return `Conflict with ${who}: ${conflict.summary}${dateTime ? ` (${dateTime})` : ''}`;
  }

  private findLocalConflicts(
    start: number,
    end: number,
    recruiterInterviews: readonly CandidateInterview[],
    ignoreId: string | null,
  ): InterviewConflict[] {
    const recruiterIds = new Set(recruiterInterviews.map((interview) => interview.id));
    const known = new Map<string, CandidateInterview>();
    for (const interview of [...this.existingInterviews(), ...recruiterInterviews]) {
      if (interview.id !== ignoreId && interview.status !== 'cancelled') {
        known.set(interview.id, interview);
      }
    }

    return [...known.values()].filter((interview) => {
      const existingStart = Date.parse(interview.startAt);
      const existingEnd = Date.parse(interview.endAt);
      return start < existingEnd && end > existingStart;
    }).map((interview) => {
      const recruiterConflict = recruiterIds.has(interview.id);
      const applicantConflict = this.existingInterviews().some((item) => item.id === interview.id);
      const conflictFor =
        recruiterConflict && applicantConflict
          ? 'both'
          : recruiterConflict
            ? 'recruiter'
            : 'candidate';
      const time = new Date(interview.startAt).toLocaleString();
      return {
        interviewId: recruiterConflict ? interview.id : null,
        startAt: interview.startAt,
        endAt: interview.endAt,
        conflictFor,
        summary: `an existing interview for ${interview.job?.title ?? 'this candidate'} at ${time}`,
      };
    });
  }

  private updateLocationValidators(mode: InterviewMode): void {
    const meetingUrl = this.form.controls.meetingUrl;
    const address = this.form.controls.address;
    meetingUrl.setValidators(
      mode === 'online' ? [Validators.required, meetingUrlValidator] : [meetingUrlValidator],
    );
    address.setValidators(mode === 'onsite' ? [trimmedRequired, addressValidator] : []);
    meetingUrl.updateValueAndValidity({ emitEvent: false });
    address.updateValueAndValidity({ emitEvent: false });
  }

  private populateForReschedule(): void {
    const interview = this.existingInterview();
    if (!interview) {
      return;
    }
    const start = new Date(interview.startAt);
    this.form.setValue({
      date: this.getLocalDateString(start),
      time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
      durationMinutes: interview.durationMinutes as InterviewDuration,
      mode: interview.mode,
      meetingUrl: interview.mode === 'online' ? interview.location : '',
      address: interview.mode === 'onsite' ? interview.location : '',
    });
  }

  private getLocalDateString(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
