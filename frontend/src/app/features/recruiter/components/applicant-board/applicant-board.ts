import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  CdkDrag,
  CdkDragMove,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  finalize,
  map,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { ApplicationStage } from '../../../candidate/applications/models/application.models';
import {
  RECRUITER_APPLICANT_STAGES,
  RecruiterApplicantBoard,
  RecruiterApplicantCard,
  RecruiterApplicantFilters,
  RecruiterApplicantStage,
  RecruiterStageUpdateRequest,
} from '../../models/recruiter-applicant.models';
import { RecruiterApplicantsService } from '../../services/recruiter-applicants.service';
import { ToastService } from '../../../../core/notifications/toast.service';
import { BackButton } from '../../../../layout/navigation/back-button/back-button';
import { InterviewScheduler } from './interview-scheduler/interview-scheduler';

const PIPELINE_STAGES = ['applied', 'screening', 'interview', 'offer', 'hired'] as const;
const MAX_OFFER_SALARY = 100_000_000;

interface PendingStageChange {
  applicantId: string;
  applicantName: string;
  fromStage: ApplicationStage;
  toStage: RecruiterApplicantStage;
}

interface StageSelectionOverride {
  applicantId: string;
  stage: RecruiterApplicantStage;
}

type ApplicantBoardFilterValue = RecruiterApplicantFilters;

function trimmedReasonValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  const reason = typeof value === 'string' ? value.trim() : '';
  if (!reason) {
    return { required: true };
  }
  if (reason.length < 5) {
    return { minlength: { requiredLength: 5, actualLength: reason.length } };
  }
  if (reason.length > 300) {
    return { maxlength: { requiredLength: 300, actualLength: reason.length } };
  }
  return null;
}

function offerSalaryValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  const salary = typeof value === 'number' ? value : null;
  return salary !== null &&
    Number.isSafeInteger(salary) &&
    salary >= 1 &&
    salary <= MAX_OFFER_SALARY
    ? null
    : { salaryInvalid: true };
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
    typeof response.message === 'string' &&
    response.message.trim()
  ) {
    return response.message;
  }
  return fallback;
}

function groupApplicants(
  applicants: RecruiterApplicantCard[],
): Record<RecruiterApplicantStage, RecruiterApplicantCard[]> {
  const groups: Record<RecruiterApplicantStage, RecruiterApplicantCard[]> = {
    applied: [],
    screening: [],
    interview: [],
    offer: [],
    hired: [],
    rejected: [],
  };
  for (const applicant of applicants) {
    if (applicant.stage !== 'withdrawn') {
      groups[applicant.stage].push(applicant);
    }
  }
  return groups;
}

