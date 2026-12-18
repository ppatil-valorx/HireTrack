import { JobSummary } from '../../../jobs/job.models';
import { CandidateResume } from '../../profile/models/candidate-profile.models';

export type ApplicationStage =
  | 'applied'
  | 'screening'
  | 'interview'
  | 'offer'
  | 'hired'
  | 'rejected'
  | 'withdrawn';

export interface ApplicationStageHistoryEntry {
  stage: ApplicationStage;
  at: string;
}

export interface CandidateInterview {
  id: string;
  applicationId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  mode: 'online' | 'onsite';
  location: string;
  status: 'scheduled' | 'confirmed' | 'reschedule-requested' | 'cancelled';
  candidateResponse: {
    response: 'confirm' | 'reschedule';
    note: string | null;
    at: string;
  } | null;
  cancelReason: string | null;
  job: { id: number; title: string; company: string } | null;
  candidate: { id: number; name: string } | null;
  recruiter: { id: number; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateApplication {
  id: string;
  stage: ApplicationStage;
  appliedAt: string;
  updatedAt: string;
  coverNote: string;
  resume: CandidateResume;
  offerSalary: number | null;
  job: JobSummary | null;
  stageHistory: ApplicationStageHistoryEntry[];
  interviews: CandidateInterview[];
}

export interface ApplicationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CandidateApplicationPage {
  data: CandidateApplication[];
  meta: ApplicationPagination;
}

export interface CreateApplicationRequest {
  resumeId: string;
  coverNote?: string;
}
