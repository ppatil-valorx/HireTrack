import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { ApplicationStage } from '../../../candidate/applications/models/application.models';
import {
  RecruiterApplicantBoard,
  RecruiterApplicantCard,
  RecruiterApplicantFilters,
  RecruiterApplicationDetails,
  RecruiterStageUpdateRequest,
} from '../../models/recruiter-applicant.models';
import { RecruiterApplicantsService } from '../../services/recruiter-applicants.service';
import { ToastService } from '../../../../core/notifications/toast.service';
import { InterviewsService } from '../../../interviews/services/interviews.service';
import { ApplicantBoard } from './applicant-board';

@Component({ standalone: true, template: '' })
class TestPage {}

const INITIAL_STAGE: ApplicationStage = 'applied';

function createApplicant(stage: ApplicationStage = INITIAL_STAGE): RecruiterApplicantCard {
  return {
    id: 'application-7',
    stage,
    appliedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    candidate: {
      id: 21,
      name: 'Aarav Sharma',
      headline: 'Frontend Engineer',
      location: 'Pune',
      skills: ['Angular', 'TypeScript'],
      totalExperienceYears: 3,
    },
    nextInterviewAt: null,
  };
}

function createBoard(applicant = createApplicant()): RecruiterApplicantBoard {
  return {
    job: { id: 46, title: 'Angular Engineer', status: 'open' },
    counts: {
      applied: applicant.stage === 'applied' ? 1 : 0,
      screening: applicant.stage === 'screening' ? 1 : 0,
      interview: applicant.stage === 'interview' ? 1 : 0,
      offer: applicant.stage === 'offer' ? 1 : 0,
      hired: applicant.stage === 'hired' ? 1 : 0,
      rejected: applicant.stage === 'rejected' ? 1 : 0,
      withdrawn: applicant.stage === 'withdrawn' ? 1 : 0,
      total: 1,
    },
    data: [applicant],
  };
}

function createApplicationDetails(stage: ApplicationStage): RecruiterApplicationDetails {
  return {
    id: 'application-7',
    stage,
    appliedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    coverNote: '',
    resume: null,
    offerSalary: null,
    rejectionReason: null,
    job: null,
    candidate: null,
    stageHistory: [],
    interviews: [],
    noteCount: 0,
  };
}

