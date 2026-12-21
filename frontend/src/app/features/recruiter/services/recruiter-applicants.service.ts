import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SUPPRESS_GLOBAL_ERROR_TOAST } from '../../../core/http/http-context.tokens';
import {
  RECRUITER_APPLICANT_STAGES,
  RecruiterApplicantBoard,
  RecruiterApplicantFilters,
  RecruiterApplicationDetails,
  RecruiterStageUpdateRequest,
} from '../models/recruiter-applicant.models';

@Injectable({
  providedIn: 'root',
})
export class RecruiterApplicantsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiBaseUrl;

  getApplicantBoard(
    jobId: number,
    filters: RecruiterApplicantFilters,
  ): Observable<RecruiterApplicantBoard> {
    let params = new HttpParams().set(
      'stage',
      RECRUITER_APPLICANT_STAGES.map((stage) => stage.value).join(','),
    );
    if (filters.query) {
      params = params.set('q', filters.query);
    }
    if (filters.skill) {
      params = params.set('skill', filters.skill);
    }
    if (filters.minExperience !== null) {
      params = params.set('minExperience', filters.minExperience);
    }

    return this.http.get<RecruiterApplicantBoard>(`${this.apiUrl}/jobs/${jobId}/applications`, {
      params,
      context: this.createInlineErrorContext(),
    });
  }

  getApplicationDetails(applicationId: string): Observable<RecruiterApplicationDetails> {
    return this.http.get<RecruiterApplicationDetails>(
      `${this.apiUrl}/applications/${encodeURIComponent(applicationId)}`,
      { context: this.createInlineErrorContext() },
    );
  }

  updateApplicationStage(
    applicationId: string,
    request: RecruiterStageUpdateRequest,
  ): Observable<RecruiterApplicationDetails> {
    return this.http.patch<RecruiterApplicationDetails>(
      `${this.apiUrl}/applications/${encodeURIComponent(applicationId)}/stage`,
      request,
      { context: this.createInlineErrorContext() },
    );
  }

  private createInlineErrorContext(): HttpContext {
    return new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true);
  }
}
