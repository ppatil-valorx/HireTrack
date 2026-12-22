import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { InterviewsService } from './interviews.service';

describe('InterviewsService', () => {
  let service: InterviewsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(InterviewsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts a recruiter schedule with the backend slot fields', () => {
    service
      .schedule('application-7', {
        startAt: '2027-01-04T04:30:00.000Z',
        durationMinutes: 30,
        mode: 'online',
        location: 'https://meet.example.com/room',
      })
      .subscribe();

    const request = http.expectOne(
      `${environment.apiBaseUrl}/applications/application-7/interviews`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      startAt: '2027-01-04T04:30:00.000Z',
      durationMinutes: 30,
      mode: 'online',
      location: 'https://meet.example.com/room',
    });
    request.flush({ id: 'interview-9' });
  });

  it('loads the authenticated user interview page', () => {
    service.getMyUpcomingInterviews().subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/me/interviews`);
    expect(request.request.method).toBe('GET');
    request.flush({ data: [], meta: { page: 1, limit: 50, total: 0, totalPages: 0 } });
  });

  it('posts candidate response payloads to the supported response endpoint', () => {
    service.respond('interview-9', { response: 'reschedule', note: 'Could we move this?' }).subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/interviews/interview-9/respond`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ response: 'reschedule', note: 'Could we move this?' });
    request.flush({ id: 'interview-9' });
  });

  it('patches recruiter reschedules with the supported slot fields', () => {
    service
      .reschedule('interview-9', {
        startAt: '2027-01-04T04:30:00.000Z',
        durationMinutes: 45,
        mode: 'onsite',
        location: '123 Sample Street, Pune',
      })
      .subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/interviews/interview-9`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      startAt: '2027-01-04T04:30:00.000Z',
      durationMinutes: 45,
      mode: 'onsite',
      location: '123 Sample Street, Pune',
    });
    request.flush({ id: 'interview-9' });
  });
});
