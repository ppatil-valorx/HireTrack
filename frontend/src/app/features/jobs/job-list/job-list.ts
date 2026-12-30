import { Component, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';

import { toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  map,
  of,
  shareReplay,
  startWith,
  Subject,
  switchMap,
  tap,
  withLatestFrom,
} from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { JobCard } from './job-card/job-card';
import { JobFilters } from './job-filters/job-filters';
import { JobService } from '../job.service';
import { CandidateApplicationsService } from '../../candidate/applications/services/candidate-applications.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  EXPERIENCE_LEVELS,
  JOB_TYPES,
  JobFilterState,
  JobFilterOptions,
  JobListingState,
  JobPage,
  JobType,
  ExperienceLevel,
} from '../job.models';

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;
const PAGE_SIZE_OPTIONS = [10, 20, 50];
const SEARCH_DEBOUNCE_MS = 350;

const EMPTY_JOB_PAGE: JobPage = {
  data: [],
  meta: { page: 1, limit: DEFAULT_PAGE_SIZE, total: 0, totalPages: 1 },
};

const EMPTY_FILTER_OPTIONS: JobFilterOptions = {
  locations: [],
  jobTypes: [...JOB_TYPES],
  experienceLevels: [],
};

function parseNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') {
    return null;
  }

  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : null;
}

function parsePositiveInteger(value: string | null, fallback: number, maximum: number): number {
  if (value === null || !/^\d+$/.test(value)) {
    return fallback;
  }

  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue >= 1 && parsedValue <= maximum
    ? parsedValue
    : fallback;
}

