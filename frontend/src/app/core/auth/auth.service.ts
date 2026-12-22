import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, from, map, Observable, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { SUPPRESS_AUTH_REDIRECT, SUPPRESS_GLOBAL_ERROR_TOAST } from '../http/http-context.tokens';
import { AUTH_STORAGE_KEY } from './auth.constants';
import {
  ApiErrorResponse,
  AuthSession,
  AuthUser,
  LoginRequest,
  RegisterRequest,
} from './models/auth.models';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private readonly session = signal<AuthSession | null>(null);
  private sessionGeneration = 0;
  private isLoggingOut = false;
  private persistedLogoutFailed = false;
  private logoutPromise: Promise<void> | null = null;
  private storageMutationQueue: Promise<void> = Promise.resolve();
  private readonly initializationPromise = this.restoreSession();

  readonly currentUser = computed<AuthUser | null>(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed<boolean>(() => {
    const storedSession = this.session();
    return storedSession !== null && this.hasNotExpired(storedSession);
  });

  initialize(): Promise<void> {
    return this.initializationPromise;
  }

  register(request: RegisterRequest): Observable<AuthSession> {
    const generation = this.sessionGeneration;
    return this.http
      .post<AuthSession>(`${environment.apiBaseUrl}/auth/register`, request, {
        context: new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
      })
      .pipe(switchMap((session) => this.persistSession(session, generation)));
  }

  login(request: LoginRequest): Observable<AuthSession> {
    const generation = this.sessionGeneration;
    return this.http
      .post<AuthSession>(`${environment.apiBaseUrl}/auth/login`, request, {
        context: new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
      })
      .pipe(switchMap((session) => this.persistSession(session, generation)));
  }

  logout(): Promise<void> {
    if (this.logoutPromise) {
      return this.logoutPromise;
    }

    const generation = ++this.sessionGeneration;
    this.isLoggingOut = true;
    this.persistedLogoutFailed = true;
    this.session.set(null);

    const logoutOperation = this.enqueueStorageMutation(() =>
      this.storage.removeItem(AUTH_STORAGE_KEY),
    )
      .then(() => {
        if (generation === this.sessionGeneration) {
          this.persistedLogoutFailed = false;
        }
      })
      .finally(() => {
        if (this.logoutPromise === logoutOperation) {
          this.logoutPromise = null;
          this.isLoggingOut = false;
        }
      });

    this.logoutPromise = logoutOperation;
    return logoutOperation;
  }

  getCurrentUser(): Observable<AuthUser> {
    const generation = this.sessionGeneration;
    return this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`).pipe(
      switchMap((user) => {
        if (generation !== this.sessionGeneration) {
          return from(Promise.resolve(user));
        }

        const storedSession = this.session();
        if (!storedSession) {
          return from(Promise.resolve(user));
        }

        const updatedSession = { ...storedSession, user };
        return from(
          this.enqueueStorageMutation(async () => {
            if (generation !== this.sessionGeneration) {
              return;
            }
            await this.storage.setItem(AUTH_STORAGE_KEY, updatedSession);
            if (generation === this.sessionGeneration) {
              this.session.set(updatedSession);
            }
          }),
        ).pipe(
          tap(() => {
            if (generation === this.sessionGeneration) {
              this.session.set(updatedSession);
            }
          }),
          map(() => user),
        );
      }),
    );
  }

  async getAccessToken(): Promise<string | null> {
    if (this.isLoggingOut || this.persistedLogoutFailed) {
      return null;
    }

    const generation = this.sessionGeneration;
    const currentSession =
      this.session() ?? (await this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY));

    if (this.isLoggingOut || this.persistedLogoutFailed || generation !== this.sessionGeneration) {
      return null;
    }

    if (!currentSession || !this.isValidStoredSession(currentSession)) {
      return null;
    }

    if (!this.hasNotExpired(currentSession)) {
      await this.logout();
      return null;
    }

    return currentSession.accessToken;
  }

  getStoredApiError(error: unknown): ApiErrorResponse | null {
    if (error instanceof HttpErrorResponse && this.isApiErrorResponse(error.error)) {
      return error.error;
    }

    return null;
  }

  private persistSession(session: AuthSession, generation: number): Observable<AuthSession> {
    if (generation !== this.sessionGeneration) {
      return throwError(
        () => new Error('The authentication session changed before it could be saved.'),
      );
    }

    const writeGeneration = ++this.sessionGeneration;
    return from(
      this.enqueueStorageMutation(async () => {
        if (writeGeneration !== this.sessionGeneration) {
          throw new Error('The authentication session changed before it could be saved.');
        }

        await this.storage.setItem(AUTH_STORAGE_KEY, session);
        if (writeGeneration !== this.sessionGeneration) {
          throw new Error('The authentication session changed before it could be saved.');
        }
        this.session.set(session);
        this.persistedLogoutFailed = false;
      }),
    ).pipe(map(() => session));
  }

  private async restoreSession(): Promise<void> {
    const generation = this.sessionGeneration;
    try {
      const storedSession = await this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY);
      if (generation !== this.sessionGeneration) {
        return;
      }

      if (!storedSession) {
        return;
      }

      if (!this.isValidStoredSession(storedSession) || !this.hasNotExpired(storedSession)) {
        await this.enqueueStorageMutation(() => {
          if (generation === this.sessionGeneration) {
            return this.storage.removeItem(AUTH_STORAGE_KEY);
          }
          return undefined;
        });
        return;
      }

      const user = await firstValueFrom(
        this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`, {
          context: new HttpContext().set(SUPPRESS_AUTH_REDIRECT, true),
        }),
      );
      if (generation !== this.sessionGeneration) {
        return;
      }

      const verifiedSession = { ...storedSession, user };
      await this.enqueueStorageMutation(async () => {
        if (generation !== this.sessionGeneration) {
          return;
        }
        await this.storage.setItem(AUTH_STORAGE_KEY, verifiedSession);
      });
      if (generation === this.sessionGeneration) {
        this.session.set(verifiedSession);
      }
    } catch (error: unknown) {
      if (generation !== this.sessionGeneration) {
        return;
      }

      this.session.set(null);

      if (error instanceof HttpErrorResponse && error.status === 401) {
        await this.enqueueStorageMutation(() => {
          if (generation === this.sessionGeneration) {
            return this.storage.removeItem(AUTH_STORAGE_KEY);
          }
          return undefined;
        });
        return;
      }

      console.error('Unable to restore the HireTrack authentication session.', error);
    }
  }

  private enqueueStorageMutation<T>(operation: () => Promise<T> | undefined): Promise<T | undefined> {
    const result = this.storageMutationQueue.then(operation, operation);
    this.storageMutationQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private hasNotExpired(session: AuthSession): boolean {
    const expiresAtMilliseconds = new Date(session.expiresAt).getTime();
    return expiresAtMilliseconds > Date.now();
  }

  private isValidStoredSession(session: AuthSession): boolean {
    return (
      typeof session.accessToken === 'string' &&
      session.accessToken.length > 0 &&
      typeof session.expiresAt === 'string' &&
      session.tokenType === 'Bearer' &&
      typeof session.user?.id === 'number' &&
      typeof session.user?.name === 'string' &&
      typeof session.user?.email === 'string' &&
      (session.user.role === 'candidate' || session.user.role === 'recruiter')
    );
  }

  private isApiErrorResponse(error: unknown): error is ApiErrorResponse {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const response = error as Partial<ApiErrorResponse>;
    return (
      typeof response.status === 'number' &&
      typeof response.code === 'string' &&
      typeof response.message === 'string'
    );
  }
}
