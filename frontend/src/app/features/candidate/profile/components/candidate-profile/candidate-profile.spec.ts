import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { CandidateProfileService } from '../../services/candidate-profile.service';
import { CandidateProfile } from './candidate-profile';

describe('CandidateProfile', () => {
  it('allows logout navigation without prompting to keep unsaved profile changes', async () => {
    await TestBed.configureTestingModule({
      imports: [CandidateProfile],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        { provide: CandidateProfileService, useValue: {} },
        { provide: ToastService, useValue: {} },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CandidateProfile);
    const component = fixture.componentInstance;
    component.hasUnsavedChanges.set(true);

    expect(component.canDeactivate()).toBe(true);
    expect(component.showUnsavedChangesDialog()).toBe(false);
    fixture.destroy();
  });
});
