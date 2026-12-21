import {
  CandidateInterview,
  ApplicationStage,
} from '../../candidate/applications/models/application.models';
import {
  CandidateProfile,
  CandidateResume,
} from '../../candidate/profile/models/candidate-profile.models';
import { ApplicantStageCounts, JobSummary } from '../../jobs/job.models';

export const RECRUITER_APPLICANT_STAGES = [
  { value: 'applied', label: 'Applied' },
  { value: 'screening', label: 'Screening' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'hired', label: 'Hired' },
  { value: 'rejected', label: 'Rejected' },
] as const satisfies readonly { value: Exclude<ApplicationStage, 'withdrawn'>; label: string }[];

export type RecruiterApplicantStage = (typeof RECRUITER_APPLICANT_STAGES)[number]['value'];

export interface RecruiterApplicantFilters {
  query: string;
  skill: string;
  minExperience: number | null;
}

export interface RecruiterApplicantSummary {
  id: number;
  name: string;
  headline: string;
  location: string;
  skills: string[];
  totalExperienceYears: number;
}

export interface RecruiterApplicantCard {
  id: string;
  stage: ApplicationStage;
  appliedAt: string;
  updatedAt: string;
  candidate: RecruiterApplicantSummary | null;
  nextInterviewAt: string | null;
}

export interface RecruiterApplicantBoard {
  job: {
    id: number;
    title: string;
    status: 'open' | 'closed';
  };
  counts: ApplicantStageCounts;
  data: RecruiterApplicantCard[];
}

export interface RecruiterApplicationStageHistoryEntry {
  stage: ApplicationStage;
  at: string;
  by: 'candidate' | 'recruiter';
  note: string | null;
}

export interface RecruiterApplicationDetails {
  id: string;
  stage: ApplicationStage;
  appliedAt: string;
  updatedAt: string;
  coverNote: string;
  resume: CandidateResume | null;
  offerSalary: number | null;
  rejectionReason: string | null;
  job: JobSummary | null;
  candidate: CandidateProfile | null;
  stageHistory: RecruiterApplicationStageHistoryEntry[];
  interviews: CandidateInterview[];
  noteCount: number;
}

export type RecruiterStageUpdateRequest =
  | { stage: 'screening' | 'interview' | 'hired' }
  | { stage: 'offer'; offerSalary: number }
  | { stage: 'rejected'; reason: string };
