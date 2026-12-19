import { Component, signal, WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

function createApplication(stage: ApplicationStage): CandidateApplication {
  return {
    id: 'application-8',
    stage,
    appliedAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    coverNote: '',
    resume: {
      id: 'resume-1',
      fileName: 'resume.pdf',
      size: 1024,
      uploadedAt: '2026-12-01T00:00:00.000Z',
      url: '/resumes/resume.pdf',
    },
    offerSalary: null,
    job: TEST_JOB,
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
  let fixture: ComponentFixture<MyApplications>;

  beforeEach(async () => {
    applicationsState = signal([createApplication('applied')]);
    withdrawalRequests = [];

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
            loadMyApplications: () => of(applicationsState()),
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
    applicationsState.set([createApplication(stage)]);
    fixture = TestBed.createComponent(MyApplications);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function openWithdrawalDialog(compiled: HTMLElement): void {
    compiled.querySelector<HTMLButtonElement>('.text-button')?.click();
    fixture.detectChanges();
  }

  it('opens the confirmation dialog without making an API request', () => {
    const compiled = renderApplications();

    openWithdrawalDialog(compiled);

    expect(compiled.querySelector('.withdrawal-dialog h2')?.textContent?.trim()).toBe(
      'Withdraw application?',
    );
    expect(compiled.querySelector('#withdrawal-dialog-message')?.textContent).toContain(
      'Are you sure you want to withdraw your application for Frontend Developer at Northstar?',
    );
    expect(withdrawalRequests).toHaveLength(0);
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
