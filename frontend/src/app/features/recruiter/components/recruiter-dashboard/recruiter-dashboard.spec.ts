import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../../core/notifications/toast.service';
import { JobService } from '../../../jobs/job.service';
import { RecruiterJob } from '../../../jobs/job.models';
import { RecruiterDashboard } from './recruiter-dashboard';

function createJob(status: 'open' | 'closed' = 'open'): RecruiterJob {
  return {
    id: 10,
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
        provideRouter([]),
        {
          provide: JobService,
          useValue: {
            getRecruiterJobs: () =>
              of({
                data: [createJob(), createJob('closed')],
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
    expect(
      compiled.querySelector<HTMLAnchorElement>(
        '.job-actions a[href="/jobs/10?returnUrl=%2Frecruiter"]',
      ),
    ).not.toBeNull();
  });

  it('opens close confirmation without changing the job first', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.requestClose(createJob());
    fixture.detectChanges();

    expect(compiled.querySelector('.confirmation-dialog h2')?.textContent).toBe('Close this job?');
  });
});
