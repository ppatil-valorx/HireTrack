import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import {
  CandidateProfile as CandidateProfileData,
  CandidateResume,
} from '../../models/candidate-profile.models';
import { CandidateProfileService } from '../../services/candidate-profile.service';
import { CandidateProfile } from './candidate-profile';

function createProfile(): CandidateProfileData {
  return {
    userId: 21,
    name: 'Aarav Sharma',
    email: 'aarav@example.test',
    phone: '9876543210',
    location: 'Pune',
    headline: 'Frontend engineer',
    skills: ['Angular'],
    experience: [
      {
        id: 'experience-1',
        company: 'Northstar',
        title: 'Engineer',
        startDate: '2023-01-01',
        endDate: null,
        current: true,
        description: 'Builds web applications.',
      },
    ],
    education: [
      {
        id: 'education-1',
        institute: 'Pune University',
        degree: 'Bachelor degree',
        fieldOfStudy: 'Computer Science',
        startYear: 2018,
        endYear: 2022,
        grade: 'A',
      },
    ],
    resumes: [
      {
        id: 'resume-1',
        fileName: 'resume.pdf',
        size: 2048,
        uploadedAt: '2026-01-01T00:00:00.000Z',
        url: '/files/resume.pdf',
      },
    ],
    totalExperienceYears: 3,
    completeness: { percent: 100, sections: [], missing: [] },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('CandidateProfile', () => {
  async function configureCandidateProfile(
    authenticated = true,
    returnUrl: string | null = null,
  ): Promise<{
    fixture: ComponentFixture<CandidateProfile>;
    profileState: ReturnType<typeof signal<CandidateProfileData | null>>;
    failSave: (shouldFail: boolean) => void;
    successMessages: string[];
  }> {
    const profileState = signal<CandidateProfileData | null>(createProfile());
    let shouldFailSave = false;
    const successMessages: string[] = [];
    const uploadedResume: CandidateResume = {
      id: 'resume-2',
      fileName: 'new-resume.pdf',
      size: 4096,
      uploadedAt: '2026-12-22T00:00:00.000Z',
      url: '/files/new-resume.pdf',
    };

    await TestBed.configureTestingModule({
      imports: [CandidateProfile],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}),
            },
          },
        },
        { provide: AuthService, useValue: { isAuthenticated: () => authenticated } },
        {
          provide: CandidateProfileService,
          useValue: {
            profile: profileState.asReadonly(),
            loadProfile: () => of(profileState()!),
            updateProfile: (changes: Partial<CandidateProfileData>) => {
              if (shouldFailSave) {
                return throwError(
                  () => new HttpErrorResponse({ status: 500, error: { message: 'Save failed.' } }),
                );
              }
              const updated = {
                ...profileState()!,
                ...changes,
                updatedAt: '2026-12-22T01:00:00.000Z',
              } as CandidateProfileData;
              profileState.set(updated);
              return of(updated);
            },
            uploadResume: () => {
              profileState.update((profile) =>
                profile ? { ...profile, resumes: [...profile.resumes, uploadedResume] } : profile,
              );
              return of(uploadedResume);
            },
            deleteResume: (resumeId: string) => {
              profileState.update((profile) =>
                profile
                  ? { ...profile, resumes: profile.resumes.filter((resume) => resume.id !== resumeId) }
                  : profile,
              );
              return of(undefined);
            },
          },
        },
        {
          provide: ToastService,
          useValue: {
            toasts: signal([]).asReadonly(),
            success: (message: string) => successMessages.push(message),
            info: () => undefined,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CandidateProfile);
    fixture.detectChanges();
    return {
      fixture,
      profileState,
      failSave: (shouldFail: boolean) => (shouldFailSave = shouldFail),
      successMessages,
    };
  }

  function saveButton(fixture: ComponentFixture<CandidateProfile>): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;
  }

  it('keeps Save disabled after loading existing data', async () => {
    const { fixture } = await configureCandidateProfile();
    const component = fixture.componentInstance;

    expect(component.profileStatus()).toBe('loaded');
    expect(component.profileForm.pristine).toBe(true);
    expect(saveButton(fixture).disabled).toBe(true);
    fixture.destroy();
  });

  it('enables for a personal detail edit and disables again when its value is restored', async () => {
    const { fixture } = await configureCandidateProfile();
    const name = fixture.componentInstance.personalForm.controls.name;

    name.setValue('Aarav Singh');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);

    name.setValue('Aarav Sharma');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);
    fixture.destroy();
  });

  it('tracks edits, additions, and removals in experience and education arrays', async () => {
    const { fixture } = await configureCandidateProfile();
    const component = fixture.componentInstance;

    component.experienceEntries.at(0).controls.company.setValue('Changed company');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    component.experienceEntries.at(0).controls.company.setValue('Northstar');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);

    component.addExperience();
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    component.removeExperience(1);
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);
    component.removeExperience(0);
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    fixture.destroy();
  });

  it('tracks skill additions and removals against the saved skills', async () => {
    const { fixture } = await configureCandidateProfile();
    const component = fixture.componentInstance;

    component.skillDraft.setValue('TypeScript');
    component.addSkill();
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    component.removeSkill('TypeScript');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);
    fixture.destroy();
  });

  it('tracks education additions and removals against the saved array', async () => {
    const { fixture } = await configureCandidateProfile();
    const component = fixture.componentInstance;

    component.addEducation();
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    component.removeEducation(1);
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);
    component.removeEducation(0);
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);
    fixture.destroy();
  });

  it('enables after a resume upload', async () => {
    const { fixture } = await configureCandidateProfile();
    const file = new File(['%PDF-test'], 'new-resume.pdf', { type: 'application/pdf' });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file] });

    fixture.componentInstance.onResumeFileSelected({ currentTarget: input } as unknown as Event);
    expect(saveButton(fixture).disabled).toBe(true);
    fixture.componentInstance.uploadResume();
    fixture.detectChanges();

    expect(saveButton(fixture).disabled).toBe(false);
    fixture.componentInstance.saveProfile();
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(true);
    fixture.destroy();
  });

  it('enables after a resume deletion', async () => {
    const { fixture } = await configureCandidateProfile();
    fixture.componentInstance.deleteResume('resume-1');
    fixture.detectChanges();

    expect(saveButton(fixture).disabled).toBe(false);
    fixture.destroy();
  });

  it('updates the saved snapshot and disables Save after a successful profile save', async () => {
    const { fixture, successMessages } = await configureCandidateProfile();
    const component = fixture.componentInstance;
    component.personalForm.controls.name.setValue('Aarav Singh');
    fixture.detectChanges();
    expect(saveButton(fixture).disabled).toBe(false);

    component.saveProfile();
    fixture.detectChanges();

    expect(component.personalForm.controls.name.value).toBe('Aarav Singh');
    expect(component.profileForm.pristine).toBe(true);
    expect(saveButton(fixture).disabled).toBe(true);
    expect(successMessages).toContain('Your profile has been updated.');
    fixture.destroy();
  });

  it('keeps Save enabled and preserves edits when the profile save fails', async () => {
    const { fixture, failSave } = await configureCandidateProfile();
    const component = fixture.componentInstance;
    failSave(true);
    component.personalForm.controls.name.setValue('Aarav Singh');
    fixture.detectChanges();

    component.saveProfile();
    fixture.detectChanges();

    expect(component.personalForm.controls.name.value).toBe('Aarav Singh');
    expect(component.saveError()).toBe('Save failed.');
    expect(saveButton(fixture).disabled).toBe(false);
    fixture.destroy();
  });

  it('allows logout navigation without prompting when authentication is already gone', async () => {
    const { fixture } = await configureCandidateProfile(false);
    fixture.componentInstance.personalForm.controls.name.setValue('Aarav Singh');

    expect(fixture.componentInstance.canDeactivate()).toBe(true);
    expect(fixture.componentInstance.showUnsavedChangesDialog()).toBe(false);
    fixture.destroy();
  });

  it('keeps a safe internal application return link on the profile', async () => {
    const { fixture } = await configureCandidateProfile(
      true,
      '/candidate/apply/7?returnUrl=%2Fjobs',
    );

    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLAnchorElement>('.secondary-button')
        ?.getAttribute('href'),
    ).toBe('/candidate/apply/7?returnUrl=%2Fjobs');
    fixture.destroy();
  });

  it('does not render a continuation link for an external return URL', async () => {
    const { fixture } = await configureCandidateProfile(true, '//example.com');

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('a.secondary-button'),
    ).toBeNull();
    fixture.destroy();
  });
});
