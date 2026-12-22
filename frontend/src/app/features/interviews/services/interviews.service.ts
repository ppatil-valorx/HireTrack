import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SUPPRESS_GLOBAL_ERROR_TOAST } from '../../../core/http/http-context.tokens';
import { CandidateInterview } from '../../candidate/applications/models/application.models';
import {
  CandidateInterviewResponseRequest,
  InterviewPage,
  InterviewSlotRequest,
} from '../models/interview.models';

@Injectable({ providedIn: 'root' })
export class InterviewsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiBaseUrl;

  schedule(applicationId: string, request: InterviewSlotRequest): Observable<CandidateInterview> {
    return this.http.post<CandidateInterview>(
      `${this.apiUrl}/applications/${encodeURIComponent(applicationId)}/interviews`,
      request,
      { context: this.inlineErrorContext() },
    );
  }

  reschedule(interviewId: string, request: InterviewSlotRequest): Observable<CandidateInterview> {
    return this.http.patch<CandidateInterview>(
      `${this.apiUrl}/interviews/${encodeURIComponent(interviewId)}`,
      request,
      { context: this.inlineErrorContext() },
    );
  }

  getMyUpcomingInterviews(): Observable<InterviewPage> {
    return this.http.get<InterviewPage>(`${this.apiUrl}/me/interviews`, {
      context: this.inlineErrorContext(),
    });
  }

  respond(
    interviewId: string,
    request: CandidateInterviewResponseRequest,
  ): Observable<CandidateInterview> {
    return this.http.post<CandidateInterview>(
      `${this.apiUrl}/interviews/${encodeURIComponent(interviewId)}/respond`,
      request,
      { context: this.inlineErrorContext() },
    );
  }

  private inlineErrorContext(): HttpContext {
    return new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true);
  }
}
