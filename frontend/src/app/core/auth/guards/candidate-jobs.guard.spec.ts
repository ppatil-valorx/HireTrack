import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { AuthService } from '../auth.service';
import { AuthUser } from '../models/auth.models';
import { candidateJobsGuard } from './candidate-jobs.guard';

describe('candidateJobsGuard', () => {
  const currentUser = signal<AuthUser | null>(null);
  const isAuthenticated = signal(false);

  beforeEach(() => {
    currentUser.set(null);
    isAuthenticated.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser,
            isAuthenticated,
            initialize: async () => undefined,
          },
        },
      ],
    });
  });

  async function check(url: string): Promise<GuardResult> {
    return (await TestBed.runInInjectionContext(() =>
      candidateJobsGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    )) as GuardResult;
  }

  it('redirects recruiters from both the listing and job detail routes to recruiter home', async () => {
    currentUser.set({
      id: 2,
      name: 'Riya Patel',
      email: 'riya@hiretrack.test',
      role: 'recruiter',
      company: 'HireTrack',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    isAuthenticated.set(true);
    const router = TestBed.inject(Router);

    for (const url of ['/jobs', '/jobs/62']) {
      const result = await check(url);
      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe('/recruiter');
    }
  });

  it('allows candidates and guests to use job routes', async () => {
    currentUser.set({
      id: 1,
      name: 'Aarav Patel',
      email: 'aarav@hiretrack.test',
      role: 'candidate',
      company: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    isAuthenticated.set(true);
    expect(await check('/jobs')).toBe(true);
    expect(await check('/jobs/62')).toBe(true);

    currentUser.set(null);
    isAuthenticated.set(false);
    expect(await check('/jobs')).toBe(true);
    expect(await check('/jobs/62')).toBe(true);
  });
});
