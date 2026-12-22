import {
  ApplicationPagination,
  CandidateInterview,
} from '../../candidate/applications/models/application.models';

export type InterviewDuration = 30 | 45 | 60 | 90 | 120 | 150 | 180;
export type InterviewMode = 'online' | 'onsite';

export interface InterviewSlotRequest {
  startAt: string;
  durationMinutes: InterviewDuration;
  mode: InterviewMode;
  location: string;
}

export type CandidateInterviewResponseRequest =
  | { response: 'confirm' }
  | { response: 'reschedule'; note: string };

export interface InterviewPage {
  data: CandidateInterview[];
  meta: ApplicationPagination;
}

export interface InterviewConflict {
  interviewId: string | number | null;
  startAt: string;
  endAt: string;
  conflictFor: 'recruiter' | 'candidate' | 'both';
  summary: string;
}
