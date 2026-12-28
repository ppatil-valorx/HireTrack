import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { EMPTY, expand, finalize, Observable, of, reduce, shareReplay, tap, throwError, catchError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CandidateApplication,
  CandidateApplicationPage,
  CreateApplicationRequest,
} from '../models/application.models';

const APPLICATIONS_PAGE_SIZE = 100;

@Injectable({
  providedIn: 'root',
})
export class CandidateApplicationsService {
  private readonly http = inject(HttpClient);
  // This signal stores all applications belonging to the currently active candidate.
  private readonly applicationsState = signal<CandidateApplication[]>([]);
  private readonly hasLoadedApplications = signal(false);
  private applicationsRequest$: Observable<CandidateApplication[]> | null = null;
  private requestVersion = 0;
  private activeCandidateId: number | null = null;

  readonly applications = this.applicationsState.asReadonly();
  readonly appliedJobIds = computed(
    () =>
      new Set(
        this.applicationsState()
          .map((application) => application.job?.id)
          .filter((jobId): jobId is number => typeof jobId === 'number'),
      ),
  );
  readonly isIndexLoaded = this.hasLoadedApplications.asReadonly();
  readonly isLoadingApplications = signal(false);
  readonly applicationStatusError = signal<string | null>(null);

  setCandidate(candidateId: number | null): void {
    if (candidateId === this.activeCandidateId) return;
    this.activeCandidateId = candidateId;
    ++this.requestVersion;
    this.applicationsRequest$ = null;
    this.applicationsState.set([]);
    this.hasLoadedApplications.set(false);
    this.applicationStatusError.set(null);
    this.isLoadingApplications.set(false);
  }

  loadMyApplications(forceRefresh = false): Observable<CandidateApplication[]> {
    if (!forceRefresh && this.hasLoadedApplications()) {
      return of(this.applicationsState());
    }

    if (this.applicationsRequest$) {
      return this.applicationsRequest$;
    }

    this.isLoadingApplications.set(true);
    this.applicationStatusError.set(null);

    const requestVersion = this.requestVersion;
    const request$ = this.getApplicationsPage(1).pipe(
      expand((page) =>
        page.meta.page < page.meta.totalPages
          ? this.getApplicationsPage(page.meta.page + 1)
          : EMPTY,
      ),
      reduce(
        (applications, page) => [...applications, ...page.data],
        [] as CandidateApplication[],
      ),
      tap((applications) => {
        if (requestVersion === this.requestVersion) {
          this.applicationsState.set(applications);
          this.hasLoadedApplications.set(true);
        }
      }),
      catchError((error: unknown) => {
        if (requestVersion === this.requestVersion) {
          this.applicationStatusError.set('Application status could not be loaded.');
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (requestVersion === this.requestVersion) {
          this.isLoadingApplications.set(false);
          this.applicationsRequest$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.applicationsRequest$ = request$;
    return request$;
  }

  hasApplied(jobId: number): boolean {
    return this.appliedJobIds().has(jobId);
  }

  getApplicationForJob(jobId: number): CandidateApplication | null {
    return (
      this.applicationsState().find((application) => application.job?.id === jobId) ?? null
    );
  }

  createApplication(
    jobId: number,
    request: CreateApplicationRequest,
  ): Observable<CandidateApplication> {
    return this.http
      .post<CandidateApplication>(
        `${environment.apiBaseUrl}/jobs/${jobId}/applications`,
        request,
      )
      .pipe(tap((application) => this.upsertApplication(application)));
  }

  getApplication(applicationId: string): Observable<CandidateApplication> {
    return this.http
      .get<CandidateApplication>(
        `${environment.apiBaseUrl}/applications/${encodeURIComponent(applicationId)}`,
      )
      .pipe(tap((application) => this.upsertApplication(application)));
  }

  withdrawApplication(applicationId: string): Observable<CandidateApplication> {
    return this.http
      .post<CandidateApplication>(
        `${environment.apiBaseUrl}/applications/${encodeURIComponent(applicationId)}/withdraw`,
        {},
      )
      .pipe(tap((application) => this.upsertApplication(application)));
  }

  private getApplicationsPage(page: number): Observable<CandidateApplicationPage> {
    const params = new HttpParams()
      .set('page', page)
      .set('limit', APPLICATIONS_PAGE_SIZE);

    return this.http.get<CandidateApplicationPage>(
      `${environment.apiBaseUrl}/me/applications`,
      { params },
    );
  }

  private upsertApplication(application: CandidateApplication): void {
    this.applicationsState.update((applications) => {
      const currentIndex = applications.findIndex(
        (currentApplication) => currentApplication.id === application.id,
      );

      if (currentIndex < 0) {
        return [...applications, application];
      }

      return applications.map((currentApplication, index) =>
        index === currentIndex ? application : currentApplication,
      );
    });
  }
}
