import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SUPPRESS_GLOBAL_ERROR_TOAST } from '../../core/http/http-context.tokens';
import {
  JobDetail,
  JobFilterOptions,
  JobListingState,
  JobPage,
  RecruiterJob,
  RecruiterJobPage,
  RecruiterJobRequest,
} from './job.models';

@Injectable({
  providedIn: 'root',
})
export class JobService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/jobs`;

  getJobs(state: JobListingState): Observable<JobPage> {
    let params = new HttpParams()
      .set('status', 'open')
      .set('page', state.page)
      .set('limit', state.limit)
      .set('sort', state.sort)
      .set('order', 'desc');

    if (state.searchQuery) {
      params = params.set('q', state.searchQuery);
    }
    if (state.location) {
      params = params.set('location', state.location);
    }
    if (state.type) {
      params = params.set('type', state.type);
    }
    if (state.experienceLevel) {
      params = params.set('experienceLevel', state.experienceLevel);
    }
    if (state.salaryMin !== null) {
      params = params.set('salaryMin', state.salaryMin);
    }
    if (state.salaryMax !== null) {
      params = params.set('salaryMax', state.salaryMax);
    }

    return this.http.get<JobPage>(this.apiUrl, {
      params,
      context: this.createInlineErrorContext(),
    });
  }

  getJobById(jobId: number): Observable<JobDetail> {
    return this.http.get<JobDetail>(`${this.apiUrl}/${jobId}`, {
      context: this.createInlineErrorContext(),
    });
  }

  getFilterOptions(): Observable<JobFilterOptions> {
    return this.http.get<JobFilterOptions>(`${environment.apiBaseUrl}/meta`, {
      context: this.createInlineErrorContext(),
    });
  }

  getRecruiterJobs(): Observable<RecruiterJobPage> {
    return this.http.get<RecruiterJobPage>(`${environment.apiBaseUrl}/me/jobs`, {
      params: new HttpParams().set('status', 'all').set('page', 1).set('limit', 50),
      context: this.createInlineErrorContext(),
    });
  }

  createRecruiterJob(request: RecruiterJobRequest): Observable<RecruiterJob> {
    return this.http.post<RecruiterJob>(this.apiUrl, request, {
      context: this.createInlineErrorContext(),
    });
  }

  updateRecruiterJob(
    jobId: number,
    request: Partial<RecruiterJobRequest>,
  ): Observable<RecruiterJob> {
    return this.http.patch<RecruiterJob>(`${this.apiUrl}/${jobId}`, request, {
      context: this.createInlineErrorContext(),
    });
  }

  closeRecruiterJob(jobId: number): Observable<RecruiterJob> {
    return this.http.post<RecruiterJob>(
      `${this.apiUrl}/${jobId}/close`,
      {},
      {
        context: this.createInlineErrorContext(),
      },
    );
  }

  reopenRecruiterJob(jobId: number): Observable<RecruiterJob> {
    return this.http.post<RecruiterJob>(
      `${this.apiUrl}/${jobId}/reopen`,
      {},
      {
        context: this.createInlineErrorContext(),
      },
    );
  }

  deleteRecruiterJob(jobId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${jobId}`, {
      context: this.createInlineErrorContext(),
    });
  }

  private createInlineErrorContext(): HttpContext {
    return new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true);
  }
}
