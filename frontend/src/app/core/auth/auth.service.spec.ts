import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { AUTH_STORAGE_KEY } from './auth.constants';
import { AuthService } from './auth.service';
import { AuthSession } from './models/auth.models';
import { authInterceptor } from '../http/auth.interceptor';
import { provideRouter } from '@angular/router';

class TestStorageService {
  readonly removedKeys: string[] = [];
  beforeGet: () => Promise<void> = async () => undefined;
  beforeRemove: () => Promise<void> = async () => undefined;
  private storedSession: unknown = null;

  async getItem<T>(_key: string): Promise<T | null> {
    const storedSession = this.storedSession;
    await this.beforeGet();
    return storedSession as T | null;
  }

  seed(value: unknown): void {
    this.storedSession = value;
  }

  peek<T>(): T | null {
    return this.storedSession as T | null;
  }

  async setItem<T>(_key: string, value: T): Promise<T> {
    this.storedSession = value;
    return value;
  }

  async removeItem(key: string): Promise<void> {
    this.removedKeys.push(key);
    await this.beforeRemove();
    this.storedSession = null;
  }
}

describe('AuthService', () => {
  let authService: AuthService;
  let storageService: TestStorageService;
  let httpTestingController: HttpTestingController;

  beforeEach(async () => {
    storageService = new TestStorageService();
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        { provide: StorageService, useValue: storageService },
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
    await authService.initialize();
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('clears the in-memory session and removes the persisted session on logout', async () => {
    const session: AuthSession = {
      accessToken: 'test-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 1,
        name: 'Aarav Patel',
        email: 'aarav@hiretrack.test',
        role: 'candidate',
        company: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const loginPromise = firstValueFrom(
      authService.login({ email: session.user.email, password: 'Password@123' }),
    );
    httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(session);
    await loginPromise;

    await authService.logout();

    expect(authService.currentUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(storageService.removedKeys).toEqual([AUTH_STORAGE_KEY]);
    expect(storageService.peek<AuthSession>()).toBeNull();
  });

  it('replaces candidate and recruiter sessions in both account-switch directions', async () => {
    const candidateSession: AuthSession = {
      accessToken: 'candidate-token-1',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 101,
        name: 'Candidate One',
        email: 'candidate.one@hiretrack.test',
        role: 'candidate',
        company: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const recruiterSession: AuthSession = {
      accessToken: 'recruiter-token-1',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 202,
        name: 'Recruiter Two',
        email: 'recruiter.two@hiretrack.test',
        role: 'recruiter',
        company: 'HireTrack Labs',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const switchTo = async (session: AuthSession): Promise<void> => {
      const loginPromise = firstValueFrom(
        authService.login({ email: session.user.email, password: 'Password@123' }),
      );
      httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(session);
      await loginPromise;
    };

    await switchTo(candidateSession);
    expect(storageService.peek<AuthSession>()).toEqual(candidateSession);
    expect(authService.currentUser()).toEqual(candidateSession.user);
    await authService.logout();
    expect(storageService.peek<AuthSession>()).toBeNull();

    await switchTo(recruiterSession);
    expect(storageService.peek<AuthSession>()).toEqual(recruiterSession);
    expect(authService.currentUser()).toEqual(recruiterSession.user);
    expect(await authService.getAccessToken()).toBe(recruiterSession.accessToken);

    await authService.logout();
    expect(storageService.peek<AuthSession>()).toBeNull();
    await switchTo(candidateSession);
    expect(storageService.peek<AuthSession>()).toEqual(candidateSession);
    expect(authService.currentUser()).toEqual(candidateSession.user);
    expect(await authService.getAccessToken()).toBe(candidateSession.accessToken);
  });

  it('does not read or return a persisted token while logout is clearing storage', async () => {
    const session: AuthSession = {
      accessToken: 'test-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 1,
        name: 'Aarav Patel',
        email: 'aarav@hiretrack.test',
        role: 'candidate',
        company: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const loginPromise = firstValueFrom(
      authService.login({ email: session.user.email, password: 'Password@123' }),
    );
    httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(session);
    await loginPromise;

    let finishRemoval: (() => void) | undefined;
    storageService.beforeRemove = () =>
      new Promise<void>((resolve) => {
        finishRemoval = resolve;
      });

    const logoutPromise = authService.logout();
    expect(authService.currentUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(await authService.getAccessToken()).toBeNull();
    const duplicateLogoutPromise = authService.logout();
    finishRemoval?.();
    await Promise.all([logoutPromise, duplicateLogoutPromise]);
    expect(storageService.removedKeys).toEqual([AUTH_STORAGE_KEY]);
  });

  it('does not restore a session read that finishes after logout', async () => {
    await TestBed.resetTestingModule();
    storageService = new TestStorageService();
    const session: AuthSession = {
      accessToken: 'old-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 1,
        name: 'Aarav Patel',
        email: 'aarav@hiretrack.test',
        role: 'candidate',
        company: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    storageService.seed(session);

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        { provide: StorageService, useValue: storageService },
      ],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
    const restorePromise = authService.initialize();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const restoreRequest = httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/me`);

    const logoutPromise = authService.logout();
    await logoutPromise;
    expect(authService.currentUser()).toBeNull();
    expect(await authService.getAccessToken()).toBeNull();

    restoreRequest.flush(session.user);
    await restorePromise;

    expect(authService.currentUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(storageService.peek<AuthSession>()).toBeNull();
    await TestBed.resetTestingModule();
  });

  it('restores a valid persisted session after normal application initialization', async () => {
    await TestBed.resetTestingModule();
    storageService = new TestStorageService();
    const session: AuthSession = {
      accessToken: 'refresh-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 2,
        name: 'Priya Sharma',
        email: 'priya@hiretrack.test',
        role: 'recruiter',
        company: 'HireTrack',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    storageService.seed(session);

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        { provide: StorageService, useValue: storageService },
      ],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
    const restorePromise = authService.initialize();
    await new Promise((resolve) => setTimeout(resolve, 0));
    httpTestingController
      .expectOne(`${environment.apiBaseUrl}/auth/me`)
      .flush(session.user);
    await restorePromise;

    expect(authService.currentUser()).toEqual(session.user);
    expect(authService.isAuthenticated()).toBe(true);
    expect(storageService.peek<AuthSession>()?.accessToken).toBe(session.accessToken);
    await TestBed.resetTestingModule();
  });

  it('does not attach the previous access token to requests after logout', async () => {
    await TestBed.resetTestingModule();
    storageService = new TestStorageService();
    const session: AuthSession = {
      accessToken: 'recruiter-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 2,
        name: 'Priya Sharma',
        email: 'priya@hiretrack.test',
        role: 'recruiter',
        company: 'HireTrack',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    storageService.seed(session);

    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        AuthService,
        { provide: StorageService, useValue: storageService },
      ],
    }).compileComponents();
    authService = TestBed.inject(AuthService);
    httpTestingController = TestBed.inject(HttpTestingController);
    const restorePromise = authService.initialize();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const restoreRequest = httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/me`);
    expect(restoreRequest.request.headers.get('Authorization')).toBe(
      `Bearer ${session.accessToken}`,
    );
    restoreRequest.flush(session.user);
    await restorePromise;

    await authService.logout();
    TestBed.inject(HttpClient).get(`${environment.apiBaseUrl}/private`).subscribe();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const subsequentRequest = httpTestingController.expectOne(`${environment.apiBaseUrl}/private`);

    expect(subsequentRequest.request.headers.has('Authorization')).toBe(false);
    subsequentRequest.flush({});
    await TestBed.resetTestingModule();
  });

  it('stays logged out and blocks the previous token if persisted removal fails', async () => {
    const session: AuthSession = {
      accessToken: 'test-access-token',
      tokenType: 'Bearer',
      expiresAt: '2099-01-01T00:00:00.000Z',
      user: {
        id: 1,
        name: 'Aarav Patel',
        email: 'aarav@hiretrack.test',
        role: 'candidate',
        company: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const loginPromise = firstValueFrom(
      authService.login({ email: session.user.email, password: 'Password@123' }),
    );
    httpTestingController.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(session);
    await loginPromise;
    storageService.beforeRemove = async () => {
      throw new Error('IndexedDB unavailable');
    };

    await expect(authService.logout()).rejects.toThrow('IndexedDB unavailable');
    expect(authService.currentUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(await authService.getAccessToken()).toBeNull();
    expect(storageService.peek<AuthSession>()).toEqual(session);
  });
});
