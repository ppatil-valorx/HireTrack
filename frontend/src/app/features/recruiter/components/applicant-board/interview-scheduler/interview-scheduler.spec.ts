import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { defer, of, throwError } from 'rxjs';
import { CandidateInterview } from '../../../../candidate/applications/models/application.models';
import { ToastService } from '../../../../../core/notifications/toast.service';
import {
  InterviewPage,
  InterviewSlotRequest,
} from '../../../../interviews/models/interview.models';
import { InterviewsService } from '../../../../interviews/services/interviews.service';
import { InterviewScheduler } from './interview-scheduler';

function nextWeekday(offset = 1): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  while (date.getDay() === 0 || date.getDay() === 6) {
    date.setDate(date.getDate() + 1);
  }
  return date;
}

function localDateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createInterview(startAt: string, durationMinutes: number): CandidateInterview {
  const start = new Date(startAt);
  return {
    id: 'interview-9',
    applicationId: 'application-7',
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + durationMinutes * 60_000).toISOString(),
    durationMinutes,
    mode: 'online',
    location: 'https://meet.example.com/room',
    status: 'scheduled',
    candidateResponse: null,
    cancelReason: null,
    job: { id: 46, title: 'Angular Engineer', company: 'HireTrack Labs' },
    candidate: { id: 21, name: 'Aarav Sharma' },
    recruiter: { id: 2, name: 'Recruiter' },
    createdAt: start.toISOString(),
    updatedAt: start.toISOString(),
  };
}