describe('ApplicantBoard', () => {
  let fixture: ComponentFixture<ApplicantBoard>;
  let routeParameters: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let boardRequests: Array<{ jobId: number; filters: RecruiterApplicantFilters }>;
  let stageRequests: Array<{ applicationId: string; request: RecruiterStageUpdateRequest }>;
  let updateFailure: unknown | null;
  let service: Pick<RecruiterApplicantsService, 'getApplicantBoard' | 'updateApplicationStage'>;
  let successToasts: string[];
  let errorToasts: string[];

  beforeEach(async () => {
    routeParameters = new BehaviorSubject(convertToParamMap({ jobId: '46' }));
    boardRequests = [];
    stageRequests = [];
    updateFailure = null;
    successToasts = [];
    errorToasts = [];
    service = {
      getApplicantBoard: (jobId, filters) => {
        boardRequests.push({ jobId, filters });
        return of(createBoard());
      },
      updateApplicationStage: (applicationId, request) => {
        stageRequests.push({ applicationId, request });
        return updateFailure
          ? throwError(() => updateFailure)
          : of(createApplicationDetails(request.stage));
      },
    };

    await TestBed.configureTestingModule({
      imports: [ApplicantBoard],
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', component: TestPage },
          {
            path: 'recruiter/jobs/:jobId/applicants/:applicationId',
            component: TestPage,
          },
        ]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: routeParameters.asObservable() },
        },
        { provide: RecruiterApplicantsService, useValue: service },
        { provide: InterviewsService, useValue: {} },
        {
          provide: ToastService,
          useValue: {
            success: (message: string) => successToasts.push(message),
            error: (message: string) => errorToasts.push(message),
            warning: () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ApplicantBoard);
    fixture.detectChanges();
  });

  it('loads the six stages and applicant card from the job board endpoint', () => {
    const rootElement = fixture.nativeElement as HTMLElement;

    expect(boardRequests[0].jobId).toBe(46);
    expect(fixture.componentInstance.stages).toHaveLength(6);
    expect(rootElement.querySelectorAll('.stage-column')).toHaveLength(6);
    expect(rootElement.querySelectorAll('.cdk-drop-list')).toHaveLength(6);
    expect(
      Array.from(rootElement.querySelectorAll<HTMLElement>('.cdk-drop-list')).map(
        (dropList) => dropList.id,
      ),
    ).toEqual(fixture.componentInstance.stageDropListIds);
    expect(rootElement.querySelector('.applicant-card.cdk-drag')).not.toBeNull();
    expect(rootElement.textContent).toContain('Aarav Sharma');
    expect(rootElement.textContent).toContain('3 years of experience');
  });

  it('accepts each permitted drop and sends it through the existing transition flow', () => {
    const component = fixture.componentInstance;
    const permittedDrops = [
      ['applied', 'screening'],
      ['applied', 'rejected'],
      ['screening', 'interview'],
      ['screening', 'rejected'],
      ['interview', 'offer'],
      ['interview', 'rejected'],
      ['offer', 'hired'],
      ['offer', 'rejected'],
    ] as const;

    for (const [fromStage, targetStage] of permittedDrops) {
      const applicant = createApplicant(fromStage);
      component.board.set(createBoard(applicant));
      component.onApplicantDropped(applicant, targetStage);

      if (targetStage === 'offer') {
        component.transitionForm.controls.offerSalary.setValue(850000);
        component.confirmStageChange();
      } else if (targetStage === 'rejected') {
        component.transitionForm.controls.reason.setValue('Role requirements changed');
        component.confirmStageChange();
      }

      expect(stageRequests.at(-1)?.request.stage).toBe(targetStage);
      expect(component.board()?.data[0].stage).toBe(targetStage);
      expect(component.board()?.counts[fromStage]).toBe(0);
      expect(component.board()?.counts[targetStage]).toBe(1);
      expect(component.board()?.counts.total).toBe(1);
    }
  });

  it('rejects invalid drop destinations without changing the applicant or counts', () => {
    const component = fixture.componentInstance;
    const applicant = createApplicant('applied');

    expect(component.isDropAllowed(applicant, 'screening')).toBe(true);
    expect(component.isDropAllowed(applicant, 'rejected')).toBe(true);
    expect(component.isDropAllowed(applicant, 'interview')).toBe(false);
    expect(component.isDropAllowed(createApplicant('hired'), 'rejected')).toBe(false);
    expect(component.isDropAllowed(createApplicant('rejected'), 'applied')).toBe(false);
    expect(component.isDropAllowed(createApplicant('withdrawn'), 'applied')).toBe(false);

    component.onApplicantDropped(applicant, 'interview');

    expect(stageRequests).toHaveLength(0);
    expect(component.board()?.data[0].stage).toBe('applied');
    expect(component.board()?.counts.applied).toBe(1);
    expect(component.board()?.counts.total).toBe(1);
  });

  it('highlights valid and invalid destination columns during a drag', () => {
    const component = fixture.componentInstance;
    const applicant = createApplicant();
    component.onApplicantDragStarted(applicant);
    component.hoveredStage.set('screening');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-stage="screening"]')?.classList.contains(
        'is-drop-target-valid',
      ),
    ).toBe(true);

    component.hoveredStage.set('interview');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-stage="interview"]')?.classList.contains(
        'is-drop-target-invalid',
      ),
    ).toBe(true);
    expect(component.dragAnnouncement()).toContain('picked up');
  });

  it('leaves Offer and Rejected drops in their original stage when their dialogs are cancelled', () => {
    const component = fixture.componentInstance;

    for (const [fromStage, targetStage] of [
      ['interview', 'offer'],
      ['applied', 'rejected'],
    ] as const) {
      const applicant = createApplicant(fromStage);
      component.board.set(createBoard(applicant));
      component.onApplicantDropped(applicant, targetStage);

      expect(component.pendingTransition()?.toStage).toBe(targetStage);
      component.cancelStageChange();

      expect(component.pendingTransition()).toBeNull();
      expect(component.board()?.data[0].stage).toBe(fromStage);
      expect(component.board()?.counts[fromStage]).toBe(1);
      expect(component.board()?.counts.total).toBe(1);
    }
    expect(stageRequests).toHaveLength(0);
  });

  it('prevents another drop while a transition is in progress', () => {
    const pendingResponse = new Subject<RecruiterApplicationDetails>();
    service.updateApplicationStage = (applicationId, request) => {
      stageRequests.push({ applicationId, request });
      return pendingResponse;
    };
    const component = fixture.componentInstance;
    const applicant = createApplicant();

    component.onApplicantDropped(applicant, 'screening');
    expect(component.isTransitionPending(applicant.id)).toBe(true);
    expect(component.isDropAllowed(createApplicant('screening'), 'interview')).toBe(false);

    component.onApplicantDropped(createApplicant('screening'), 'interview');
    expect(stageRequests).toHaveLength(1);

    pendingResponse.next(createApplicationDetails('screening'));
    pendingResponse.complete();
    expect(component.isTransitionPending(applicant.id)).toBe(false);
  });

  it('prevents drops while the filtered board is loading', () => {
    const component = fixture.componentInstance;
    const applicant = createApplicant();
    component.isLoading.set(true);

    expect(component.isDropAllowed(applicant, 'screening')).toBe(false);
    component.onApplicantDropped(applicant, 'screening');

    expect(stageRequests).toHaveLength(0);
    expect(component.board()?.data[0].stage).toBe('applied');
  });

  it('moves a filtered applicant while preserving the server-provided total count', () => {
    const component = fixture.componentInstance;
    const visibleApplicant = createApplicant();
    component.filterForm.controls.query.setValue('Aarav');
    component.board.set({
      ...createBoard(visibleApplicant),
      counts: {
        applied: 2,
        screening: 0,
        interview: 0,
        offer: 0,
        hired: 0,
        rejected: 0,
        withdrawn: 0,
        total: 2,
      },
    });

    component.onApplicantDropped(visibleApplicant, 'screening');

    expect(component.board()?.data).toEqual([
      expect.objectContaining({ id: visibleApplicant.id, stage: 'screening' }),
    ]);
    expect(component.board()?.counts.applied).toBe(1);
    expect(component.board()?.counts.screening).toBe(1);
    expect(component.board()?.counts.total).toBe(2);
  });

  it('opens the matching applicant details from card click, Enter, and Space', async () => {
    const router = TestBed.inject(Router);
    const card = fixture.nativeElement.querySelector('.applicant-card') as HTMLElement;

    card.click();
    await fixture.whenStable();
    expect(router.url).toBe('/recruiter/jobs/46/applicants/application-7');

    router.navigateByUrl('/');
    card.focus();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(router.url).toBe('/recruiter/jobs/46/applicants/application-7');

    router.navigateByUrl('/');
    card.focus();
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();
    expect(router.url).toBe('/recruiter/jobs/46/applicants/application-7');
  });

  it('opens the existing scheduler for the card applicant without navigating', () => {
    const applicant = createApplicant('interview');
    fixture.componentInstance.board.set(createBoard(applicant));
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '.schedule-interview-button',
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-interview-scheduler')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.scheduler-dialog')?.textContent).toContain(
      'Aarav Sharma',
    );
    expect(TestBed.inject(Router).url).toBe('/');
    expect(fixture.componentInstance.schedulingApplicant()?.id).toBe('application-7');
  });

  it('keeps dropdown interaction independent from card navigation', async () => {
    const select = fixture.nativeElement.querySelector('.applicant-card select') as HTMLSelectElement;
    select.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    select.value = 'screening';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/');
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('screening');
  });

  it('debounces name search and uses the server-side filters', async () => {
    fixture.componentInstance.filterForm.controls.query.setValue('  Aarav  ');
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(boardRequests.at(-1)?.filters.query).toBe('Aarav');
    fixture.componentInstance.filterForm.controls.skill.setValue('ANGULAR');
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(boardRequests.at(-1)?.filters.skill).toBe('angular');
  });

  it('allows only one-step forward transitions or rejection', () => {
    const component = fixture.componentInstance;

    expect(component.getAllowedTransitions('applied')).toEqual(['screening', 'rejected']);
    expect(component.getAllowedTransitions('screening')).toEqual(['interview', 'rejected']);
    expect(component.getAllowedTransitions('interview')).toEqual(['offer', 'rejected']);
    expect(component.getAllowedTransitions('offer')).toEqual(['hired', 'rejected']);
    expect(component.getAllowedTransitions('hired')).toEqual([]);
    expect(component.getAllowedTransitions('rejected')).toEqual([]);
    expect(component.getAllowedTransitions('withdrawn')).toEqual([]);
  });

  it('blocks skipped stages and updates counts after a successful ordinary transition', () => {
    const component = fixture.componentInstance;
    const applicant = createApplicant();

    component.requestStageChange(applicant, 'interview');
    expect(stageRequests).toHaveLength(0);

    component.requestStageChange(applicant, 'screening');

    expect(stageRequests).toEqual([
      { applicationId: 'application-7', request: { stage: 'screening' } },
    ]);
    expect(component.board()?.counts.applied).toBe(0);
    expect(component.board()?.counts.screening).toBe(1);
    expect(component.board()?.data[0].stage).toBe('screening');
    expect(successToasts).toHaveLength(1);
  });

  it('offers Offer and Rejected from Interview and keeps the selected stage while the dialog is open', () => {
    const applicant = createApplicant('interview');
    fixture.componentInstance.board.set(createBoard(applicant));
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      '.applicant-card select',
    ) as HTMLSelectElement;

    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'interview',
      'offer',
      'rejected',
    ]);

    select.value = 'offer';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.pendingTransition()).toEqual({
      applicantId: 'application-7',
      applicantName: 'Aarav Sharma',
      fromStage: 'interview',
      toStage: 'offer',
    });
    expect(select.value).toBe('offer');
    expect(stageRequests).toHaveLength(0);

    fixture.componentInstance.cancelStageChange();
    fixture.detectChanges();
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('interview');
    expect(select.value).toBe('interview');
  });

  it('submits an Interview to Offer transition from the dropdown after a valid salary', () => {
    fixture.componentInstance.board.set(createBoard(createApplicant('interview')));
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      '.applicant-card select',
    ) as HTMLSelectElement;
    select.value = 'offer';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    fixture.componentInstance.transitionForm.controls.offerSalary.setValue(850000);
    fixture.componentInstance.confirmStageChange();

    expect(stageRequests).toEqual([
      { applicationId: 'application-7', request: { stage: 'offer', offerSalary: 850000 } },
    ]);
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('offer');
    expect(fixture.componentInstance.board()?.counts.interview).toBe(0);
    expect(fixture.componentInstance.board()?.counts.offer).toBe(1);
    expect(successToasts).toHaveLength(1);
  });

  it('runs the Offer confirmation handler when the dialog form is submitted', () => {
    fixture.componentInstance.board.set(createBoard(createApplicant('interview')));
    fixture.componentInstance.requestStageChange(createApplicant('interview'), 'offer');
    fixture.componentInstance.transitionForm.controls.offerSalary.setValue(850000);
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('.transition-dialog form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(stageRequests).toEqual([
      { applicationId: 'application-7', request: { stage: 'offer', offerSalary: 850000 } },
    ]);
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('offer');
    expect(fixture.componentInstance.pendingTransition()).toBeNull();
  });

  it('submits Interview to Rejected from the dropdown with the backend reason field', () => {
    fixture.componentInstance.board.set(createBoard(createApplicant('interview')));
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      '.applicant-card select',
    ) as HTMLSelectElement;
    select.value = 'rejected';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.pendingTransition()?.toStage).toBe('rejected');
    expect(select.value).toBe('rejected');
    fixture.componentInstance.transitionForm.controls.reason.setValue('Role requirements changed');
    fixture.componentInstance.confirmStageChange();

    expect(stageRequests).toEqual([
      {
        applicationId: 'application-7',
        request: { stage: 'rejected', reason: 'Role requirements changed' },
      },
    ]);
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('rejected');
    expect(fixture.componentInstance.board()?.counts.interview).toBe(0);
    expect(fixture.componentInstance.board()?.counts.rejected).toBe(1);
    expect(successToasts).toHaveLength(1);
  });

  it('runs the Rejected confirmation handler when the dialog form is submitted', () => {
    fixture.componentInstance.board.set(createBoard(createApplicant('interview')));
    fixture.componentInstance.requestStageChange(createApplicant('interview'), 'rejected');
    fixture.componentInstance.transitionForm.controls.reason.setValue('Role requirements changed');
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('.transition-dialog form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(stageRequests).toEqual([
      {
        applicationId: 'application-7',
        request: { stage: 'rejected', reason: 'Role requirements changed' },
      },
    ]);
    expect(fixture.componentInstance.board()?.data[0].stage).toBe('rejected');
    expect(fixture.componentInstance.pendingTransition()).toBeNull();
  });

  it('opens and cancels rejection from Applied and Screening without changing the stage', () => {
    for (const stage of ['applied', 'screening'] as const) {
      fixture.componentInstance.board.set(createBoard(createApplicant(stage)));
      fixture.detectChanges();
      const select = fixture.nativeElement.querySelector(
        '.applicant-card select',
      ) as HTMLSelectElement;
      expect(Array.from(select.options).map((option) => option.value)).toContain('rejected');

      select.value = 'rejected';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
      expect(fixture.componentInstance.pendingTransition()?.fromStage).toBe(stage);
      expect(fixture.componentInstance.pendingTransition()?.toStage).toBe('rejected');

      fixture.componentInstance.cancelStageChange();
      fixture.detectChanges();
      expect(fixture.componentInstance.board()?.data[0].stage).toBe(stage);
      expect(select.value).toBe(stage);
    }
    expect(stageRequests).toHaveLength(0);
  });

  it('requires a valid rejection reason before sending the backend request', () => {
    const component = fixture.componentInstance;
    component.requestStageChange(createApplicant(), 'rejected');
    component.confirmStageChange();
    expect(stageRequests).toHaveLength(0);

    component.transitionForm.controls.reason.setValue('Not enough');
    component.confirmStageChange();
    expect(stageRequests).toEqual([
      {
        applicationId: 'application-7',
        request: { stage: 'rejected', reason: 'Not enough' },
      },
    ]);
  });

  it('rolls back a dropped transition and counters when the backend rejects it', () => {
    const component = fixture.componentInstance;
    updateFailure = new Error('Rejected by server');
    component.onApplicantDropped(createApplicant(), 'screening');

    expect(stageRequests).toHaveLength(1);
    expect(component.board()?.data[0].stage).toBe('applied');
    expect(component.board()?.counts.applied).toBe(1);
    expect(errorToasts).toContain(
      'The applicant could not be moved. Their stage has not changed.',
    );
  });

  it('requires a whole-number offer salary within the API range', () => {
    const component = fixture.componentInstance;
    component.board.set(createBoard(createApplicant('interview')));
    component.requestStageChange(createApplicant('interview'), 'offer');
    component.confirmStageChange();
    expect(stageRequests).toHaveLength(0);

    component.transitionForm.controls.offerSalary.setValue(850000.5);
    component.confirmStageChange();
    expect(stageRequests).toHaveLength(0);

    component.transitionForm.controls.offerSalary.setValue(850000);
    component.confirmStageChange();
    expect(stageRequests.at(-1)?.request).toEqual({
      stage: 'offer',
      offerSalary: 850000,
    });
  });
});
