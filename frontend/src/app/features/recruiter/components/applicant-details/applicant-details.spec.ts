import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { CandidateProfileService } from '../../../candidate/profile/services/candidate-profile.service';
import { CandidateProfile } from '../../../candidate/profile/models/candidate-profile.models';
import { CandidateInterview } from '../../../candidate/applications/models/application.models';
import { InterviewsService } from '../../../interviews/services/interviews.service';
import { RecruiterApplicationDetails } from '../../models/recruiter-applicant.models';
import { RecruiterApplicantsService } from '../../services/recruiter-applicants.service';
import { ToastService } from '../../../../core/notifications/toast.service';
import { InterviewScheduler } from '../applicant-board/interview-scheduler/interview-scheduler';
import { ApplicantDetails } from './applicant-details';

function createApplication(jobId = 46): RecruiterApplicationDetails {
  const candidate: CandidateProfile = {
    userId: 21,
    name: 'Aarav Sharma',
    email: 'aarav@example.test',
    phone: '5550100',
    location: 'Pune',
    headline: 'Frontend Engineer',
    skills: ['Angular', 'TypeScript'],
    experience: [
      {
        id: 'experience-1',
        company: 'Northstar',
        title: 'Frontend Engineer',
        startDate: '2023-01-01',
        endDate: null,
        current: true,
        description: 'Built accessible Angular applications.',
      },
    ],
    education: [
      {
        id: 'education-1',
        institute: 'Pune University',
        degree: 'Bachelor of Engineering',
        fieldOfStudy: 'Computer Science',
        startYear: 2018,
        endYear: 2022,
        grade: 'First class',
      },
    ],
    resumes: [
      {
        id: 'resume-1',
        fileName: 'aarav-resume.pdf',
        size: 2048,
        uploadedAt: '2026-11-20T00:00:00.000Z',
        url: '/api/files/resumes/aarav.pdf',
      },
    ],
    totalExperienceYears: 3,
    completeness: { percent: 100, sections: [], missing: [] },
    updatedAt: '2026-11-20T00:00:00.000Z',
  };

  return {
    id: 'application-7',
    stage: 'interview',
    appliedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    coverNote: 'I am interested in the position.',
    resume: candidate.resumes[0],
    offerSalary: null,
    rejectionReason: null,
    job: {
      id: jobId,
      title: 'Angular Engineer',
      company: 'HireTrack Labs',
      location: 'Pune',
      type: 'full-time',
      experienceLevel: 'mid',
      salaryMin: 700000,
      salaryMax: 900000,
      skills: ['Angular'],
      shortDescription: 'Build accessible hiring experiences.',
      postedAt: '2026-11-01T00:00:00.000Z',
      lastDateToApply: '2027-01-31',
      status: 'open',
      closedReason: null,
    },
    candidate,
    stageHistory: [
      { stage: 'applied', at: '2026-12-01T00:00:00.000Z', by: 'candidate', note: null },
    ],
    interviews: [],
    noteCount: 0,
  };
}

function createInterview(
  id: string,
  status: CandidateInterview['status'],
  note: string | null,
): CandidateInterview {
  return {
    id,
    applicationId: 'application-7',
    startAt: '2027-01-05T10:00:00.000Z',
    endAt: '2027-01-05T10:30:00.000Z',
    durationMinutes: 30,
    mode: 'online',
    location: 'https://meet.example.com/room',
    status,
    candidateResponse: note
      ? { response: 'reschedule', note, at: '2027-01-01T12:00:00.000Z' }
      : status === 'confirmed'
        ? { response: 'confirm', note: null, at: '2027-01-01T12:00:00.000Z' }
        : null,
    cancelReason: null,
    job: { id: 46, title: 'Angular Engineer', company: 'HireTrack Labs' },
    candidate: { id: 21, name: 'Aarav Sharma' },
    recruiter: { id: 2, name: 'Recruiter' },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2027-01-01T12:00:00.000Z',
  };
}

