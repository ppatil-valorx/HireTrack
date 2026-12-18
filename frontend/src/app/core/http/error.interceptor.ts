import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ApiErrorResponse } from '../auth/models/auth.models';
import { SUPPRESS_AUTH_REDIRECT, SUPPRESS_GLOBAL_ERROR_TOAST } from './http-context.tokens';
import { ToastService } from '../notifications/toast.service';

function isApiErrorResponse(error: unknown): error is ApiErrorResponse {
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

function getErrorMessage(error: HttpErrorResponse): string {
  const apiError = isApiErrorResponse(error.error) ? error.error : null;

  if (error.status === 0) {
    return 'Unable to reach HireTrack. Check your connection and try again.';
  }
  if (error.status === 401) {
    return apiError?.message ?? 'Your session has expired. Please sign in again.';
  }
  if (error.status === 403) {
    return apiError?.message ?? 'You do not have permission to perform this action.';
  }
  if (error.status === 404) {
    return apiError?.code === 'ROUTE_NOT_FOUND'
      ? 'This HireTrack service is unavailable.'
      : apiError?.message ?? 'The requested item could not be found.';
  }
  if (error.status >= 500) {
    return 'HireTrack could not complete your request. Please try again later.';
  }

  return apiError?.message ?? 'The request could not be completed. Please try again.';
}

function isPublicAuthRequest(url: string): boolean {
  return url.endsWith('/auth/login') || url.endsWith('/auth/register');
}

function isAuthenticationPage(url: string): boolean {
  const currentPath = url.split(/[?#]/, 1)[0];
  return currentPath === '/login' || currentPath === '/register';
}

export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const toastService = inject(ToastService);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }

      const isAuthenticatedSessionError =
        error.status === 401 && request.headers.has('Authorization');
      const isSuppressedByCaller =
        request.context.get(SUPPRESS_GLOBAL_ERROR_TOAST) && !isAuthenticatedSessionError;
      const isSessionRestoreUnauthorized =
        error.status === 401 && request.context.get(SUPPRESS_AUTH_REDIRECT);
      if (isSuppressedByCaller || isSessionRestoreUnauthorized || isPublicAuthRequest(request.url)) {
        return throwError(() => error);
      }

      const message = getErrorMessage(error);

      if (error.status === 401) {
        toastService.warning(message);

        if (
          !request.headers.has('Authorization') &&
          !isAuthenticationPage(router.url) &&
          !request.context.get(SUPPRESS_AUTH_REDIRECT)
        ) {
          void router.navigate(['/login'], {
            queryParams: { returnUrl: router.url },
          });
        }
      } else {
        toastService.error(message);
      }

      return throwError(() => error);
    }),
  );
};