describe('InterviewScheduler', () => {
  let fixture: ComponentFixture<InterviewScheduler>;
  let scheduleRequests: Array<{ applicationId: string; request: InterviewSlotRequest }>;
  let rescheduleRequests: Array<{ interviewId: string; request: InterviewSlotRequest }>;
  let knownInterviews: CandidateInterview[];
  let apiFailure: unknown | null;
  let successMessages: string[];
  let errorMessages: string[];
  let service: Pick<
    InterviewsService,
    'schedule' | 'reschedule' | 'getMyUpcomingInterviews'
  >;

  beforeEach(async () => {
    scheduleRequests = [];
    rescheduleRequests = [];
    knownInterviews = [];
    apiFailure = null;
    successMessages = [];
    errorMessages = [];
    service = {
      schedule: (applicationId, request) => {
        return defer(() => {
          scheduleRequests.push({ applicationId, request });
          return apiFailure
            ? throwError(() => apiFailure)
            : of(createInterview(request.startAt, request.durationMinutes));
        });
      },
      reschedule: (interviewId, request) => {
        return defer(() => {
          rescheduleRequests.push({ interviewId, request });
          return apiFailure
            ? throwError(() => apiFailure)
            : of(createInterview(request.startAt, request.durationMinutes));
        });
      },
      getMyUpcomingInterviews: () =>
        of<InterviewPage>({
          data: knownInterviews,
          meta: { page: 1, limit: 50, total: knownInterviews.length, totalPages: 1 },
        }),
    };

    await TestBed.configureTestingModule({
      imports: [InterviewScheduler],
      providers: [
        { provide: InterviewsService, useValue: service },
        {
          provide: ToastService,
          useValue: {
            success: (message: string) => successMessages.push(message),
            error: (message: string) => errorMessages.push(message),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InterviewScheduler);
    fixture.componentRef.setInput('applicationId', 'application-7');
    fixture.componentRef.setInput('applicantName', 'Aarav Sharma');
    fixture.detectChanges();
  });

  function setValidSlot(time = '10:00', durationMinutes: 30 | 45 | 60 | 90 | 120 | 150 | 180 = 30): void {
    fixture.componentInstance.form.setValue({
      date: localDateValue(nextWeekday(2)),
      time,
      durationMinutes,
      mode: 'online',
      meetingUrl: 'https://meet.example.com/room',
      address: '',
    });
  }

  it('supports all seven interview durations', () => {
    expect(fixture.componentInstance.durationOptions).toEqual([30, 45, 60, 90, 120, 150, 180]);
  });

  it('rejects past dates, weekends, past times and times outside working hours', () => {
    const today = new Date();
    fixture.componentInstance.form.controls.date.setValue(localDateValue(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)));
    expect(fixture.componentInstance.form.controls.date.hasError('pastDate')).toBe(true);

    const weekend = new Date();
    weekend.setHours(0, 0, 0, 0);
    weekend.setDate(weekend.getDate() + 1);
    while (weekend.getDay() !== 6) {
      weekend.setDate(weekend.getDate() + 1);
    }
    fixture.componentInstance.form.controls.date.setValue(localDateValue(weekend));
    expect(fixture.componentInstance.form.controls.date.hasError('weekend')).toBe(true);

    setValidSlot('08:59');
    expect(fixture.componentInstance.form.hasError('outsideHours')).toBe(true);
    setValidSlot('17:31', 30);
    expect(fixture.componentInstance.form.hasError('endsAfterHours')).toBe(true);
  });

  it('applies mode-specific required and optional URL validation', () => {
    const component = fixture.componentInstance;
    setValidSlot();
    const urlControl = component.form.controls.meetingUrl;
    for (const url of ['https://meet.example.com/room', 'http://meet.example.com/room']) {
      urlControl.setValue(url);
      expect(urlControl.valid).toBe(true);
    }
    for (const url of ['meet.example.com/room', 'https://', 'ftp://meet.example.com/room', '   ']) {
      urlControl.setValue(url);
      expect(urlControl.getError('meetingUrl')).toBe(true);
    }

    component.form.controls.mode.setValue('onsite');
    urlControl.setValue('');
    expect(urlControl.valid).toBe(true);
    urlControl.setValue('not a url');
    expect(urlControl.hasError('meetingUrl')).toBe(true);
    component.form.controls.meetingUrl.setValue('');
    component.form.controls.address.setValue('    ');
    expect(component.form.controls.address.hasError('required')).toBe(true);
    component.form.controls.address.setValue('Pune');
    expect(component.form.controls.address.hasError('minlength')).toBe(true);
    component.form.controls.address.setValue('123 Sample Street, Pune');
    expect(component.form.controls.address.valid).toBe(true);
    component.form.controls.mode.setValue('online');
    expect(component.form.controls.address.valid).toBe(true);
    urlControl.setValue('');
    expect(urlControl.hasError('required')).toBe(true);
    component.form.controls.mode.setValue('onsite');
    component.form.controls.meetingUrl.setValue('https://meet.example.com/room');
    expect(component.form.controls.meetingUrl.valid).toBe(true);
  });

  it('allows flexible minute times and validates the complete interview window', () => {
    const component = fixture.componentInstance;
    setValidSlot('09:15', 30);
    expect(component.form.valid).toBe(true);
    setValidSlot('10:37', 45);
    expect(component.form.valid).toBe(true);
    setValidSlot('17:15', 45);
    expect(component.form.valid).toBe(true);
    setValidSlot('17:30', 45);
    expect(component.form.hasError('endsAfterHours')).toBe(true);
    setValidSlot('08:59', 30);
    expect(component.form.hasError('outsideHours')).toBe(true);
    setValidSlot('18:00', 30);
    expect(component.form.hasError('outsideHours')).toBe(true);
    expect(fixture.nativeElement.querySelector('#interview-time').getAttribute('step')).toBe('60');
  });

  it('validates long durations against the 18:00 end time', () => {
    const component = fixture.componentInstance;
    setValidSlot('16:00', 120);
    expect(component.form.valid).toBe(true);
    setValidSlot('16:15', 120);
    expect(component.form.hasError('endsAfterHours')).toBe(true);
    setValidSlot('15:00', 180);
    expect(component.form.valid).toBe(true);
    setValidSlot('15:30', 180);
    expect(component.form.hasError('endsAfterHours')).toBe(true);
    setValidSlot('17:30', 30);
    expect(component.form.valid).toBe(true);
    setValidSlot('17:31', 30);
    expect(component.form.hasError('endsAfterHours')).toBe(true);
  });

  it('shows only the active mode field as required', () => {
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('#interview-meeting-url')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#interview-address')).toBeNull();

    component.form.controls.mode.setValue('onsite');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#interview-meeting-url')).toBeNull();
    expect(fixture.nativeElement.querySelector('#interview-address')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#optional-meeting-url')).not.toBeNull();
  });

  it('rejects a past time today on a weekday', () => {
    const now = new Date();
    if (now.getDay() === 0 || now.getDay() === 6 || now.getHours() < 10 || now.getHours() >= 18) return;
    const past = new Date(now.getTime() - 60_000);
    const time = `${String(past.getHours()).padStart(2, '0')}:${String(past.getMinutes()).padStart(2, '0')}`;
    const component = fixture.componentInstance;
    component.form.controls.date.setValue(localDateValue(now));
    component.form.controls.time.setValue(time);
    expect(component.form.hasError('pastTime')).toBe(true);
  });

  it('schedules a valid slot using an ISO instant and the backend request fields', () => {
    setValidSlot('10:15', 45);
    fixture.componentInstance.submit();

    expect(scheduleRequests).toHaveLength(1);
    expect(scheduleRequests[0].applicationId).toBe('application-7');
    expect(scheduleRequests[0].request).toEqual({
      startAt: new Date(`${localDateValue(nextWeekday(2))}T10:15:00`).toISOString(),
      durationMinutes: 45,
      mode: 'online',
      location: 'https://meet.example.com/room',
    });
    expect(successMessages).toContain('The interview was scheduled.');
  });

  it('sends an extended duration as durationMinutes', () => {
    setValidSlot('15:00', 180);
    fixture.componentInstance.submit();

    expect(scheduleRequests[0].request.durationMinutes).toBe(180);
  });

  it('sends the physical address in location for on-site interviews', () => {
    const component = fixture.componentInstance;
    component.form.setValue({
      date: localDateValue(nextWeekday(2)), time: '10:17', durationMinutes: 30,
      mode: 'onsite', meetingUrl: '', address: '123 Sample Street, Pune',
    });
    component.submit();
    expect(scheduleRequests[0].request.mode).toBe('onsite');
    expect(scheduleRequests[0].request.location).toBe('123 Sample Street, Pune');
  });

  it('blocks a known overlap and allows an adjacent interview', () => {
    const date = nextWeekday(2);
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 10, 0).toISOString();
    knownInterviews = [createInterview(start, 30)];
    setValidSlot('10:15');
    fixture.componentInstance.submit();
    expect(scheduleRequests).toHaveLength(0);
    expect(fixture.componentInstance.conflicts()).toHaveLength(1);
    expect(fixture.componentInstance.errorMessage()).toContain('overlaps an interview');

    setValidSlot('10:30');
    fixture.componentInstance.submit();
    expect(scheduleRequests).toHaveLength(1);
  });

  it('keeps values and shows the conflict returned by HTTP 409', () => {
    apiFailure = new HttpErrorResponse({
      status: 409,
      error: {
        status: 409,
        code: 'INTERVIEW_CLASH',
        message: 'This time clashes with your interview.',
        details: {
          clashes: [
            {
              interviewId: 'interview-4',
              startAt: '2027-01-05T04:30:00.000Z',
              endAt: '2027-01-05T05:00:00.000Z',
              conflictFor: 'recruiter',
              summary: 'your interview with Sam for QA Engineer',
            },
          ],
        },
      },
    });
    setValidSlot('10:00');
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.conflicts()[0].conflictFor).toBe('recruiter');
    expect(fixture.componentInstance.errorMessage()).toContain('Scheduling conflict');
    expect(fixture.componentInstance.form.controls.time.value).toBe('10:00');
    expect(fixture.componentInstance.isSubmitting()).toBe(false);
    expect(errorMessages).toHaveLength(0);
  });

  it('patches a rescheduled slot without changing the application stage', () => {
    const existing = createInterview('2027-01-05T04:30:00.000Z', 30);
    fixture.componentRef.setInput('existingInterview', existing);
    fixture.detectChanges();
    setValidSlot('11:00', 60);
    fixture.componentInstance.submit();

    expect(rescheduleRequests).toHaveLength(1);
    expect(rescheduleRequests[0].interviewId).toBe('interview-9');
    expect(scheduleRequests).toHaveLength(0);
  });
});
