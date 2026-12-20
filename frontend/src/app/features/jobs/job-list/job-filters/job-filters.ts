import { Component, computed, input, output, signal } from '@angular/core';
import {
  EXPERIENCE_LEVELS,
  JOB_TYPES,
  ExperienceLevel,
  JobFilterOptions,
  JobFilterState,
  JobType,
} from '../../job.models';

function isJobType(value: string): value is JobType {
  return (JOB_TYPES as readonly string[]).includes(value);
}

function isExperienceLevel(value: string): value is ExperienceLevel {
  return (EXPERIENCE_LEVELS as readonly string[]).includes(value);
}

function parseSalary(value: string): number | null | undefined {
  if (!value.trim()) {
    return null;
  }

  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue >= 0 && parsedValue <= 100_000_000
    ? parsedValue
    : undefined;
}

@Component({
  selector: 'app-job-filters',
  templateUrl: './job-filters.html',
  styleUrl: './job-filters.scss',
})
export class JobFilters {
  readonly filters = input.required<JobFilterState>();
  readonly options = input.required<JobFilterOptions>();
  readonly filtersChange = output<Partial<JobFilterState>>();
  readonly reset = output<void>();
  readonly salaryError = signal('');
  readonly hasSelectedFilters = computed(() => {
    const filters = this.filters();
    return (
      filters.location.trim() !== '' ||
      filters.type !== '' ||
      filters.experienceLevel !== '' ||
      filters.salaryMin !== null ||
      filters.salaryMax !== null
    );
  });

  setLocation(location: string): void {
    this.filtersChange.emit({ location });
  }

  setJobType(type: string): void {
    if (type === '' || isJobType(type)) {
      this.filtersChange.emit({ type });
    }
  }

  setExperienceLevel(level: string): void {
    if (level === '' || isExperienceLevel(level)) {
      this.filtersChange.emit({ experienceLevel: level });
    }
  }

  setSalaryRange(minimumValue: string, maximumValue: string): void {
    const salaryMin = parseSalary(minimumValue);
    const salaryMax = parseSalary(maximumValue);

    if (salaryMin === undefined || salaryMax === undefined) {
      this.salaryError.set('Enter whole-number salaries between 0 and 100,000,000.');
      return;
    }
    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
      this.salaryError.set('Minimum salary must not exceed maximum salary.');
      return;
    }

    this.salaryError.set('');
    this.filtersChange.emit({ salaryMin, salaryMax });
  }
}
