import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, Subject, tap } from 'rxjs';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { JobSummary } from '../../../../jobs/job.models';
import { CandidateProfileService } from '../../../profile/services/candidate-profile.service';
import { ApplicationStage, CandidateApplication } from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';
import { ApplicationDetails } from './application-details';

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

describe('ApplicationDetails withdrawal', () => {
  let applicationState: CandidateApplication;
  let withdrawalRequests: Array<{
    applicationId: string;
    response: Subject<CandidateApplication>;
  }>;
  let fixture: ComponentFixture<ApplicationDetails>;

  beforeEach(async () => {
    applicationState = createApplication('applied');
    withdrawalRequests = [];

    await TestBed.configureTestingModule({
      imports: [ApplicationDetails],
      providers: [
        provideRouter([
          { path: 'candidate/applications', component: TestPage },
          { path: '**', component: TestPage },
        ]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ applicationId: 'application-8' })),
          },
        },
        {
          provide: CandidateApplicationsService,
          useValue: {
            getApplication: (): Observable<CandidateApplication> => of(applicationState),
            withdrawApplication: (applicationId: string): Observable<CandidateApplication> => {
              const response = new Subject<CandidateApplication>();
              withdrawalRequests.push({ applicationId, response });
              return response.pipe(
                tap((updatedApplication) => {
                  applicationState = updatedApplication;
                }),
              );
            },
          },
        },
        {
          provide: CandidateProfileService,
          useValue: {
            getResumeUrl: () => '/resumes/resume.pdf',
          },
        },
      ],
    }).compileComponents();
  });

  async function renderDetails(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(ApplicationDetails);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 10));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('uses the shared confirmation dialog and Cancel makes no request', async () => {
    const compiled = await renderDetails();

    compiled.querySelector<HTMLButtonElement>('.danger-button')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.withdrawal-dialog h2')?.textContent?.trim()).toBe(
      'Withdraw application?',
    );
    expect(compiled.querySelector('#withdrawal-dialog-message')?.textContent).toContain(
      'Are you sure you want to withdraw your application for Frontend Developer at Northstar?',
    );
    compiled.querySelector<HTMLButtonElement>('.withdrawal-cancel-button')?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(applicationState.stage).toBe('applied');
    expect(withdrawalRequests).toHaveLength(0);
    fixture.destroy();
  });

  it('confirms once, refreshes the detail state, and shows the success toast', async () => {
    const compiled = await renderDetails();

    compiled.querySelector<HTMLButtonElement>('.danger-button')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    fixture.detectChanges();

    expect(withdrawalRequests).toHaveLength(1);
    expect(withdrawalRequests[0].applicationId).toBe('application-8');
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    expect(withdrawalRequests).toHaveLength(1);

    withdrawalRequests[0].response.next(createApplication('withdrawn'));
    withdrawalRequests[0].response.complete();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(applicationState.stage).toBe('withdrawn');
    expect(compiled.querySelector('.stage-badge')?.textContent?.trim()).toBe('Withdrawn');
    expect(compiled.querySelector('.withdrawal-dialog')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some((toast) => toast.message === 'Your application has been withdrawn.'),
    ).toBe(true);
    fixture.destroy();
  });

  it('keeps the existing application and allows retry after an API failure', async () => {
    const compiled = await renderDetails();
    compiled.querySelector<HTMLButtonElement>('.danger-button')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    withdrawalRequests[0].response.error(
      new HttpErrorResponse({
        status: 500,
        error: { message: 'The application could not be withdrawn.' },
      }),
    );
    fixture.detectChanges();

    expect(applicationState.stage).toBe('applied');
    expect(compiled.querySelector('.withdrawal-error')?.textContent?.trim()).toBe(
      'The application could not be withdrawn.',
    );

    compiled.querySelector<HTMLButtonElement>('.withdrawal-confirm-button')?.click();
    expect(withdrawalRequests).toHaveLength(2);
    fixture.destroy();
  });

  it('does not show the withdrawal action for a non-withdrawable stage', async () => {
    applicationState = createApplication('interview');
    const compiled = await renderDetails();

    expect(compiled.querySelector('.danger-button')).toBeNull();
    expect(withdrawalRequests).toHaveLength(0);
    fixture.destroy();
  });
});
