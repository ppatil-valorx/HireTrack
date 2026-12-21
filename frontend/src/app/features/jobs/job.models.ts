export const JOB_TYPES = ['full-time', 'part-time', 'internship', 'contract'];
export const EXPERIENCE_LEVELS = ['fresher', 'junior', 'mid', 'senior'];

export type JobType = (typeof JOB_TYPES)[number];
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export interface ExperienceLevelOption {
  value: ExperienceLevel;
  label: string;
  minYears: number;
  maxYears: number | null;
}

export const EXPERIENCE_LEVEL_OPTIONS: readonly ExperienceLevelOption[] = [
  { value: 'fresher', label: 'Fresher (0-1 years)', minYears: 0, maxYears: 1 },
  { value: 'junior', label: 'Junior (1-3 years)', minYears: 1, maxYears: 3 },
  { value: 'mid', label: 'Mid-level (3-6 years)', minYears: 3, maxYears: 6 },
  { value: 'senior', label: 'Senior (6+ years)', minYears: 6, maxYears: null },
];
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

export type ApplicantStageCounts = Record<
  'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected' | 'withdrawn',
  number
> & {
  total: number;
};

export interface RecruiterJob extends JobDetail {
  applicantCounts: ApplicantStageCounts;
}

export interface RecruiterJobPage {
  data: RecruiterJob[];
  meta: JobPagination;
}

export interface RecruiterJobRequest {
  title: string;
  description: string;
  location: string;
  type: JobType;
  experienceLevel: ExperienceLevel;
  salaryMin: number;
  salaryMax: number;
  skills: string[];
  lastDateToApply: string;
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
