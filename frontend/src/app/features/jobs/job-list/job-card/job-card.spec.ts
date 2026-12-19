import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { AuthUser } from '../../../../core/auth/models/auth.models';
import { CandidateApplicationsService } from '../../../candidate/applications/services/candidate-applications.service';
import { JobSummary } from '../../job.models';
import { JobCard } from './job-card';

@Component({
  template: '',
})
class TestPage {}

const TEST_JOB: JobSummary = {
  id: 7,
  title: 'Angular Engineer',
  company: 'HireTrack Labs',
  location: 'Remote',
  type: 'full-time',
  experienceLevel: 'mid',
  salaryMin: 700000,
  salaryMax: 900000,
  skills: ['Angular', 'TypeScript'],
  shortDescription: 'Build accessible recruitment experiences.',
  postedAt: '2026-12-01T00:00:00.000Z',
  lastDateToApply: '2027-01-31T00:00:00.000Z',
  status: 'open',
  closedReason: null,
};

describe('JobCard', () => {
  const isAuthenticatedUser = signal<AuthUser | null>({
    id: 1,
    name: 'Aarav Patel',
    email: 'aarav@hiretrack.test',
    role: 'candidate',
    company: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  let hasAlreadyApplied: boolean;

  beforeEach(async () => {
    hasAlreadyApplied = false;

    await TestBed.configureTestingModule({
      imports: [JobCard],
      providers: [
        provideRouter([
          { path: 'jobs/:id', component: TestPage },
          { path: 'candidate/applications/:id', component: TestPage },
          { path: 'candidate/apply/:id', component: TestPage },
          { path: 'login', component: TestPage },
          { path: '**', component: TestPage },
        ]),
        {
          provide: AuthService,
          useValue: {
            currentUser: isAuthenticatedUser,
          },
        },
        {
          provide: CandidateApplicationsService,
          useValue: {
            hasApplied: () => hasAlreadyApplied,
            getApplicationForJob: () => (hasAlreadyApplied ? { id: 'application-7' } : null),
          },
        },
      ],
    }).compileComponents();
  });

  function createJobCard(): ComponentFixture<JobCard> {
    const fixture = TestBed.createComponent(JobCard);
    fixture.componentRef.setInput('job', TEST_JOB);
    fixture.detectChanges();
    return fixture;
  }

  it('provides a focusable full-card job-details link', () => {
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const cardLink = compiled.querySelector<HTMLAnchorElement>('.job-card-hit-area');

    expect(cardLink?.getAttribute('href')).toBe('/jobs/7');
    expect(cardLink?.tabIndex).toBe(0);
    expect(cardLink?.getAttribute('aria-label')).toBe(
      'View details for Angular Engineer at HireTrack Labs',
    );
    fixture.destroy();
  });

  it('navigates through the full-card link and retains the View details link', async () => {
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);

    compiled.querySelector<HTMLAnchorElement>('.job-card-hit-area')?.click();
    await fixture.whenStable();
    expect(router.url).toBe('/jobs/7');

    await router.navigateByUrl('/');
    compiled.querySelector<HTMLAnchorElement>('.job-card footer a')?.click();
    await fixture.whenStable();
    expect(router.url).toBe('/jobs/7');
    expect(compiled.querySelector('.job-card footer a')?.textContent).toContain('View details');
    fixture.destroy();
  });

  it('keeps View application pointed to the application instead of the job', async () => {
    hasAlreadyApplied = true;
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const applicationLink = compiled.querySelector<HTMLAnchorElement>('.application-action a');
    const router = TestBed.inject(Router);

    expect(compiled.querySelector('.applied-badge')?.textContent?.trim()).toBe('Already applied');
    applicationLink?.click();
    await fixture.whenStable();

    expect(router.url).toBe('/candidate/applications/application-7');
    fixture.destroy();
  });

  it('keeps Apply now pointed to the application flow', async () => {
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);

    compiled.querySelector<HTMLButtonElement>('.apply-button')?.click();
    await fixture.whenStable();

    expect(router.url).toBe('/candidate/apply/7');
    fixture.destroy();
  });
});
