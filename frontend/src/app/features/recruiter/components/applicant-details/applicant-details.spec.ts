import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { CandidateProfileService } from '../../../candidate/profile/services/candidate-profile.service';
import { CandidateProfile } from '../../../candidate/profile/models/candidate-profile.models';
import { CandidateInterview } from '../../../candidate/applications/models/application.models';
import { RecruiterApplicationDetails } from '../../models/recruiter-applicant.models';
import { RecruiterApplicantsService } from '../../services/recruiter-applicants.service';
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

  beforeEach(async () => {
    routeParameters = new BehaviorSubject(
      convertToParamMap({ jobId: '46', applicationId: 'application-7' }),
    );
    application = createApplication();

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
          useValue: { getApplicationDetails: () => of(application) },
        },
        {
          provide: CandidateProfileService,
          useValue: { getResumeUrl: (resume: { url: string }) => resume.url },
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
});
