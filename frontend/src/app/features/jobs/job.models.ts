export const JOB_TYPES = ['full-time', 'part-time', 'internship', 'contract'] 
export const EXPERIENCE_LEVELS = ['fresher', 'junior', 'mid', 'senior'];

export type JobType = (typeof JOB_TYPES)[number];
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export type JobSort = 'postedAt' | 'salary';

export interface JobSummary {
  id: number;
  title: string;
  company: string;
  location: string;
  type: JobType;
  experienceLevel: ExperienceLevel;
  salaryMin: number;
  salaryMax: number;
  skills: string[];
  shortDescription: string;
  postedAt: string;
  lastDateToApply: string;
  status: 'open' | 'closed';
  closedReason: 'closed-by-recruiter' | 'deadline-passed' | null;
}

export interface JobDetail extends JobSummary {
  description: string;
  recruiter: {
    id: number;
    name: string;
  } | null;
  updatedAt: string;
}

export interface JobPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface JobPage {
  data: JobSummary[];
  meta: JobPagination;
}

export interface ExperienceLevelOption {
  value: ExperienceLevel;
  label: string;
  minYears: number;
  maxYears: number | null;
}

export interface JobFilterOptions {
  locations: string[];
  jobTypes: JobType[];
  experienceLevels: ExperienceLevelOption[];
}

export interface JobListingState {
  searchQuery: string;
  location: string;
  type: JobType | '';
  experienceLevel: ExperienceLevel | '';
  salaryMin: number | null;
  salaryMax: number | null;
  sort: JobSort;
  page: number;
  limit: number;
}

export type JobFilterState = Pick<
  JobListingState,
  'location' | 'type' | 'experienceLevel' | 'salaryMin' | 'salaryMax'
>;
