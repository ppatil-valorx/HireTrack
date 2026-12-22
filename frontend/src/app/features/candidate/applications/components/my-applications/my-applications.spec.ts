import { Component, signal, WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { Observable, of, Subject, tap } from 'rxjs';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { JobSummary } from '../../../../jobs/job.models';
import { ApplicationStage, CandidateApplication } from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';
import { MyApplications } from './my-applications';

@Component({
  template: '',
})
class TestPage {}

const TEST_JOB: JobSummary = {
  id: 8,
  title: 'Frontend Developer',
  company: 'Northstar',
  location: 'Remote',
  type: 'full-time',
  experienceLevel: 'mid',
  salaryMin: 700000,
  salaryMax: 900000,
  skills: ['Angular'],
  shortDescription: 'Build candidate experiences.',
  postedAt: '2026-12-01T00:00:00.000Z',
  lastDateToApply: '2027-01-31T00:00:00.000Z',
  status: 'open',
  closedReason: null,
};

function createApplication(
  stage: ApplicationStage,
  id = 'application-8',
  appliedAt = '2026-12-10T00:00:00.000Z',
  updatedAt = appliedAt,
  jobTitle = TEST_JOB.title,
): CandidateApplication {
  return {
    id,
    stage,
    appliedAt,
    updatedAt,
    coverNote: '',
    resume: {
      id: 'resume-1',
      fileName: 'resume.pdf',
      size: 1024,
      uploadedAt: '2026-12-01T00:00:00.000Z',
      url: '/resumes/resume.pdf',
    },
    offerSalary: null,
    job: { ...TEST_JOB, title: jobTitle },
    stageHistory: [{ stage, at: '2026-12-10T00:00:00.000Z' }],
    interviews: [],
  };
}

describe('MyApplications', () => {
  let applicationsState: WritableSignal<CandidateApplication[]>;
  let withdrawalRequests: Array<{
    applicationId: string;
    response: Subject<CandidateApplication>;
  }>;
  let loadRequestCount: number;
  let fixture: ComponentFixture<MyApplications>;

  beforeEach(async () => {
    applicationsState = signal([createApplication('applied')]);
    withdrawalRequests = [];
    loadRequestCount = 0;

    await TestBed.configureTestingModule({
      imports: [MyApplications],
      providers: [
        provideRouter([
          { path: 'jobs', component: TestPage },
          { path: 'candidate/applications/:applicationId', component: TestPage },
          { path: 'candidate/applications', component: TestPage },
          { path: '**', component: TestPage },
        ]),
        {
          provide: CandidateApplicationsService,
          useValue: {
            applications: applicationsState.asReadonly(),
            loadMyApplications: () => {
              loadRequestCount += 1;
              return of(applicationsState());
            },
            withdrawApplication: (applicationId: string): Observable<CandidateApplication> => {
              const response = new Subject<CandidateApplication>();
              withdrawalRequests.push({ applicationId, response });
              return response.pipe(
                tap((updatedApplication) =>
                  applicationsState.update((applications) =>
                    applications.map((application) =>
                      application.id === updatedApplication.id ? updatedApplication : application,
                    ),
                  ),
                ),
              );
            },
          },
        },
      ],
    }).compileComponents();
  });

  function renderApplications(stage: ApplicationStage = 'applied'): HTMLElement {
    return renderApplicationList([createApplication(stage)]);
  }

  function renderApplicationList(applications: CandidateApplication[]): HTMLElement {
    applicationsState.set(applications);
    fixture = TestBed.createComponent(MyApplications);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function selectApplicationFilter(compiled: HTMLElement, value: string): void {
    const filter = compiled.querySelector<HTMLSelectElement>('#application-status-filter');
    if (!filter) {
      throw new Error('The application status filter was not rendered.');
    }

    filter.value = value;
    filter.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  function openWithdrawalDialog(compiled: HTMLElement): void {
    compiled.querySelector<HTMLButtonElement>('.text-button')?.click();
    fixture.detectChanges();
  }

  it('defaults to active applications and includes all active stages', () => {
    const compiled = renderApplicationList([
      createApplication('applied', 'applied'),
      createApplication('screening', 'screening'),
      createApplication('interview', 'interview'),
      createApplication('offer', 'offer'),
      createApplication('hired', 'hired'),
      createApplication('rejected', 'rejected'),
      createApplication('withdrawn', 'withdrawn'),
    ]);

    const filter = compiled.querySelector<HTMLSelectElement>('#application-status-filter');
    const visibleStages = Array.from(compiled.querySelectorAll('.stage-badge')).map((badge) =>
      badge.textContent?.trim().toLowerCase(),
    );

    expect(filter?.value).toBe('applied');
    expect(Array.from(filter?.options ?? []).map((option) => option.textContent?.trim())).toEqual([
      'Applied',
      'Withdrawn',
    ]);
    expect(visibleStages).toEqual(['applied', 'screening', 'interview', 'offer']);
    fixture.destroy();
  });

  it('switches filters without reloading and shows status-specific empty states', () => {
    const compiled = renderApplicationList([createApplication('applied')]);

    expect(compiled.querySelectorAll('.application-card')).toHaveLength(1);
    selectApplicationFilter(compiled, 'withdrawn');
    expect(compiled.querySelectorAll('.application-card')).toHaveLength(0);
    expect(compiled.querySelector('.empty-state')?.textContent).toContain(
      'No withdrawn applications.',
    );

    selectApplicationFilter(compiled, 'applied');
    expect(compiled.querySelectorAll('.application-card')).toHaveLength(1);
    expect(loadRequestCount).toBe(1);
    fixture.destroy();

    const emptyCompiled = renderApplicationList([]);
    expect(emptyCompiled.querySelector('.empty-state')?.textContent).toContain(
      'No active applications yet.',
    );
    expect(emptyCompiled.querySelector('.empty-state a')?.textContent?.trim()).toBe('Browse jobs');
    fixture.destroy();
  });

  it('navigates from the card header, body, or footer to its own details', () => {
    const compiled = renderApplicationList([
      createApplication('applied', 'application-first'),
      createApplication('screening', 'application-second'),
    ]);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const cards = Array.from(compiled.querySelectorAll<HTMLElement>('.application-card'));

    cards[0].querySelector('.application-heading')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    cards[1].querySelector('.application-meta')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    cards[0].querySelector('.application-actions')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );

    expect(navigate.mock.calls).toEqual([
      [
        ['/candidate/applications', 'application-first'],
        { queryParams: { returnUrl: '/candidate/applications' } },
      ],
      [
        ['/candidate/applications', 'application-second'],
        { queryParams: { returnUrl: '/candidate/applications' } },
      ],
      [
        ['/candidate/applications', 'application-first'],
        { queryParams: { returnUrl: '/candidate/applications' } },
      ],
    ]);
    expect(compiled.querySelectorAll('.application-card a')).toHaveLength(0);
    expect(cards.every((card) => card.getAttribute('role') === 'link' && card.tabIndex === 0)).toBe(
      true,
    );
    fixture.destroy();
  });

  it('supports Enter and Space keyboard navigation on the focused card', () => {
    const compiled = renderApplications();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const card = compiled.querySelector<HTMLElement>('.application-card')!;

    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(navigate).toHaveBeenCalledTimes(2);
    expect(navigate.mock.calls.map((args) => args[0])).toEqual([
      ['/candidate/applications', 'application-8'],
      ['/candidate/applications', 'application-8'],
    ]);
    fixture.destroy();
  });

  it('sorts both filters by original application date without mutating source state', () => {
    const applications = [
      createApplication(
        'screening',
        'active-older',
        '2026-10-10T00:00:00.000Z',
        '2026-12-10T00:00:00.000Z',
        'Older active',
      ),
      createApplication(
        'applied',
        'active-newer',
        '2026-12-10T00:00:00.000Z',
        '2026-10-10T00:00:00.000Z',
        'Newer active',
      ),
      createApplication(
        'withdrawn',
        'withdrawn-older',
        '2026-09-10T00:00:00.000Z',
        '2026-12-15T00:00:00.000Z',
        'Older withdrawn',
      ),
      createApplication(
        'withdrawn',
        'withdrawn-newer',
        '2026-11-10T00:00:00.000Z',
        '2026-09-15T00:00:00.000Z',
        'Newer withdrawn',
      ),
    ];
    const compiled = renderApplicationList(applications);
    const visibleTitles = (): string[] =>
      Array.from(compiled.querySelectorAll('.application-heading h2')).map(
        (heading) => heading.textContent?.trim() ?? '',
      );

    expect(visibleTitles()).toEqual(['Newer active', 'Older active']);
    expect(applicationsState()).toBe(applications);

    applicationsState.update((currentApplications) =>
      currentApplications.map((application) =>
        application.id === 'active-older'
          ? {
              ...application,
              stage: 'withdrawn',
              updatedAt: '2026-12-31T00:00:00.000Z',
            }
          : application,
      ),
    );
    fixture.detectChanges();
    selectApplicationFilter(compiled, 'withdrawn');

    expect(visibleTitles()).toEqual(['Newer withdrawn', 'Older active', 'Older withdrawn']);
    fixture.destroy();
  });

  it('opens the confirmation dialog without making an API request', () => {
    const compiled = renderApplications();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    openWithdrawalDialog(compiled);

    expect(compiled.querySelector('.withdrawal-dialog h2')?.textContent?.trim()).toBe(
      'Withdraw application?',
    );
    expect(compiled.querySelector('.withdrawal-dialog')?.getAttribute('role')).toBe('dialog');
    expect(compiled.querySelector('.withdrawal-dialog')?.getAttribute('aria-modal')).toBe('true');
    expect(compiled.querySelector('#withdrawal-dialog-message')?.textContent).toContain(
      'Are you sure you want to withdraw your application for Frontend Developer at Northstar?',
    );
    expect(withdrawalRequests).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('blocks background card interaction while the withdrawal dialog is open and resumes after cancel', () => {
    const compiled = renderApplicationList([
      createApplication('applied', 'application-first'),
      createApplication('screening', 'application-second'),
    ]);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const cards = Array.from(compiled.querySelectorAll<HTMLElement>('.application-card'));

    cards[0].querySelector<HTMLButtonElement>('.withdraw-action-button')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.application-list')?.classList).toContain(
      'application-list--withdrawal-open',
    );
    expect(cards[0].classList).toContain('application-card--withdrawal-open');
    expect(cards[1].classList).not.toContain('application-card--withdrawal-open');

    cards[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    cards[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(navigate).not.toHaveBeenCalled();

    compiled.querySelector<HTMLElement>('.withdrawal-dialog-backdrop')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    fixture.detectChanges();

    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(compiled.querySelector('.application-list')?.classList).not.toContain(
      'application-list--withdrawal-open',
    );

    cards[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toEqual([
      '/candidate/applications',
      'application-second',
    ]);
    fixture.destroy();
  });

  it('closes the dialog on Escape and restores focus to Withdraw', async () => {
    const compiled = renderApplications();
    const withdrawButton = compiled.querySelector<HTMLButtonElement>('.withdraw-action-button')!;
    withdrawButton.focus();
    withdrawButton.click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(document.activeElement).toBe(withdrawButton);
    fixture.destroy();
  });

  it('closes on Cancel without changing the application or calling the API', () => {
    const compiled = renderApplications();
    openWithdrawalDialog(compiled);
    compiled.querySelector<HTMLButtonElement>('.withdrawal-cancel-button')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(applicationsState()[0].stage).toBe('applied');
    expect(withdrawalRequests).toHaveLength(0);
    fixture.destroy();
  });

  it('withdraws once, updates the application, and shows a success toast', () => {
    const compiled = renderApplications();
    openWithdrawalDialog(compiled);
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    fixture.detectChanges();

    expect(withdrawalRequests).toHaveLength(1);
    expect(withdrawalRequests[0].applicationId).toBe('application-8');
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    expect(withdrawalRequests).toHaveLength(1);

    withdrawalRequests[0].response.next(createApplication('withdrawn'));
    withdrawalRequests[0].response.complete();
    fixture.detectChanges();

    expect(applicationsState()[0].stage).toBe('withdrawn');
    expect(compiled.querySelectorAll('.application-card')).toHaveLength(0);
    selectApplicationFilter(compiled, 'withdrawn');
    expect(compiled.querySelector('.stage-badge')?.textContent?.trim()).toBe('Withdrawn');
    expect(compiled.querySelector('.text-button')).toBeNull();
    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some((toast) => toast.message === 'Your application has been withdrawn.'),
    ).toBe(true);
    fixture.destroy();
  });

  it('preserves the application after failure and allows a retry', () => {
    const compiled = renderApplications();
    openWithdrawalDialog(compiled);
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    withdrawalRequests[0].response.error(
      new HttpErrorResponse({
        status: 500,
        error: { message: 'The application could not be withdrawn.' },
      }),
    );
    fixture.detectChanges();

    expect(applicationsState()[0].stage).toBe('applied');
    expect(compiled.querySelector('.withdrawal-error')?.textContent?.trim()).toBe(
      'The application could not be withdrawn.',
    );

    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    fixture.detectChanges();
    expect(withdrawalRequests).toHaveLength(2);
    withdrawalRequests[1].response.next(createApplication('withdrawn'));
    withdrawalRequests[1].response.complete();
    fixture.detectChanges();
    expect(applicationsState()[0].stage).toBe('withdrawn');
    fixture.destroy();
  });

  it('does not expose withdrawal for stages that cannot be withdrawn', () => {
    const compiled = renderApplications('interview');

    expect(compiled.querySelector('.text-button')).toBeNull();
    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(withdrawalRequests).toHaveLength(0);
    fixture.destroy();
  });

  it('closes on Escape, restores focus, and preserves the application', async () => {
    const compiled = renderApplications();
    const withdrawButton = compiled.querySelector<HTMLButtonElement>('.text-button');
    withdrawButton?.focus();
    openWithdrawalDialog(compiled);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(applicationsState()[0].stage).toBe('applied');
    expect(document.activeElement).toBe(withdrawButton);
    expect(withdrawalRequests).toHaveLength(0);
    fixture.destroy();
  });
});
