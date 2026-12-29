import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, defer, finalize, firstValueFrom, from, map, of, Observable, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StorageService } from '../storage/storage.service';
import { SUPPRESS_AUTH_REDIRECT, SUPPRESS_GLOBAL_ERROR_TOAST } from '../http/http-context.tokens';
import { AUTH_STORAGE_KEY } from './auth.constants';
import { ApiErrorResponse, AuthSession, AuthUser, LoginRequest, RegisterRequest } from './models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private readonly session = signal<AuthSession | null>(null);
  private operationId = 0;
  private loggingOut = false;
  private authenticationPending = false;
  private logoutPromise: Promise<void> | null = null;
  private storageQueue: Promise<void> = Promise.resolve();
  private readonly initializationPromise: Promise<void> = firstValueFrom(this.restoreSession());

  readonly currentUser = computed<AuthUser | null>(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed<boolean>(() => {
    const session = this.session();
    return session !== null && this.hasNotExpired(session);
  });

  initialize(): Promise<void> { return this.initializationPromise; }
  register(request: RegisterRequest): Observable<AuthSession> { return this.authenticate('register', request); }
  login(request: LoginRequest): Observable<AuthSession> { return this.authenticate('login', request); }

 
logout(): Observable<void> {
  return defer(() => {
    if (this.logoutPromise && this.loggingOut) {
      return from(this.logoutPromise);
    }

    const operationId = ++this.operationId;

    this.loggingOut = true;
    this.authenticationPending = false;
    this.session.set(null);

    const operation = this.enqueueStorage(
      () => this.storage.removeItem(AUTH_STORAGE_KEY)
    );

    this.logoutPromise = operation;

    return from(operation).pipe(
      tap(() => {
        this.finishLogout(operation, operationId, true);
      }),
      catchError((error: unknown) => {
        this.finishLogout(operation, operationId, false);
        return throwError(() => error);
      })
    );
  });
}


  getCurrentUser(): Observable<AuthUser> {
    const operationId = this.operationId;
    return this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`).pipe(switchMap((user) => {
      const currentSession = this.session();
      if (operationId !== this.operationId || !currentSession) return throwError(() => new Error('User refresh was superseded.'));
      const updatedSession = { ...currentSession, user };
      return from(this.enqueueStorage(async () => {
        if (operationId === this.operationId) await this.storage.setItem(AUTH_STORAGE_KEY, updatedSession);
      })).pipe(
        tap(() => { if (operationId === this.operationId) this.session.set(updatedSession); }),
        map(() => user),
      );
    }));
  }

  getAccessToken(): Observable<string | null> {
    return from((async () => {
      if (this.loggingOut || this.authenticationPending) return null;
      const operationId = this.operationId;
      const currentSession = this.session() ?? await this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY);
      if (this.loggingOut || this.authenticationPending || operationId !== this.operationId || !currentSession || !this.isValidStoredSession(currentSession)) return null;
      if (!this.hasNotExpired(currentSession)) { await this.logout(); return null; }
      return currentSession.accessToken;
    })());
  }

  getStoredApiError(error: unknown): ApiErrorResponse | null {
    return error instanceof HttpErrorResponse && this.isApiErrorResponse(error.error) ? error.error : null;
  }

  private authenticate(endpoint: 'login' | 'register', request: LoginRequest | RegisterRequest): Observable<AuthSession> {
    const operationId = ++this.operationId;
    this.loggingOut = false;
    this.authenticationPending = true;
    return this.http.post<AuthSession>(`${environment.apiBaseUrl}/auth/${endpoint}`, request, {
      context: new HttpContext().set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
    }).pipe(
      switchMap((session) => this.persistAuthenticationSession(session, operationId)),
      finalize(() => {
        if (operationId === this.operationId) this.authenticationPending = false;
      }),
    );
  }

 
private persistAuthenticationSession(
  session: AuthSession,
  operationId: number
): Observable<AuthSession> {
  return from(
    this.enqueueStorage(async () => {
      if (operationId !== this.operationId) return;

      await this.storage.setItem(AUTH_STORAGE_KEY, session);

      if (operationId === this.operationId) {
        this.session.set(session);
        this.loggingOut = false;
      }
    })
  ).pipe(
    switchMap(() => {
      if (operationId !== this.operationId) {
        return throwError(
          () => new Error('Authentication operation was superseded.')
        );
      }

      this.authenticationPending = false;

      return of(session);
    })
  );
}


  private restoreSession(): Observable<void> {
    const operationId = this.operationId;
    return from(this.storage.getItem<AuthSession>(AUTH_STORAGE_KEY)).pipe(switchMap((storedSession) => {
      if (operationId !== this.operationId || !storedSession) return of(undefined);
      if (!this.isValidStoredSession(storedSession) || !this.hasNotExpired(storedSession)) {
        return from(this.removeStoredSession(operationId));
      }
      return this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`, {
        context: new HttpContext().set(SUPPRESS_AUTH_REDIRECT, true).set(SUPPRESS_GLOBAL_ERROR_TOAST, true),
      }).pipe(switchMap((user) => {
        if (operationId !== this.operationId) return of(undefined);
        const verifiedSession = { ...storedSession, user };
        return from(this.enqueueStorage(async () => {
          if (operationId !== this.operationId) return;
          await this.storage.setItem(AUTH_STORAGE_KEY, verifiedSession);
          if (operationId === this.operationId) this.session.set(verifiedSession);
        })).pipe(map(() => undefined));
      }), catchError((error: unknown) => {
        if (operationId !== this.operationId) return of(undefined);
        if (error instanceof HttpErrorResponse && error.status === 401) return from(this.removeStoredSession(operationId));
        console.error('Unable to restore the HireTrack authentication session.', error);
        return of(undefined);
      }));
    }));
  }

  private removeStoredSession(operationId: number): Observable<void> {
    return from(this.enqueueStorage(() => operationId === this.operationId
      ? this.storage.removeItem(AUTH_STORAGE_KEY)
      : Promise.resolve()));
  }

  //is used to execute IndexedDB operations one after another instead of allowing them to run simultaneously.
  private enqueueStorage(operation: () => Promise<unknown>): Promise<void> {
    const result = this.storageQueue.then(operation, operation).then(() => undefined);
    this.storageQueue = result.catch(() => undefined);
    return result;
  }

  private finishLogout(operation: Promise<void>, operationId: number, succeeded: boolean): void {
    if (this.logoutPromise !== operation) return;
    this.logoutPromise = null;
    if (operationId === this.operationId) this.loggingOut = !succeeded;
  }

  private hasNotExpired(session: AuthSession): boolean { return new Date(session.expiresAt).getTime() > Date.now(); }

  private isValidStoredSession(session: AuthSession): boolean {
    return typeof session.accessToken === 'string' && session.accessToken.length > 0 &&
      typeof session.expiresAt === 'string' && session.tokenType === 'Bearer' &&
      typeof session.user?.id === 'number' && typeof session.user?.name === 'string' &&
      typeof session.user?.email === 'string' &&
      (session.user.role === 'candidate' || session.user.role === 'recruiter');
  }

  private isApiErrorResponse(error: unknown): error is ApiErrorResponse {
    if (!error || typeof error !== 'object') return false;
    const response = error as Partial<ApiErrorResponse>;
    return typeof response.status === 'number' && typeof response.code === 'string' &&
      typeof response.message === 'string';
  }
}
