import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, from, map, Observable, switchMap, tap } from 'rxjs';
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
  private readonly initializationPromise = this.restoreSession();
  private isLoggingOut = false;

  readonly currentUser = computed<AuthUser | null>(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed<boolean>(() => {
    const storedSession = this.session();
    return storedSession !== null && this.hasNotExpired(storedSession);
  });

  initialize(): Promise<void> {
    return this.initializationPromise;
  }

  register(request: RegisterRequest): Observable<AuthSession> {
    return this.http
      .post<AuthSession>(`${environment.apiBaseUrl}/auth/register`, request, {
        context: new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
      })
      .pipe(switchMap((session) => this.persistSession(session)));
  }

  login(request: LoginRequest): Observable<AuthSession> {
    return this.http
      .post<AuthSession>(`${environment.apiBaseUrl}/auth/login`, request, {
        context: new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
      })
      .pipe(switchMap((session) => this.persistSession(session)));
  }

  async logout(): Promise<void> {
    const currentSession = this.session();
    this.isLoggingOut = true;
    this.session.set(null);

    try {
      await this.storage.removeItem(AUTH_STORAGE_KEY);
    } catch (error: unknown) {
      this.session.set(currentSession);
      throw error;
    } finally {
      this.isLoggingOut = false;
    }
  }

  getCurrentUser(): Observable<AuthUser> {
    return this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`).pipe(
      switchMap((user) => {
        const storedSession = this.session();
        if (!storedSession) {
          return from(Promise.resolve(user));
        }

        const updatedSession = { ...storedSession, user };
        return from(this.storage.setItem(AUTH_STORAGE_KEY, updatedSession)).pipe(
          tap(() => {
            this.session.set(updatedSession);
          }),
          map(() => user),
        );
      }),
    );
  }

  async getAccessToken(): Promise<string | null> {
    if (this.isLoggingOut) {
      return null;
    }

    const currentSession =
      this.session() ?? (await this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY));

    if (this.isLoggingOut) {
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

  private persistSession(session: AuthSession): Observable<AuthSession> {
    return from(this.storage.setItem(AUTH_STORAGE_KEY, session)).pipe(
      tap(() => {
        this.session.set(session);
      }),
      map(() => session),
    );
  }

  private async restoreSession(): Promise<void> {
    try {
      const storedSession = await this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY);
      if (!storedSession) {
        return;
      }

      if (!this.isValidStoredSession(storedSession) || !this.hasNotExpired(storedSession)) {
        await this.storage.removeItem(AUTH_STORAGE_KEY);
        return;
      }

      const user = await firstValueFrom(
        this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`, {
          context: new HttpContext().set(SUPPRESS_AUTH_REDIRECT, true),
        }),
      );
      const verifiedSession = { ...storedSession, user };
      await this.storage.setItem(AUTH_STORAGE_KEY, verifiedSession);
      this.session.set(verifiedSession);
    } catch (error: unknown) {
      this.session.set(null);

      if (error instanceof HttpErrorResponse && error.status === 401) {
        await this.storage.removeItem(AUTH_STORAGE_KEY);
        return;
      }

      console.error('Unable to restore the HireTrack authentication session.', error);
    }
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
