import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/notifications/toast.service';
import { Login } from './login';

@Component({ template: '' })
class TestPage {}

describe('Login', () => {
  async function createLogin(returnUrl: string | null): Promise<{
    fixture: ComponentFixture<Login>;
    router: Router;
  }> {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([
          { path: 'jobs', component: TestPage },
          { path: 'candidate/apply/:jobId', component: TestPage },
          { path: 'candidate/profile', component: TestPage },
          { path: 'candidate/applications', component: TestPage },
        ]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}),
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            login: () => of({}),
            getStoredApiError: () => null,
          },
        },
        {
          provide: ToastService,
          useValue: { success: () => undefined },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    return { fixture, router: TestBed.inject(Router) };
  }

  async function submitLogin(fixture: ComponentFixture<Login>): Promise<void> {
    const root = fixture.nativeElement as HTMLElement;
    const email = root.querySelector<HTMLInputElement>('#login-email')!;
    const password = root.querySelector<HTMLInputElement>('#login-password')!;
    email.value = 'candidate@example.test';
    email.dispatchEvent(new Event('input'));
    password.value = 'password';
    password.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLFormElement>('form')?.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  }

  it('returns to an intended internal application route after login', async () => {
    const { fixture, router } = await createLogin(
      '/candidate/apply/46?returnUrl=%2Fjobs%3Fq%3Dangular',
    );

    await submitLogin(fixture);

    expect(router.url).toBe('/candidate/apply/46?returnUrl=%2Fjobs%3Fq%3Dangular');
    fixture.destroy();
  });

  it('falls back to jobs instead of navigating to a protocol-relative URL', async () => {
    const { fixture, router } = await createLogin('//example.com');

    await submitLogin(fixture);

    expect(router.url).toBe('/jobs');
    fixture.destroy();
  });

  it('falls back to jobs instead of navigating to an external URL', async () => {
    const { fixture, router } = await createLogin('https://example.com');

    await submitLogin(fixture);

    expect(router.url).toBe('/jobs');
    fixture.destroy();
  });
});
