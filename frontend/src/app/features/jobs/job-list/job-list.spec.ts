import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, NEVER, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { CandidateApplicationsService } from '../../candidate/applications/services/candidate-applications.service';
import { JobFilterOptions, JobPage } from '../job.models';
import { JobService } from '../job.service';
import { JobList } from './job-list';

const TEST_FILTER_OPTIONS: JobFilterOptions = {
  locations: ['Toronto'],
  jobTypes: ['full-time'],
  experienceLevels: [{ value: 'senior', label: 'Senior', minYears: 5, maxYears: null }],
};

describe('JobList', () => {
  let queryParameters: BehaviorSubject<ParamMap>;
  let lastNavigation: { queryParams: Record<string, unknown>; replaceUrl?: boolean } | null;
  let fixture: ComponentFixture<JobList>;

  beforeEach(async () => {
    queryParameters = new BehaviorSubject(convertToParamMap({}));
    lastNavigation = null;

    await TestBed.configureTestingModule({
      imports: [JobList],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: queryParameters.value },
            queryParamMap: queryParameters.asObservable(),
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: (
              _commands: unknown[],
              options: { queryParams: Record<string, unknown>; replaceUrl?: boolean },
            ) => {
              lastNavigation = options;
              return Promise.resolve(true);
            },
          },
        },
        {
          provide: JobService,
          useValue: {
            getFilterOptions: () => of(TEST_FILTER_OPTIONS),
            getJobs: (_state: unknown): typeof NEVER => NEVER,
          },
        },
        {
          provide: CandidateApplicationsService,
          useValue: {
            applicationStatusError: () => null,
            setCandidate: () => undefined,
            loadMyApplications: () => of([]),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: () => null,
          },
        },
      ],
    }).compileComponents();
  });

  function renderJobList(): HTMLElement {
    fixture = TestBed.createComponent(JobList);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('reflects URL filter values on load and when browser history changes the URL', () => {
    const activeFilters = {
      q: 'designer',
      location: 'Toronto',
      sort: 'salary',
      page: '4',
    };
    queryParameters.next(convertToParamMap(activeFilters));
    const compiled = renderJobList();

    expect(compiled.querySelector('.text-button')?.textContent?.trim()).toBe('Reset all');

    queryParameters.next(
      convertToParamMap({ q: 'designer', sort: 'postedAt', page: '2', limit: '20' }),
    );
    fixture.detectChanges();
    expect(compiled.querySelector('.text-button')).toBeNull();

    queryParameters.next(convertToParamMap(activeFilters));
    fixture.detectChanges();
    expect(compiled.querySelector('.text-button')?.textContent?.trim()).toBe('Reset all');
    fixture.destroy();
  });

  it('resets filter values and pagination through the existing Reset all action', () => {
    queryParameters.next(
      convertToParamMap({
        q: 'designer',
        location: 'Toronto',
        type: 'full-time',
        experienceLevel: 'senior',
        salaryMin: '50000',
        salaryMax: '120000',
        sort: 'salary',
        page: '4',
        limit: '20',
      }),
    );
    const compiled = renderJobList();

    compiled.querySelector<HTMLButtonElement>('.text-button')?.click();
    fixture.detectChanges();

    expect(lastNavigation?.replaceUrl).toBe(true);
    expect(lastNavigation?.queryParams).toEqual({
      q: null,
      location: null,
      type: null,
      experienceLevel: null,
      salaryMin: null,
      salaryMax: null,
      sort: 'postedAt',
      order: 'desc',
      page: 1,
      limit: 10,
    });

    queryParameters.next(convertToParamMap({ sort: 'postedAt', page: '1', limit: '10' }));
    fixture.detectChanges();
    expect(compiled.querySelector('.text-button')).toBeNull();
    fixture.destroy();
  });

  it('ignores search, sort, and pagination when deciding whether filters are selected', () => {
    queryParameters.next(
      convertToParamMap({ q: 'designer', sort: 'salary', page: '5', limit: '20' }),
    );
    const compiled = renderJobList();

    expect(compiled.querySelector('.text-button')).toBeNull();
    fixture.destroy();
  });
});
