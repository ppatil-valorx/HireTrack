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
  let applicationIdsByJobId: Map<number, string>;

  beforeEach(async () => {
    applicationIdsByJobId = new Map<number, string>();
    isAuthenticatedUser.set({
      id: 1,
      name: 'Aarav Patel',
      email: 'aarav@hiretrack.test',
      role: 'candidate',
      company: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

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
            hasApplied: (jobId: number) => applicationIdsByJobId.has(jobId),
            getApplicationForJob: (jobId: number) => {
              const applicationId = applicationIdsByJobId.get(jobId);
              return applicationId ? { id: applicationId } : null;
            },
          },
        },
      ],
    }).compileComponents();
  });

  function createJobCard(job = TEST_JOB, returnUrl = '/jobs'): ComponentFixture<JobCard> {
    const fixture = TestBed.createComponent(JobCard);
    fixture.componentRef.setInput('job', job);
    fixture.componentRef.setInput('returnUrl', returnUrl);
    fixture.detectChanges();
    return fixture;
  }

  it('provides a focusable full-card job-details link', () => {
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const cardLink = compiled.querySelector<HTMLAnchorElement>('.job-card-hit-area');

    expect(cardLink?.getAttribute('href')).toBe('/jobs/7?returnUrl=%2Fjobs');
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
    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/jobs');

    await router.navigateByUrl('/');
    compiled.querySelector<HTMLAnchorElement>('.job-card-heading h2 a')?.click();
    await fixture.whenStable();
    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/jobs');
    expect(compiled.querySelector('.job-card-heading h2 a')?.textContent).toContain(
      'Angular Engineer',
    );
    fixture.destroy();
  });

  it('keeps View application pointed to the application instead of the job', async () => {
    applicationIdsByJobId.set(TEST_JOB.id, 'application-7');
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const applicationLink = compiled.querySelector<HTMLAnchorElement>('.application-action a');
    const router = TestBed.inject(Router);

    expect(compiled.querySelector('.applied-badge')?.textContent?.trim()).toBe('Already applied');
    applicationLink?.click();
    await fixture.whenStable();

    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['candidate', 'applications', 'application-7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/jobs');
    fixture.destroy();
  });

  it('uses the application associated with each job', async () => {
    applicationIdsByJobId.set(7, 'application-7');
    applicationIdsByJobId.set(8, 'application-8');
    const router = TestBed.inject(Router);
    const firstJobFixture = createJobCard({ ...TEST_JOB, id: 7 });
    const firstCompiled = firstJobFixture.nativeElement as HTMLElement;

    firstCompiled.querySelector<HTMLAnchorElement>('.application-action a')?.click();
    await firstJobFixture.whenStable();
    expect(router.parseUrl(router.url).root.children['primary']?.segments[2]?.path).toBe(
      'application-7',
    );
    firstJobFixture.destroy();

    const secondJobFixture = createJobCard({ ...TEST_JOB, id: 8 });
    const secondCompiled = secondJobFixture.nativeElement as HTMLElement;
    secondCompiled.querySelector<HTMLAnchorElement>('.application-action a')?.click();
    await secondJobFixture.whenStable();
    expect(router.parseUrl(router.url).root.children['primary']?.segments[2]?.path).toBe(
      'application-8',
    );
    secondJobFixture.destroy();
  });

  it('opens the matching Job Details page from Apply now', async () => {
    const fixture = createJobCard();
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);

    compiled.querySelector<HTMLButtonElement>('.apply-button')?.click();
    await fixture.whenStable();

    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/jobs');
    fixture.destroy();
  });

  it('preserves the full filtered listing URL when Apply now opens details', async () => {
    const returnUrl =
      '/jobs?q=designer&location=Toronto&type=full-time&experienceLevel=senior&salaryMin=50000&salaryMax=120000&sort=salary&order=desc&page=3&limit=20';
    const fixture = createJobCard(TEST_JOB, returnUrl);
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);

    compiled.querySelector<HTMLButtonElement>('.apply-button')?.click();
    await fixture.whenStable();
    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe(returnUrl);

    fixture.destroy();
  });

  it('lets a guest open Job Details from Apply now instead of opening login or the application form', async () => {
    isAuthenticatedUser.set(null);
    const fixture = createJobCard(TEST_JOB, '/jobs?type=full-time&page=3');
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);

    compiled.querySelector<HTMLButtonElement>('.apply-button')?.click();
    await fixture.whenStable();

    expect(
      router.parseUrl(router.url).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '7']);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/jobs?type=full-time&page=3');
    fixture.destroy();
  });
});
