import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JobFilterOptions, JobFilterState } from '../../job.models';
import { JobFilters } from './job-filters';

const DEFAULT_FILTERS: JobFilterState = {
  location: '',
  type: '',
  experienceLevel: '',
  salaryMin: null,
  salaryMax: null,
};

const TEST_OPTIONS: JobFilterOptions = {
  locations: ['Toronto'],
  jobTypes: ['full-time'],
  experienceLevels: [{ value: 'senior', label: 'Senior', minYears: 5, maxYears: null }],
};

describe('JobFilters', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JobFilters],
    }).compileComponents();
  });

  function renderFilters(filters: JobFilterState): ComponentFixture<JobFilters> {
    const fixture = TestBed.createComponent(JobFilters);
    fixture.componentRef.setInput('filters', filters);
    fixture.componentRef.setInput('options', TEST_OPTIONS);
    fixture.detectChanges();
    return fixture;
  }

  it('hides Reset all when no filter differs from its default', () => {
    const fixture = renderFilters(DEFAULT_FILTERS);

    expect(fixture.nativeElement.querySelector('.text-button')).toBeNull();
    fixture.destroy();
  });

  it('shows Reset all for each individual filter and hides it when cleared', () => {
    const fixture = renderFilters(DEFAULT_FILTERS);
    const selectedFilters: JobFilterState[] = [
      { ...DEFAULT_FILTERS, location: 'Toronto' },
      { ...DEFAULT_FILTERS, type: 'full-time' },
      { ...DEFAULT_FILTERS, experienceLevel: 'senior' },
      { ...DEFAULT_FILTERS, salaryMin: 0 },
      { ...DEFAULT_FILTERS, salaryMax: 100_000 },
      {
        location: 'Toronto',
        type: 'full-time',
        experienceLevel: 'senior',
        salaryMin: 50_000,
        salaryMax: 100_000,
      },
    ];

    for (const filters of selectedFilters) {
      fixture.componentRef.setInput('filters', filters);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.text-button')?.textContent?.trim()).toBe(
        'Reset all',
      );
    }

    fixture.componentRef.setInput('filters', DEFAULT_FILTERS);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.text-button')).toBeNull();
    fixture.destroy();
  });

  it('continues to emit reset when the button is available', () => {
    const fixture = renderFilters({ ...DEFAULT_FILTERS, location: 'Toronto' });
    const compiled = fixture.nativeElement as HTMLElement;
    let resetEmitted = false;
    fixture.componentInstance.reset.subscribe(() => {
      resetEmitted = true;
    });

    compiled.querySelector<HTMLButtonElement>('.text-button')?.click();

    expect(resetEmitted).toBe(true);
    fixture.destroy();
  });
});
