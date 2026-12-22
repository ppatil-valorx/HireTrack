import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CandidateInterview } from '../../../../candidate/applications/models/application.models';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { InterviewPage } from '../../../../interviews/models/interview.models';
import { InterviewsService } from '../../../../interviews/services/interviews.service';
import { UpcomingInterviews } from './upcoming-interviews';

function createInterview(id: string, startAt: string): CandidateInterview {
  const start = new Date(startAt);
  return {
    id,
    applicationId: `application-${id}`,
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + 30 * 60_000).toISOString(),
    durationMinutes: 30,
    mode: 'online',
    location: 'https://meet.example.com/room',
    status: 'scheduled',
    candidateResponse: null,
    cancelReason: null,
    job: { id: 46, title: 'Angular Engineer', company: 'HireTrack Labs' },
    candidate: { id: 21, name: 'Aarav Sharma' },
    recruiter: { id: 2, name: 'Riya Patel' },
    createdAt: start.toISOString(),
    updatedAt: start.toISOString(),
  };
}

describe('UpcomingInterviews', () => {
  let fixture: ComponentFixture<UpcomingInterviews>;
  let storedInterviews: CandidateInterview[];
  let loadFailure: boolean;
  let responseRequests: Array<{ id: string; response: 'confirm' | 'reschedule'; note?: string }>;
  let service: Pick<InterviewsService, 'getMyUpcomingInterviews' | 'respond'>;
  let successMessages: string[];

  beforeEach(async () => {
    storedInterviews = [
      createInterview('later', '2027-01-05T04:30:00.000Z'),
      createInterview('sooner', '2027-01-04T04:30:00.000Z'),
    ];
    loadFailure = false;
    responseRequests = [];
    successMessages = [];
    service = {
      getMyUpcomingInterviews: () =>
        loadFailure
          ? throwError(() => new Error('offline'))
          : of<InterviewPage>({
              data: storedInterviews,
              meta: { page: 1, limit: 50, total: storedInterviews.length, totalPages: 1 },
            }),
      respond: (id, request) => {
        responseRequests.push({ id, ...request });
        const current = storedInterviews.find((interview) => interview.id === id);
        if (!current) {
          return throwError(() => new Error('Interview was not found.'));
        }
        const updated: CandidateInterview = {
          ...current,
          status: request.response === 'confirm' ? 'confirmed' : 'reschedule-requested',
          candidateResponse: {
            response: request.response,
            note: request.response === 'reschedule' ? request.note : null,
            at: '2026-12-22T04:00:00.000Z',
          },
        };
        storedInterviews = storedInterviews.map((interview) => (interview.id === id ? updated : interview));
        return of(updated);
      },
    };

    await TestBed.configureTestingModule({
      imports: [UpcomingInterviews],
      providers: [
        provideRouter([]),
        { provide: InterviewsService, useValue: service },
        {
          provide: ToastService,
          useValue: {
            success: (message: string) => successMessages.push(message),
            error: () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UpcomingInterviews);
    fixture.detectChanges();
  });

  it('sorts upcoming interviews earliest first and displays interview information', () => {
    expect(fixture.componentInstance.interviews().map((interview) => interview.id)).toEqual([
      'sooner',
      'later',
    ]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('HireTrack Labs');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Riya Patel');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Join online interview');
  });

  it('shows the specified empty state and browse action', () => {
    fixture.componentInstance.interviews.set([]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      "You don't have any upcoming interviews.",
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Browse jobs');
  });

  it('supports retry after a failed load', () => {
    loadFailure = true;
    fixture.componentInstance.loadInterviews();
    fixture.detectChanges();
    expect(fixture.componentInstance.pageState()).toBe('error');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Retry');

    loadFailure = false;
    fixture.componentInstance.loadInterviews();
    expect(fixture.componentInstance.pageState()).toBe('loaded');
  });

  it('confirms an interview through the candidate response endpoint', () => {
    fixture.componentInstance.confirmInterview(fixture.componentInstance.interviews()[0]);

    expect(responseRequests).toEqual([{ id: 'sooner', response: 'confirm' }]);
    expect(fixture.componentInstance.interviews()[0].status).toBe('confirmed');
    expect(successMessages).toContain('Your interview is confirmed.');
  });

  it('requires a reason and sends its predefined message without changing the interview time', () => {
    const interview = fixture.componentInstance.interviews()[0];
    const originalStart = interview.startAt;
    fixture.componentInstance.openRescheduleRequest(interview);
    fixture.componentInstance.submitRescheduleRequest();
    expect(responseRequests).toHaveLength(0);

    fixture.componentInstance.responseForm.controls.reason.setValue('afternoon');
    fixture.componentInstance.submitRescheduleRequest();

    expect(responseRequests).toEqual([
      {
        id: 'sooner',
        response: 'reschedule',
        note: 'Could we please reschedule the interview to an afternoon slot?',
      },
    ]);
    expect(fixture.componentInstance.interviews()[0].startAt).toBe(originalStart);
    expect(fixture.componentInstance.interviews()[0].status).toBe('reschedule-requested');
    expect(fixture.componentInstance.interviews()[0].candidateResponse?.note).toBe(
      'Could we please reschedule the interview to an afternoon slot?',
    );
  });

  it('submits the corresponding predefined message for every reason', () => {
    const component = fixture.componentInstance;
    const expected = [
      ['unavailable', "I won't be available at the scheduled time. Could we please reschedule?"],
      ['prior-commitment', 'I have a prior commitment at that time. Could we schedule the interview for another time?'],
      ['afternoon', 'Could we please reschedule the interview to an afternoon slot?'],
      ['morning', 'Could we please reschedule the interview to a morning slot?'],
      ['personal', "Due to personal reasons, I won't be able to attend at the scheduled time. Could we reschedule?"],
      ['technical', 'I am experiencing technical difficulties and would like to request a rescheduled interview.'],
    ];

    for (const [index, [reason, message]] of expected.entries()) {
      const interview = component.interviews()[0];
      component.openRescheduleRequest(interview);
      component.responseForm.controls.reason.setValue(reason);
      component.submitRescheduleRequest();
      expect(responseRequests[index]).toEqual({ id: 'sooner', response: 'reschedule', note: message });
      expect(component.interviews()[0].candidateResponse?.note).toBe(message);
    }
  });

  it('does not expose a textarea or an Other option and disables submission until a reason is selected', () => {
    const component = fixture.componentInstance;
    component.openRescheduleRequest(component.interviews()[0]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const select = root.querySelector<HTMLSelectElement>('#reschedule-reason');
    expect(root.querySelector('textarea')).toBeNull();
    expect(Array.from(select?.options ?? []).map((option) => option.value)).toEqual([
      '', 'unavailable', 'prior-commitment', 'afternoon', 'morning', 'personal', 'technical',
    ]);
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    expect(responseRequests).toHaveLength(0);

    component.responseForm.controls.reason.setValue('technical');
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });
});
