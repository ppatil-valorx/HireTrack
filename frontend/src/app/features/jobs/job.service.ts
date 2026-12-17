import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  JobDetail,
  JobFilterOptions,
  JobListingState,
  JobPage,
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

    return this.http.get<JobPage>(this.apiUrl, { params });
  }

  getJobById(jobId: number): Observable<JobDetail> {
    return this.http.get<JobDetail>(`${this.apiUrl}/${jobId}`);
  }

  getFilterOptions(): Observable<JobFilterOptions> {
    return this.http.get<JobFilterOptions>(`${environment.apiBaseUrl}/meta`);
  }
}
