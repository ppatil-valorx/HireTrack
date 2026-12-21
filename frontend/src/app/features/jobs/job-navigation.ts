import { Router } from '@angular/router';

export const DEFAULT_JOB_LISTING_URL = '/jobs';

export function getSafeReturnUrl(returnUrl: string | null): string {
  if (
    !returnUrl ||
    !returnUrl.startsWith('/') ||
    returnUrl.startsWith('//') ||
    returnUrl.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(returnUrl)
  ) {
    return DEFAULT_JOB_LISTING_URL;
  }

  const returnPath = returnUrl.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  const isJobDetailsRoute = /^\/jobs\/[1-9]\d*$/.test(returnPath);
  const isCandidateApplicationRoute =
    returnPath === '/candidate/profile' ||
    returnPath === '/candidate/applications' ||
    /^\/candidate\/applications\/[A-Za-z0-9_-]+$/.test(returnPath) ||
    /^\/candidate\/apply\/[1-9]\d*$/.test(returnPath);

  return returnPath === '/jobs' ||
    isJobDetailsRoute ||
    returnPath === '/recruiter' ||
    isCandidateApplicationRoute
    ? returnUrl
    : DEFAULT_JOB_LISTING_URL;
}

export function getJobDetailsUrl(router: Router, jobId: number, returnUrl: string): string {
  return router.serializeUrl(
    router.createUrlTree(['/jobs', jobId], { queryParams: { returnUrl } }),
  );
}

export function getJobApplyUrl(router: Router, jobId: number, returnUrl: string): string {
  return router.serializeUrl(
    router.createUrlTree(['/candidate/apply', jobId], { queryParams: { returnUrl } }),
  );
}
