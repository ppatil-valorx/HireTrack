import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { SUPPRESS_AUTH_REDIRECT } from './http-context.tokens';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const isHireTrackRequest =
    request.url === environment.apiBaseUrl ||
    request.url.startsWith(`${environment.apiBaseUrl}/`);

  if (!isHireTrackRequest) {
    return next(request);
  }

  const isPublicAuthRequest =
    request.url.endsWith('/auth/login') || request.url.endsWith('/auth/register');

  if (isPublicAuthRequest) {
    return next(request);
  }

  return from(authService.getAccessToken()).pipe(
    switchMap((accessToken) => {
      const authenticatedRequest = accessToken
        ? request.clone({
            setHeaders: { Authorization: `Bearer ${accessToken}` },
          })
        : request;

      return next(authenticatedRequest).pipe(
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 401 && accessToken) {
            return from(authService.logout()).pipe(
              catchError((storageError: unknown) => {
                console.error('Unable to remove the expired HireTrack session.', storageError);
                return of(undefined);
              }),
              switchMap(() => {
                const currentPath = router.url.split(/[?#]/, 1)[0];
                if (
                  !request.context.get(SUPPRESS_AUTH_REDIRECT) &&
                  currentPath !== '/login' &&
                  currentPath !== '/register'
                ) {
                  void router.navigate(['/login'], {
                    queryParams: { returnUrl: router.url },
                  });
                }

                return throwError(() => error);
              }),
            );
          }

          return throwError(() => error);
        }),
      );
    }),
  );
};
