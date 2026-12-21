import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { CandidateProfileService } from '../../services/candidate-profile.service';
import { CandidateProfile } from './candidate-profile';

describe('CandidateProfile', () => {
  async function configureCandidateProfile(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CandidateProfile],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        { provide: CandidateProfileService, useValue: {} },
        { provide: ToastService, useValue: {} },
      ],
    }).compileComponents();
  }

  it('allows logout navigation without prompting to keep unsaved profile changes', async () => {
    await configureCandidateProfile();

    const fixture = TestBed.createComponent(CandidateProfile);
    const component = fixture.componentInstance;
    component.hasUnsavedChanges.set(true);

    expect(component.canDeactivate()).toBe(true);
    expect(component.showUnsavedChangesDialog()).toBe(false);
    fixture.destroy();
  });

  it('uses one root form for profile groups and touches invalid controls on save', async () => {
    await configureCandidateProfile();

    const fixture = TestBed.createComponent(CandidateProfile);
    const component = fixture.componentInstance;

    expect(component.profileForm.controls.personalDetails).toBe(component.personalForm);
    expect(component.profileForm.controls.experienceEntries).toBe(component.experienceEntries);
    expect(component.profileForm.controls.educationEntries).toBe(component.educationEntries);
    expect(component.personalForm.controls.email.disabled).toBe(true);

    component.addExperience();
    component.addEducation();
    component.saveProfile();

    expect(component.profileForm.invalid).toBe(true);
    expect(component.personalForm.controls.name.touched).toBe(true);
    expect(component.experienceEntries.at(0).controls.company.touched).toBe(true);
    expect(component.educationEntries.at(0).controls.institute.touched).toBe(true);

    component.saveAttempted.set(false);
    component.isSaving.set(true);
    component.saveProfile();
    expect(component.saveAttempted()).toBe(false);
    fixture.destroy();
  });
});
