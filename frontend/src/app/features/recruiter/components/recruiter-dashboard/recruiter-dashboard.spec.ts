import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { candidateJobsGuard } from '../../../../core/auth/guards/candidate-jobs.guard';
import { ToastService } from '../../../../core/notifications/toast.service';
import { CandidateApplicationsService } from '../../../candidate/applications/services/candidate-applications.service';
import { JobService } from '../../../jobs/job.service';
import { RecruiterJob } from '../../../jobs/job.models';
import { RecruiterDashboard } from './recruiter-dashboard';
import { recruiterRoutes } from '../../recruiter.routes';

@Component({ template: '' })
class TestPage {}

function createJob(status: 'open' | 'closed' = 'open', id = 10): RecruiterJob {
  return {
    id,
    title: 'Angular Engineer',
    company: 'HireTrack Labs',
    location: 'Pune',
    type: 'full-time',
    experienceLevel: 'mid',
    salaryMin: 700000,
    salaryMax: 900000,
    skills: ['Angular'],
    shortDescription: 'Build recruitment experiences.',
    postedAt: '2026-12-01T00:00:00.000Z',
    lastDateToApply: '2027-01-31',
    status,
    closedReason: status === 'closed' ? 'closed-by-recruiter' : null,
    description: 'Build recruitment experiences in Angular.',
    recruiter: { id: 2, name: 'Priya Sharma' },
    updatedAt: '2026-12-01T00:00:00.000Z',
    applicantCounts: {
      applied: 1,
      screening: 0,
      interview: 0,
      offer: 0,
      hired: 0,
      rejected: 0,
      withdrawn: 0,
      total: 1,
    },
  };
}

describe('RecruiterDashboard', () => {
  let fixture: ComponentFixture<RecruiterDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecruiterDashboard],
      providers: [
        provideRouter([
          { path: 'recruiter', children: recruiterRoutes },
          { path: 'jobs/:id', canActivate: [candidateJobsGuard], component: TestPage },
        ]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              id: 2,
              name: 'Priya Sharma',
              email: 'priya@example.test',
              role: 'recruiter',
              company: 'HireTrack Labs',
              createdAt: '2026-01-01T00:00:00.000Z',
            }),
            isAuthenticated: () => true,
            initialize: async () => undefined,
          },
        },
        {
          provide: CandidateApplicationsService,
          useValue: {
            hasApplied: () => false,
            getApplicationForJob: () => null,
          },
        },
        {
          provide: JobService,
          useValue: {
            getJobById: () => of(createJob()),
            getRecruiterJobs: () =>
              of({
                data: [createJob(), createJob('closed', 11)],
                meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
              }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RecruiterDashboard);
    fixture.detectChanges();
  });

  it('renders recruiter job summary and actions', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Angular Engineer');
    expect(compiled.textContent).toContain('Active');
    expect(compiled.textContent).toContain('Post a new job');
    expect(
      compiled.querySelector<HTMLAnchorElement>(
        '.job-actions a[href="/recruiter/jobs/10/applicants"]',
      ),
    ).not.toBeNull();
    expect(compiled.querySelector('.job-row .job-actions a')?.textContent).toContain(
      'View applicants',
    );
    expect(compiled.querySelectorAll('.job-row .job-actions a')).toHaveLength(4);
    expect(compiled.querySelector('.job-row')?.textContent).not.toContain('View details');
  });

  it('navigates from the job title and empty card space to the matching details route', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const rows = Array.from(compiled.querySelectorAll<HTMLElement>('.job-row'));

    rows[0].querySelector('h2')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    rows[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(navigate.mock.calls).toEqual([
      [['/recruiter/jobs', 10, 'details'], { queryParams: { returnUrl: '/recruiter' } }],
      [['/recruiter/jobs', 11, 'details'], { queryParams: { returnUrl: '/recruiter' } }],
    ]);
    fixture.destroy();
  });

  it('supports Enter and Space on the focused job card', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const row = compiled.querySelector<HTMLElement>('.job-row')!;

    expect(row.tabIndex).toBe(0);
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(navigate.mock.calls.map((args) => args[0])).toEqual([
      ['/recruiter/jobs', 10, 'details'],
      ['/recruiter/jobs', 10, 'details'],
    ]);
    fixture.destroy();
  });

  it('keeps applicants, edit, close, and delete actions independent of card navigation', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const row = compiled.querySelector<HTMLElement>('.job-row')!;
    const links = Array.from(row.querySelectorAll<HTMLAnchorElement>('.job-actions a'));

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/recruiter/jobs/10/applicants',
      '/recruiter/jobs/10/edit',
    ]);
    row.querySelector<HTMLButtonElement>('.job-actions button')?.click();
    fixture.detectChanges();

    expect(jobService.closeRecruiterJob).toHaveBeenCalledWith(10);
    expect(compiled.querySelector('.confirmation-dialog')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    row.querySelector<HTMLButtonElement>('.danger-button')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.confirmation-dialog h2')?.textContent).toBe(
      'Delete job permanently?',
    );
    expect(navigate).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('closes a job immediately without opening a confirmation dialog', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.requestClose(createJob());
    fixture.detectChanges();

    expect(jobService.closeRecruiterJob).toHaveBeenCalledWith(10);
    expect(compiled.querySelector('.confirmation-dialog')).toBeNull();
  });

  it('navigates from the rendered job card to recruiter details and redirects recruiters away from candidate details', async () => {
    const harness = await RouterTestingHarness.create('/recruiter');
    const router = TestBed.inject(Router);
    const renderedRow = harness.routeNativeElement?.querySelector<HTMLElement>('.job-row');

    expect(renderedRow).not.toBeNull();
    renderedRow?.querySelector('h2')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await harness.fixture.whenStable();

    expect(router.url).toBe('/recruiter/jobs/10/details?returnUrl=%2Frecruiter');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Angular Engineer',
    );

    await router.navigateByUrl('/jobs/10');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/recruiter');
    harness.fixture.destroy();
  });
});