function parseListingState(params: ParamMap): JobListingState {
  const minimumSalary = parseNumber(params.get('salaryMin'));
  const maximumSalary = parseNumber(params.get('salaryMax'));
  const hasValidSalaryRange =
    minimumSalary === null || maximumSalary === null || minimumSalary <= maximumSalary;
  const requestedType = params.get('type');
  const requestedLevel = params.get('experienceLevel');
  const requestedSort = params.get('sort');

  return {
    searchQuery: params.get('q')?.trim() ?? '',
    location: params.get('location')?.trim() ?? '',
    type:
      requestedType && JOB_TYPES.includes(requestedType as JobType)
        ? (requestedType as JobType)
        : '',
    experienceLevel:
      requestedLevel && EXPERIENCE_LEVELS.includes(requestedLevel as ExperienceLevel)
        ? (requestedLevel as ExperienceLevel)
        : '',
    salaryMin: hasValidSalaryRange ? minimumSalary : null,
    salaryMax: hasValidSalaryRange ? maximumSalary : null,
    sort: requestedSort === 'salary' ? 'salary' : 'postedAt',
    page: parsePositiveInteger(params.get('page'), 1, Number.MAX_SAFE_INTEGER),
    limit: parsePositiveInteger(params.get('limit'), DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

function areListingStatesEqual(first: JobListingState, second: JobListingState): boolean {
  return (
    first.searchQuery === second.searchQuery &&
    first.location === second.location &&
    first.type === second.type &&
    first.experienceLevel === second.experienceLevel &&
    first.salaryMin === second.salaryMin &&
    first.salaryMax === second.salaryMax &&
    first.sort === second.sort &&
    first.page === second.page &&
    first.limit === second.limit
  );
}

@Component({
  selector: 'app-job-list',
  imports: [ReactiveFormsModule, JobCard, JobFilters],
  templateUrl: './job-list.html',
  styleUrl: './job-list.scss',
})
export class JobList implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly jobService = inject(JobService);
  readonly candidateApplications = inject(CandidateApplicationsService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly retryRequests = new Subject<void>();

  private readonly listingState$ = this.route.queryParamMap.pipe(
    map((params) => parseListingState(params)),
    distinctUntilChanged(areListingStatesEqual),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly listingState = toSignal(this.listingState$, {
    
    initialValue: parseListingState(this.route.snapshot.queryParamMap),
  });

  readonly searchControl = new FormControl(this.listingState().searchQuery, {
    nonNullable: true,
  });
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly filterOptionsError = signal<string | null>(null);
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;

  get currentListingUrl(): string {
    return this.router.url;
  }

  readonly filterOptions = toSignal(
    this.jobService.getFilterOptions().pipe(
      catchError((error: unknown) => {
        this.filterOptionsError.set(
          'Filter options could not be loaded. You can still search jobs.',
        );
        console.error('Unable to load HireTrack job filter options.', error);
        return of(EMPTY_FILTER_OPTIONS);
      }),
    ),
    { initialValue: EMPTY_FILTER_OPTIONS },
  );

  readonly jobPage = toSignal(
    combineLatest([this.listingState$, this.retryRequests.pipe(startWith(undefined))]).pipe(
      switchMap(([state]) => {
        this.isLoading.set(true);
        this.loadError.set(null);

        return this.jobService.getJobs(state).pipe(
          tap((page) => {
            if (state.page > page.meta.totalPages) {
              this.updateUrl({ page: page.meta.totalPages }, true);
            }
          }),
          catchError((error: unknown) => {
            this.loadError.set('Jobs could not be loaded. Check your connection and retry.');
            console.error('Unable to load HireTrack jobs.', error);
            return of(EMPTY_JOB_PAGE);
          }),
          finalize(() => this.isLoading.set(false)),
        );
      }),
    ),
    { initialValue: EMPTY_JOB_PAGE },
  );

  constructor() {
    effect(() => {
      const currentUser = this.authService.currentUser();
      const candidateId = currentUser?.role === 'candidate' ? currentUser.id : null;
      this.candidateApplications.setCandidate(candidateId);
      if (candidateId !== null) {
        this.candidateApplications.loadMyApplications().pipe(
          catchError((error: unknown) => {
            console.error('Unable to load candidate application status.', error);
            return EMPTY;
          }),
          takeUntilDestroyed(this.destroyRef),
        ).subscribe();
      }
    });
    effect(() => {
      const currentSearch = this.listingState().searchQuery;
      if (this.searchControl.value !== currentSearch) {
        this.searchControl.setValue(currentSearch, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(
        map((searchQuery) => searchQuery.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        withLatestFrom(this.listingState$),
        filter(([searchQuery, state]) => searchQuery !== state.searchQuery),
        tap(([searchQuery]) => this.updateUrl({ searchQuery, page: 1 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  updateFilters(filters: Partial<JobFilterState>): void {
    this.updateUrl({ ...filters, page: 1 });
  }

  resetListing(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.updateUrl(
      {
        searchQuery: '',
        location: '',
        type: '',
        experienceLevel: '',
        salaryMin: null,
        salaryMax: null,
        sort: 'postedAt',
        page: 1,
        limit: DEFAULT_PAGE_SIZE,
      },
      true,
    );
  }

  changeSort(sort: JobListingState['sort']): void {
    this.updateUrl({ sort, page: 1 });
  }

  changePageSize(limit: number): void {
    if (PAGE_SIZE_OPTIONS.includes(limit)) {
      this.updateUrl({ limit, page: 1 });
    }
  }

  goToPage(page: number): void {
    const totalPages = this.jobPage().meta.totalPages;
    const validPage = Math.min(Math.max(Math.trunc(page), 1), totalPages);
    this.updateUrl({ page: validPage });
  }

  retry(): void {
    this.retryRequests.next();
  }

  private updateUrl(updates: Partial<JobListingState>, replaceUrl = false): void {
    const nextState = { ...this.listingState(), ...updates };
    if (areListingStatesEqual(nextState, this.listingState())) {
      return;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: nextState.searchQuery || null,
        location: nextState.location || null,
        type: nextState.type || null,
        experienceLevel: nextState.experienceLevel || null,
        salaryMin: nextState.salaryMin,
        salaryMax: nextState.salaryMax,
        sort: nextState.sort,
        order: 'desc',
        page: nextState.page,
        limit: nextState.limit,
      },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
