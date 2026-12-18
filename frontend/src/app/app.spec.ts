import { Component, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { AuthUser } from './core/auth/models/auth.models';
import { ToastService } from './core/notifications/toast.service';
import { App } from './app';

@Component({
  standalone: true,
  template: '',
})
class LoginPage {}

describe('App', () => {
  let currentUser: WritableSignal<AuthUser | null>;
  let isAuthenticated: WritableSignal<boolean>;
  let logoutCalls: number;

  beforeEach(async () => {
    currentUser = signal<AuthUser | null>({
      id: 1,
      name: 'Aarav Patel',
      email: 'aarav@hiretrack.test',
      role: 'candidate',
      company: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    isAuthenticated = signal(true);
    logoutCalls = 0;

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: 'login', component: LoginPage }]),
        {
          provide: AuthService,
          useValue: {
            currentUser,
            isAuthenticated,
            logout: async () => {
              logoutCalls += 1;
              currentUser.set(null);
              isAuthenticated.set(false);
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('should render application navigation', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.app-name')?.textContent).toContain('HireTrack');
  });

  it('logs out, shows a success toast, and navigates to Login', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const logoutButton = compiled.querySelector<HTMLButtonElement>(
      '[aria-label="Log out of HireTrack"]',
    );

    expect(logoutButton).not.toBeNull();
    logoutButton?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(logoutCalls).toBe(1);
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some((toast) => toast.message === 'You have been signed out.'),
    ).toBe(true);
    expect(compiled.querySelector('[aria-label="Log out of HireTrack"]')).toBeNull();
    fixture.destroy();
  });

  it('shows Login and Register instead of Logout when signed out', () => {
    currentUser.set(null);
    isAuthenticated.set(false);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('[aria-label="Log out of HireTrack"]')).toBeNull();
    expect(compiled.textContent).toContain('Login');
    expect(compiled.textContent).toContain('Register');
    fixture.destroy();
  });
});