@Component({
  selector: 'app-applicant-board',
  imports: [
    BackButton,
    CdkDrag,
    CdkDropList,
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    InterviewScheduler,
  ],
  templateUrl: './applicant-board.html',
  styleUrl: './applicant-board.scss',
})
export class ApplicantBoard implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly applicantsService = inject(RecruiterApplicantsService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly retryRequests = new Subject<void>();
  private readonly transitionDialog = viewChild<ElementRef<HTMLElement>>('transitionDialog');
  private readonly transitionField =
    viewChild<ElementRef<HTMLInputElement | HTMLTextAreaElement>>('transitionField');

  readonly stages = RECRUITER_APPLICANT_STAGES;
  //This generates the IDs for all six columns.
  readonly stageDropListIds = this.stages.map((stage) => `stage-drop-${stage.value}`);
  readonly jobId = signal<number | null>(null);
  readonly board = signal<RecruiterApplicantBoard | null>(null);
  readonly applicantsByStage = computed(() => groupApplicants(this.board()?.data ?? []));
  readonly draggedApplicant = signal<RecruiterApplicantCard | null>(null);
  readonly hoveredStage = signal<RecruiterApplicantStage | null>(null);
  readonly dragAnnouncement = signal('');
  readonly isLoading = signal(false);
  readonly pageError = signal('');
  readonly filterError = signal('');
  readonly stageSelectionOverride = signal<StageSelectionOverride | null>(null);
  readonly schedulingApplicant = signal<RecruiterApplicantCard | null>(null);
  readonly pendingTransition = signal<PendingStageChange | null>(null);
  readonly inFlightApplicantIds = signal<ReadonlySet<string>>(new Set());

  readonly filterForm = new FormGroup({
    query: new FormControl('', { nonNullable: true }),
    skill: new FormControl('', { nonNullable: true }),
    minExperience: new FormControl<number | null>(null, [Validators.min(0), Validators.max(60)]),
  });

  readonly transitionForm = new FormGroup({
    reason: new FormControl('', {
      nonNullable: true,
      validators: [trimmedReasonValidator],
    }),
    offerSalary: new FormControl<number | null>(null, [Validators.required, offerSalaryValidator]),
  });

  ngOnInit(): void {
    const jobId$ = this.route.paramMap.pipe(
      map((params) => {
        const jobId = Number(params.get('jobId'));
        return Number.isSafeInteger(jobId) && jobId > 0 ? jobId : null;
      }),
      distinctUntilChanged(),
    );
    const filters$ = this.filterForm.valueChanges.pipe(
      debounceTime(300),
      startWith(this.filterForm.getRawValue()),
      map(() => this.readFilters()),
      distinctUntilChanged((previous, current) => this.areFiltersEqual(previous, current)),
    );

    combineLatest([jobId$, filters$, this.retryRequests.pipe(startWith(undefined))])
      .pipe(
        switchMap(([jobId, filters]) => {
          this.jobId.set(jobId);
          if (jobId === null) {
            this.pageError.set('The job ID is invalid.');
            return EMPTY;
          }
          if (filters === null) {
            this.filterError.set('Minimum experience must be between 0 and 60 years.');
            return EMPTY;
          }

          this.filterError.set('');
          this.pageError.set('');
          this.isLoading.set(true);
          return this.applicantsService.getApplicantBoard(jobId, filters).pipe(
            tap((board) => this.board.set(board)),
            catchError((error: unknown) => {
              this.pageError.set(
                getApiMessage(error, 'Applicants for this job could not be loaded.'),
              );
              return EMPTY;
            }),
            finalize(() => this.isLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  clearFilters(): void {
    this.filterForm.reset({ query: '', skill: '', minExperience: null });
  }

  retry(): void {
    this.retryRequests.next();
  }

  getAllowedTransitions(stage: ApplicationStage): RecruiterApplicantStage[] {
    if (stage === 'hired' || stage === 'rejected' || stage === 'withdrawn') {
      return [];
    }
    const stageIndex = PIPELINE_STAGES.indexOf(stage);
    const nextStage = PIPELINE_STAGES[stageIndex + 1];
    return nextStage ? [nextStage, 'rejected'] : ['rejected'];
  }

  isDropAllowed(
    applicant: RecruiterApplicantCard,
    targetStage: RecruiterApplicantStage,
  ): boolean {
    return (
      !this.isLoading() &&
      !this.pendingTransition() &&
      !this.isTransitionPending(applicant.id) &&
      this.getAllowedTransitions(applicant.stage).includes(targetStage)
    );
  }

  readonly canDropApplicant = (
    drag: CdkDrag<RecruiterApplicantCard>,
    drop: CdkDropList<RecruiterApplicantStage>,
  ): boolean => this.isDropAllowed(drag.data, drop.data);

  onApplicantDragStarted(applicant: RecruiterApplicantCard): void {
    this.draggedApplicant.set(applicant);
    this.dragAnnouncement.set(
      `${applicant.candidate?.name ?? 'Applicant'} picked up in ${this.getStageLabel(applicant.stage)}.`,
    );
  }

  onApplicantDragMoved(event: CdkDragMove<RecruiterApplicantCard>): void {
    if (typeof document.elementFromPoint !== 'function') {
      return;
    }
    const element = document.elementFromPoint(
      event.pointerPosition.x,
      event.pointerPosition.y,
    );
    const stageElement = element?.closest<HTMLElement>('.stage-column');
    const stage =
      this.stages.find((option) => option.value === stageElement?.dataset['stage'])?.value ?? null;
    if (stage === this.hoveredStage()) {
      return;
    }
    this.hoveredStage.set(stage);

    const applicant = this.draggedApplicant();
    if (!stage || !applicant) {
      return;
    }
    this.dragAnnouncement.set(
      this.isDropAllowed(applicant, stage)
        ? `Release to move ${applicant.candidate?.name ?? 'applicant'} to ${this.getStageLabel(stage)}.`
        : `${this.getStageLabel(stage)} is not a permitted next stage for this applicant.`,
    );
  }

  onApplicantDragEnded(): void {
    this.draggedApplicant.set(null);
    this.hoveredStage.set(null);
  }

  isHoveredStageAllowed(stage: RecruiterApplicantStage): boolean {
    const applicant = this.draggedApplicant();
    return this.hoveredStage() === stage && !!applicant && this.isDropAllowed(applicant, stage);
  }

  onApplicantDropped(
    applicant: RecruiterApplicantCard,
    targetStage: RecruiterApplicantStage,
  ): void {
    this.requestStageChange(applicant, targetStage);
  }

  getStageLabel(stage: ApplicationStage): string {
    return this.stages.find((option) => option.value === stage)?.label ?? 'Withdrawn';
  }

  isTransitionPending(applicantId: string): boolean {
    return this.inFlightApplicantIds().has(applicantId);
  }

  onStageSelection(event: Event, applicant: RecruiterApplicantCard): void {
    const selectedElement = event.target;
    if (!(selectedElement instanceof HTMLSelectElement)) {
      return;
    }
    if (this.isLoading()) {
      this.stageSelectionOverride.set(null);
      return;
    }
    const nextStage = this.stages.find((stage) => stage.value === selectedElement.value)?.value;
    if (!nextStage || !this.getAllowedTransitions(applicant.stage).includes(nextStage)) {
      this.stageSelectionOverride.set(null);
      return;
    }
    this.stageSelectionOverride.set({ applicantId: applicant.id, stage: nextStage });
    this.requestStageChange(applicant, nextStage);
  }

  openApplicantDetails(applicant: RecruiterApplicantCard): void {
    const jobId = this.board()?.job.id;
    if (jobId !== undefined) {
      void this.router.navigate(['/recruiter/jobs', jobId, 'applicants', applicant.id]);
    }
  }

  openApplicantDetailsFromCard(event: KeyboardEvent, applicant: RecruiterApplicantCard): void {
    if (
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    ) {
      return;
    }
    event.preventDefault();
    this.openApplicantDetails(applicant);
  }

  canScheduleInterview(applicant: RecruiterApplicantCard): boolean {
    return applicant.stage === 'interview' && !this.isTransitionPending(applicant.id);
  }

  openInterviewScheduler(event: MouseEvent, applicant: RecruiterApplicantCard): void {
    event.stopPropagation();
    if (this.canScheduleInterview(applicant)) {
      this.schedulingApplicant.set(applicant);
    }
  }

  closeInterviewScheduler(): void {
    this.schedulingApplicant.set(null);
  }

  onInterviewScheduled(): void {
    this.closeInterviewScheduler();
    this.retryRequests.next();
  }

  getSelectedStage(applicant: RecruiterApplicantCard): ApplicationStage {
    const override = this.stageSelectionOverride();
    return override?.applicantId === applicant.id ? override.stage : applicant.stage;
  }

  requestStageChange(
    applicant: RecruiterApplicantCard,
    targetStage: RecruiterApplicantStage,
  ): void {
    if (
      this.isLoading() ||
      this.isTransitionPending(applicant.id) ||
      this.pendingTransition() !== null ||
      !this.getAllowedTransitions(applicant.stage).includes(targetStage)
    ) {
      return;
    }

    if (targetStage === 'offer' || targetStage === 'rejected') {
      this.transitionForm.reset({ reason: '', offerSalary: null });
      this.pendingTransition.set({
        applicantId: applicant.id,
        applicantName: applicant.candidate?.name ?? 'this applicant',
        fromStage: applicant.stage,
        toStage: targetStage,
      });
      setTimeout(() => this.transitionField()?.nativeElement.focus());
      return;
    }

    if (targetStage === 'screening' || targetStage === 'interview' || targetStage === 'hired') {
      this.submitStageChange(applicant, { stage: targetStage });
    }
  }

  confirmStageChange(): void {
    const transition = this.pendingTransition();
    if (!transition || this.isTransitionPending(transition.applicantId)) {
      return;
    }

    const applicant = this.board()?.data.find((item) => item.id === transition.applicantId);
    if (
      !applicant ||
      applicant.stage !== transition.fromStage ||
      !this.getAllowedTransitions(applicant.stage).includes(transition.toStage)
    ) {
      this.cancelStageChange();
      this.toastService.warning(
        'This application stage has changed. Refresh the board and try again.',
      );
      return;
    }

    let request: RecruiterStageUpdateRequest;
    if (transition.toStage === 'rejected') {
      this.transitionForm.controls.reason.markAsTouched();
      this.transitionForm.controls.reason.updateValueAndValidity();
      if (this.transitionForm.controls.reason.invalid) {
        return;
      }
      request = {
        stage: 'rejected',
        reason: this.transitionForm.controls.reason.value.trim(),
      };
    } else if (transition.toStage === 'offer') {
      this.transitionForm.controls.offerSalary.markAsTouched();
      this.transitionForm.controls.offerSalary.updateValueAndValidity();
      const offerSalary = this.transitionForm.controls.offerSalary.value;
      if (this.transitionForm.controls.offerSalary.invalid || offerSalary === null) {
        return;
      }
      request = { stage: 'offer', offerSalary };
    } else {
      this.cancelStageChange();
      return;
    }

    this.pendingTransition.set(null);
    this.submitStageChange(applicant, request);
  }

  cancelStageChange(): void {
    const transition = this.pendingTransition();
    if (transition && !this.isTransitionPending(transition.applicantId)) {
      this.pendingTransition.set(null);
      this.transitionForm.reset({ reason: '', offerSalary: null });
      this.clearStageSelectionOverride(transition.applicantId);
      this.dragAnnouncement.set(
        `${transition.applicantName}'s application remains in ${this.getStageLabel(transition.fromStage)}.`,
      );
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleDialogKeydown(event: KeyboardEvent): void {
    if (!this.pendingTransition()) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelStageChange();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const dialog = this.transitionDialog()?.nativeElement;
    if (!dialog) {
      return;
    }
    const focusableElements = dialog.querySelectorAll<HTMLElement>(
      'textarea:not(:disabled), input:not(:disabled), button:not(:disabled)',
    );
    const first = focusableElements.item(0);
    const last = focusableElements.item(focusableElements.length - 1);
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

  private readFilters(): ApplicantBoardFilterValue | null {
    if (this.filterForm.controls.minExperience.invalid) {
      return null;
    }
    const value = this.filterForm.getRawValue();
    return {
      query: value.query.trim(),
      skill: value.skill.trim().toLocaleLowerCase(),
      minExperience: value.minExperience,
    };
  }

  private areFiltersEqual(
    previous: ApplicantBoardFilterValue | null,
    current: ApplicantBoardFilterValue | null,
  ): boolean {
    return (
      previous?.query === current?.query &&
      previous?.skill === current?.skill &&
      previous?.minExperience === current?.minExperience
    );
  }

  private submitStageChange(
    applicant: RecruiterApplicantCard,
    request: RecruiterStageUpdateRequest,
  ): void {
    const targetStage = request.stage;
    this.setApplicantPending(applicant.id, true);

    this.applicantsService
      .updateApplicationStage(applicant.id, request)
      .pipe(
        tap((updatedApplication) => {
          if (updatedApplication.stage !== targetStage) {
            throw new Error('The server returned a different application stage.');
          }
          this.moveApplicant(applicant.id, updatedApplication.stage);
          this.dragAnnouncement.set(
            `${applicant.candidate?.name ?? 'Applicant'} moved to ${this.getStageLabel(updatedApplication.stage)}.`,
          );
          this.toastService.success(
            `${applicant.candidate?.name ?? 'Applicant'} moved to ${this.getStageLabel(updatedApplication.stage)}.`,
          );
          this.board.update((board) =>
            board
              ? {
                  ...board,
                  data: board.data.map((item) =>
                    item.id === applicant.id
                      ? {
                          ...item,
                          updatedAt: updatedApplication.updatedAt,
                          nextInterviewAt:
                            updatedApplication.stage === 'rejected' ? null : item.nextInterviewAt,
                        }
                      : item,
                  ),
                }
              : board,
          );
        }),
        catchError((error: unknown) => {
          this.dragAnnouncement.set(
            `${applicant.candidate?.name ?? 'Applicant'} remains in ${this.getStageLabel(applicant.stage)}.`,
          );
          this.toastService.error(
            getApiMessage(
              error,
              'The applicant could not be moved. Their stage has not changed.',
            ),
          );
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.setApplicantPending(applicant.id, false);
          this.transitionForm.reset({ reason: '', offerSalary: null });
          this.clearStageSelectionOverride(applicant.id);
        }),
      )
      .subscribe();
  }

  private moveApplicant(applicantId: string, targetStage: ApplicationStage): void {
    this.board.update((board) => {
      if (!board) {
        return board;
      }
      const applicant = board.data.find((item) => item.id === applicantId);
      if (!applicant || applicant.stage === targetStage) {
        return board;
      }
      const counts = { ...board.counts };
      counts[applicant.stage] = Math.max(0, counts[applicant.stage] - 1);
      counts[targetStage] += 1;
      return {
        ...board,
        counts,
        data: board.data.map((item) =>
          item.id === applicantId ? { ...item, stage: targetStage } : item,
        ),
      };
    });
  }

  private setApplicantPending(applicantId: string, isPending: boolean): void {
    this.inFlightApplicantIds.update((current) => {
      const next = new Set(current);
      if (isPending) {
        next.add(applicantId);
      } else {
        next.delete(applicantId);
      }
      return next;
    });
  }

  private clearStageSelectionOverride(applicantId: string): void {
    if (this.stageSelectionOverride()?.applicantId === applicantId) {
      this.stageSelectionOverride.set(null);
    }
  }
}