describe('ApplicantDetails', () => {
  let fixture: ComponentFixture<ApplicantDetails>;
  let routeParameters: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let application: RecruiterApplicationDetails;
  let detailRequestCount: number;

  beforeEach(async () => {
    routeParameters = new BehaviorSubject(
      convertToParamMap({ jobId: '46', applicationId: 'application-7' }),
    );
    application = createApplication();
    detailRequestCount = 0;

    await TestBed.configureTestingModule({
      imports: [ApplicantDetails],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: routeParameters.asObservable() },
        },
        {
          provide: RecruiterApplicantsService,
          useValue: {
            getApplicationDetails: () => {
              detailRequestCount += 1;
              return of(application);
            },
          },
        },
        {
          provide: CandidateProfileService,
          useValue: { getResumeUrl: (resume: { url: string }) => resume.url },
        },
        { provide: InterviewsService, useValue: {} },
        {
          provide: ToastService,
          useValue: { success: () => undefined, error: () => undefined },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ApplicantDetails);
    fixture.detectChanges();
  });

  it('renders the recruiter-visible candidate profile and application details', () => {
    const rootElement = fixture.nativeElement as HTMLElement;

    expect(rootElement.textContent).toContain('Aarav Sharma');
    expect(rootElement.textContent).toContain('aarav@example.test');
    expect(rootElement.textContent).toContain('Frontend Engineer');
    expect(rootElement.textContent).toContain('Pune University');
    expect(rootElement.textContent).toContain('aarav-resume.pdf');
    expect(rootElement.textContent).toContain('I am interested in the position.');
    expect(rootElement.textContent).toContain('Interview');
  });

  it('does not show an application under a different job route', () => {
    routeParameters.next(convertToParamMap({ jobId: '99', applicationId: 'application-7' }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Applicant not found');
  });

  it('shows the pending reschedule badge and exact note on its interview only', () => {
    const note = 'Could we move this to the afternoon? I have a medical appointment.';
    application.interviews = [
      createInterview('interview-pending', 'reschedule-requested', note),
      createInterview('interview-scheduled', 'scheduled', null),
    ];
    fixture.componentInstance.retry();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Reschedule requested');
    expect(root.textContent).toContain("Candidate's reschedule note");
    expect(root.textContent).toContain(note);
    expect(root.querySelectorAll('.candidate-reschedule-note')).toHaveLength(1);
    expect(root.querySelector('.interviews-heading .primary-button')).toBeNull();
  });

  it('does not show a pending warning after the request is resolved', () => {
    application.interviews = [createInterview('interview-confirmed', 'confirmed', null)];
    fixture.componentInstance.retry();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('confirmed');
    expect(root.textContent).not.toContain('Reschedule requested');
    expect(root.querySelector('.candidate-reschedule-note')).toBeNull();
  });

  it('shows only Schedule interview when there are no interviews', () => {
    const root = fixture.nativeElement as HTMLElement;
    const scheduleButton = root.querySelector<HTMLButtonElement>(
      '.interviews-heading .primary-button',
    );
    expect(scheduleButton?.textContent).toContain('Schedule interview');
    expect(root.querySelectorAll('.interview-card .secondary-button')).toHaveLength(0);

    scheduleButton?.click();
    fixture.detectChanges();
    const scheduler = fixture.debugElement.query(By.directive(InterviewScheduler))
      .componentInstance as InterviewScheduler;
    expect(scheduler.existingInterview()).toBeNull();
    expect(scheduler.isRescheduling()).toBe(false);
  });

  it('shows only Reschedule for an active interview and populates the existing slot', () => {
    const interview = createInterview('interview-scheduled', 'scheduled', null);
    application.interviews = [interview];
    fixture.componentInstance.retry();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.interviews-heading .primary-button')).toBeNull();
    fixture.componentInstance.openInterviewScheduler();
    expect(fixture.componentInstance.isInterviewSchedulerOpen()).toBe(false);
    const rescheduleButton = root.querySelector<HTMLButtonElement>(
      '.interview-card .secondary-button',
    );
    expect(rescheduleButton?.textContent).toContain('Reschedule');
    rescheduleButton?.click();
    fixture.detectChanges();

    const scheduler = fixture.debugElement.query(By.directive(InterviewScheduler))
      .componentInstance as InterviewScheduler;
    const localStart = new Date(interview.startAt);
    expect(scheduler.existingInterview()).toEqual(interview);
    expect(scheduler.isRescheduling()).toBe(true);
    expect(scheduler.form.controls.date.value).toBe(
      `${localStart.getFullYear()}-${String(localStart.getMonth() + 1).padStart(2, '0')}-${String(localStart.getDate()).padStart(2, '0')}`,
    );
    expect(scheduler.form.controls.time.value).toBe(
      `${String(localStart.getHours()).padStart(2, '0')}:${String(localStart.getMinutes()).padStart(2, '0')}`,
    );
    expect(scheduler.form.controls.durationMinutes.value).toBe(interview.durationMinutes);
    expect(scheduler.form.controls.mode.value).toBe(interview.mode);
    expect(scheduler.form.controls.meetingUrl.value).toBe(interview.location);
  });

  it('ignores cancelled interviews when deciding whether a replacement can be scheduled', () => {
    const cancelled = createInterview('interview-cancelled', 'cancelled', null);
    const active = createInterview('interview-active', 'reschedule-requested', 'Please reschedule.');
    application.interviews = [cancelled, active];
    fixture.componentInstance.retry();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.interviews-heading .primary-button')).toBeNull();
    expect(root.querySelectorAll('.interview-card .secondary-button')).toHaveLength(1);

    application.interviews = [cancelled];
    fixture.componentInstance.retry();
    fixture.detectChanges();

    expect(
      root.querySelector('.interviews-heading .primary-button')?.textContent,
    ).toContain('Schedule interview');
    expect(root.querySelectorAll('.interview-card .secondary-button')).toHaveLength(0);
  });

  it('refreshes interview details after the scheduler reports a successful save', () => {
    const existing = createInterview('interview-scheduled', 'scheduled', null);
    application.interviews = [existing];
    fixture.componentInstance.retry();
    fixture.detectChanges();
    const requestsBeforeSave = detailRequestCount;

    const updated = {
      ...existing,
      startAt: '2027-01-06T12:15:00.000Z',
      endAt: '2027-01-06T13:15:00.000Z',
      durationMinutes: 60,
      mode: 'onsite' as const,
      location: 'HireTrack Pune office',
    };
    application.interviews = [updated];
    fixture.componentInstance.onInterviewSaved();
    fixture.detectChanges();

    expect(detailRequestCount).toBe(requestsBeforeSave + 1);
    expect(rootText(fixture)).toContain('HireTrack Pune office');
    expect(rootText(fixture)).toContain('60 minutes');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '.interviews-heading .primary-button',
      ),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.interview-card .secondary-button',
      ),
    ).toHaveLength(1);
  });
});

function rootText(fixture: ComponentFixture<ApplicantDetails>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}
