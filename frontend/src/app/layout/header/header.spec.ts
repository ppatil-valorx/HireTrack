import { Component, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AuthUser } from '../../core/auth/models/auth.models';
import { ToastService } from '../../core/notifications/toast.service';
import { Header } from './header';

@Component({
  template: '',
})
class TestPage {}

describe('Header', () => {
  let currentUser: WritableSignal<AuthUser | null>;
  let isAuthenticated: WritableSignal<boolean>;
  let logoutCalls: number;

  beforeEach(async () => {
    localStorage.removeItem('hiretrack.theme');
    document.documentElement.setAttribute('data-theme', 'light');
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
      imports: [Header],
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: 'jobs' },
          { path: 'jobs', component: TestPage },
          { path: 'jobs/:id', component: TestPage },
          { path: 'candidate/profile', component: TestPage },
          { path: 'candidate/applications', component: TestPage },
          { path: 'candidate/applications/:id', component: TestPage },
          { path: 'login', component: TestPage },
          { path: 'register', component: TestPage },
        ]),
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

  it('renders the brand, Jobs navigation, and authenticated account trigger', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.app-name')?.textContent).toContain('HireTrack');
    expect(compiled.querySelector('.main-navigation')?.textContent).toContain('Jobs');
    expect(compiled.querySelector('.theme-toggle')?.textContent).toContain('Light Mode');
    expect(compiled.querySelector('.account-toggle')?.getAttribute('aria-label')).toBe(
      'Open user menu',
    );
    fixture.destroy();
  });

  it('switches themes from the header for signed-in and guest users', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const toggle = compiled.querySelector<HTMLButtonElement>('.theme-toggle');

    expect(toggle?.getAttribute('aria-label')).toBe('Switch to Dark Mode');
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.textContent).toContain('Dark Mode');
    expect(toggle?.getAttribute('aria-label')).toBe('Switch to Light Mode');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    currentUser.set(null);
    isAuthenticated.set(false);
    fixture.detectChanges();
    expect(compiled.querySelector('.theme-toggle')).not.toBeNull();
    fixture.destroy();
  });

  it('hides Jobs for recruiters while keeping candidate and guest navigation unchanged', () => {
    const fixture = TestBed.createComponent(Header);
    const compiled = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    expect(compiled.querySelector('.main-navigation')?.textContent).toContain('Jobs');

    currentUser.set({
      id: 2,
      name: 'Riya Patel',
      email: 'riya@hiretrack.test',
      role: 'recruiter',
      company: 'HireTrack',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    fixture.detectChanges();
    expect(compiled.querySelector('.main-navigation')?.textContent).not.toContain('Jobs');
    expect(compiled.querySelector('.account-toggle')).not.toBeNull();
    compiled.querySelector<HTMLButtonElement>('.account-toggle')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.account-dropdown')?.textContent).toContain('Recruiter dashboard');
    expect(compiled.querySelector('.logout-menu-item')).not.toBeNull();

    currentUser.set(null);
    isAuthenticated.set(false);
    fixture.detectChanges();
    expect(compiled.querySelector('.main-navigation')?.textContent).toContain('Jobs');
    expect(compiled.querySelector('a[href="/login"]')?.textContent).toContain('Login');
    expect(compiled.querySelector('a[href="/register"]')?.textContent).toContain('Register');
    fixture.destroy();
  });

  it('highlights Jobs on job detail routes and account items on their routes', async () => {
    const fixture = TestBed.createComponent(Header);
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    await router.navigateByUrl('/jobs/42');
    fixture.detectChanges();
    expect(
      compiled.querySelector('.main-navigation .nav-link.is-active')?.textContent?.trim(),
    ).toBe('Jobs');

    await router.navigateByUrl('/candidate/profile');
    fixture.detectChanges();
    expect(compiled.querySelector('.account-menu-item.is-active')?.textContent?.trim()).toBe(
      'Profile',
    );

    await router.navigateByUrl('/candidate/applications/7');
    fixture.detectChanges();
    expect(compiled.querySelector('.account-menu-item.is-active')?.textContent?.trim()).toBe(
      'My Applications',
    );
    fixture.destroy();
  });

  it('shows menu items in order and closes the menu on Escape and outside click', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const trigger = compiled.querySelector<HTMLButtonElement>('.account-toggle');
    const dropdown = compiled.querySelector<HTMLElement>('.account-dropdown');

    trigger?.click();
    fixture.detectChanges();
    expect(
      Array.from(compiled.querySelectorAll('.account-dropdown .account-menu-item')).map((item) =>
        item.textContent?.trim(),
      ),
    ).toEqual(['Profile', 'My Applications', 'Upcoming Interviews', 'Logout']);
    expect(dropdown?.hidden).toBe(false);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(dropdown?.hidden).toBe(true);

    trigger?.click();
    fixture.detectChanges();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(dropdown?.hidden).toBe(true);
    fixture.destroy();
  });

  it('opens the menu from the keyboard and restores focus after Escape', async () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const trigger = compiled.querySelector<HTMLButtonElement>('.account-toggle');

    trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(document.activeElement).toBe(
      compiled.querySelector('.account-menu-item[href="/candidate/profile"]'),
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger);
    fixture.destroy();
  });

  it('navigates to Profile and My Applications and closes the menu after selection', async () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.account-toggle')?.click();
    fixture.detectChanges();
    compiled
      .querySelector<HTMLAnchorElement>('.account-menu-item[href="/candidate/profile"]')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/candidate/profile');
    expect(compiled.querySelector<HTMLElement>('.account-dropdown')?.hidden).toBe(true);

    compiled.querySelector<HTMLButtonElement>('.account-toggle')?.click();
    fixture.detectChanges();
    compiled
      .querySelector<HTMLAnchorElement>('.account-menu-item[href="/candidate/applications"]')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/candidate/applications');
    expect(compiled.querySelector<HTMLElement>('.account-dropdown')?.hidden).toBe(true);
    fixture.destroy();
  });

  it('keeps the session when logout is cancelled', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    compiled.querySelector<HTMLButtonElement>('.account-toggle')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.logout-menu-item')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.logout-confirmation h2')?.textContent?.trim()).toBe(
      'Are you sure you want to log out?',
    );

    compiled.querySelector<HTMLButtonElement>('.dialog-cancel-button')?.click();
    fixture.detectChanges();

    expect(logoutCalls).toBe(0);
    expect(isAuthenticated()).toBe(true);
    expect(compiled.querySelector('.logout-confirmation')).toBeNull();
    fixture.destroy();
  });

  it('logs out after confirmation, shows a success toast, and navigates to Login', async () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    compiled.querySelector<HTMLButtonElement>('.theme-toggle')?.click();
    fixture.detectChanges();

    compiled.querySelector<HTMLButtonElement>('.account-toggle')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.logout-menu-item')?.click();
    fixture.detectChanges();
    compiled.querySelector<HTMLButtonElement>('.dialog-confirm-button')?.click();
    fixture.detectChanges();

    expect(currentUser()).toBeNull();
    expect(compiled.querySelector('.account-toggle')).toBeNull();
    expect(compiled.querySelector('a[href="/login"]')?.textContent).toContain('Login');

    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(logoutCalls).toBe(1);
    expect(currentUser()).toBeNull();
    expect(isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some((toast) => toast.message === 'You have been signed out.'),
    ).toBe(true);
    expect(compiled.querySelector('.account-toggle')).toBeNull();
    expect(localStorage.getItem('hiretrack.theme')).toBe('dark');
    fixture.destroy();
  });

  it('shows Login and Register instead of the account menu when signed out', () => {
    currentUser.set(null);
    isAuthenticated.set(false);

    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.account-toggle')).toBeNull();
    expect(compiled.querySelector('a[href="/login"]')?.textContent).toContain('Login');
    expect(compiled.querySelector('a[href="/register"]')?.textContent).toContain('Register');
    fixture.destroy();
  });
});
