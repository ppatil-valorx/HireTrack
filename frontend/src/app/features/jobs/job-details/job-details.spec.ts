import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';
import { AuthUser } from '../../../core/auth/models/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { CandidateApplicationsService } from '../../candidate/applications/services/candidate-applications.service';
import { JobDetail } from '../job.models';
import { JobService } from '../job.service';
import { JobDetails } from './job-details';

@Component({ template: '' })
class TestPage {}

const RECRUITER_USER: AuthUser = {
  id: 5,
  name: 'Priya Sharma',
  email: 'priya@example.test',
  role: 'recruiter',
  company: 'HireTrack Labs',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const JOB: JobDetail = {
  id: 46,
  title: 'Angular Engineer',
  company: 'HireTrack Labs',
  location: 'Pune',
  type: 'full-time',
  experienceLevel: 'mid',
  salaryMin: 700000,
  salaryMax: 900000,
  skills: ['Angular'],
  shortDescription: 'Build accessible hiring experiences.',
  postedAt: '2026-11-01T00:00:00.000Z',
  lastDateToApply: '2027-01-31',
  status: 'open',
  closedReason: null,
  description: 'Build accessible hiring experiences with Angular.',
  recruiter: { id: RECRUITER_USER.id, name: RECRUITER_USER.name },
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('JobDetails', () => {
  let fixture: ComponentFixture<JobDetails>;
  let routeParameters: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let currentUser: ReturnType<typeof signal<AuthUser | null>>;

  beforeEach(async () => {
    routeParameters = new BehaviorSubject(convertToParamMap({ id: String(JOB.id) }));
    currentUser = signal<AuthUser | null>(RECRUITER_USER);

    await TestBed.configureTestingModule({
      imports: [JobDetails],
      providers: [
        provideRouter([
          { path: 'candidate/apply/:id', component: TestPage },
          { path: 'login', component: TestPage },
        ]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParameters.asObservable(),
            queryParamMap: of(convertToParamMap({ returnUrl: '/recruiter' })),
            snapshot: {
              queryParamMap: convertToParamMap({ returnUrl: '/recruiter' }),
            },
          },
        },
        { provide: JobService, useValue: { getJobById: () => of(JOB) } },
        {
          provide: AuthService,
          useValue: { currentUser: currentUser.asReadonly() },
        },
        {
          provide: CandidateApplicationsService,
          useValue: {
            hasApplied: () => false,
            getApplicationForJob: () => null,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(JobDetails);
    fixture.detectChanges();
  });

  it('shows a manage-applicants link to the recruiter who owns the job', () => {
    const rootElement = fixture.nativeElement as HTMLElement;
    const applicantsLink = rootElement.querySelector<HTMLAnchorElement>(
      '.recruiter-applicants-link',
    );

    expect(applicantsLink?.textContent?.trim()).toBe('Manage applicants');
    expect(applicantsLink?.getAttribute('href')).toBe('/recruiter/jobs/46/applicants');
  });

  it('does not expose the applicants link to other users', () => {
    currentUser.set({ ...RECRUITER_USER, id: 8 });
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.recruiter-applicants-link'),
    ).toBeNull();
  });

  it('keeps the Job Details Apply now button in the existing candidate application flow', async () => {
    currentUser.set({ ...RECRUITER_USER, role: 'candidate' });
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('#apply-now')
      ?.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/candidate/apply/46?returnUrl=%2Frecruiter');
  });

  it('keeps guest apply attempts on Job Details routed through login', async () => {
    currentUser.set(null);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('#apply-now')
      ?.click();
    await fixture.whenStable();

    const router = TestBed.inject(Router);
    expect(router.url).toBe('/login?returnUrl=%2Fjobs%2F46%3FreturnUrl%3D%252Frecruiter');
  });
});
