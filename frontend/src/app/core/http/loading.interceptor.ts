import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer, finalize } from 'rxjs';
import { LoadingService } from '../loading/loading.service';

export const loadingInterceptor: HttpInterceptorFn = (request, next) => {
  const loadingService = inject(LoadingService);

  return defer(() => {
    loadingService.requestStarted();
    return next(request);
  }).pipe(finalize(() => loadingService.requestFinished()));
};
