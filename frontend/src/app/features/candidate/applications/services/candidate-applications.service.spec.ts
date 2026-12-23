import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CandidateApplicationsService } from './candidate-applications.service';
import { environment } from '../../../../../environments/environment';
import { CandidateApplicationPage } from '../models/application.models';

describe('CandidateApplicationsService cache ownership', () => {
  let service: CandidateApplicationsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CandidateApplicationsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function page(jobId: number): CandidateApplicationPage {
    return {
      data: [{ id: `application-${jobId}`, stage: 'applied', job: { id: jobId } } as CandidateApplicationPage['data'][number]],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    };
  }

  it('clears applied status on logout and allows a new candidate to load their own status', () => {
    service.setCandidate(1);
    service.loadMyApplications().subscribe();
    http.expectOne((request) => request.url === `${environment.apiBaseUrl}/me/applications`).flush(page(46));
    expect(service.hasApplied(46)).toBe(true);

    service.setCandidate(null);
    expect(service.hasApplied(46)).toBe(false);
    expect(service.applications()).toEqual([]);

    service.setCandidate(2);
    service.loadMyApplications().subscribe();
    http.expectOne((request) => request.url === `${environment.apiBaseUrl}/me/applications`).flush(page(88));
    expect(service.hasApplied(46)).toBe(false);
    expect(service.hasApplied(88)).toBe(true);
  });

  it('ignores a stale candidate response after switching accounts', () => {
    service.setCandidate(1);
    service.loadMyApplications().subscribe();
    const candidateARequest = http.expectOne(`${environment.apiBaseUrl}/me/applications?page=1&limit=100`);

    service.setCandidate(2);
    service.loadMyApplications().subscribe();
    const candidateBRequest = http.expectOne(`${environment.apiBaseUrl}/me/applications?page=1&limit=100`);
    candidateBRequest.flush(page(88));
    candidateARequest.flush(page(46));

    expect(service.applications().map((application) => application.job?.id)).toEqual([88]);
    expect(service.hasApplied(46)).toBe(false);
  });
});
