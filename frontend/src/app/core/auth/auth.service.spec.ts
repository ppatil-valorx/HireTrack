import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { AUTH_STORAGE_KEY } from './auth.constants';
import { AuthService } from './auth.service';
import { AuthSession } from './models/auth.models';

class TestStorageService {
  readonly removedKeys: string[] = [];
  beforeRemove: () => Promise<void> = async () => undefined;
  private storedSession: unknown = null;

  async getItem<T>(_key: string): Promise<T | null> {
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
    expect(await authService.getAccessToken()).toBeNull();
    finishRemoval?.();
    await logoutPromise;
  });

  it('restores the in-memory session if persisted removal fails', async () => {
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
    expect(authService.currentUser()).toEqual(session.user);
    expect(authService.isAuthenticated()).toBe(true);
  });
});
