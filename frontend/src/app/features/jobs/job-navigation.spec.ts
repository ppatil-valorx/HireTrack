import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { getJobDetailsUrl, getSafeReturnUrl } from './job-navigation';

describe('job navigation', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
  });

  it('allows recruiter and filtered jobs return routes', () => {
    const filteredListing =
      '/jobs?q=designer&location=Toronto&type=full-time&sort=salary&page=3&limit=20';

    expect(getSafeReturnUrl('/recruiter')).toBe('/recruiter');
    expect(getSafeReturnUrl(filteredListing)).toBe(filteredListing);
    expect(getSafeReturnUrl('/jobs/46')).toBe('/jobs/46');
    expect(getSafeReturnUrl('/candidate/profile')).toBe('/candidate/profile');
    expect(getSafeReturnUrl('/candidate/applications/application-8')).toBe(
      '/candidate/applications/application-8',
    );
  });

  it('uses the jobs fallback for external or unsupported destinations', () => {
    expect(getSafeReturnUrl('//example.com')).toBe('/jobs');
    expect(getSafeReturnUrl('https://example.com')).toBe('/jobs');
    expect(getSafeReturnUrl('/not-a-route')).toBe('/jobs');
    expect(getSafeReturnUrl('/jobs\\@example.com')).toBe('/jobs');
  });

  it('passes a recruiter returnUrl through the job details route', () => {
    const router = TestBed.inject(Router);

    const detailsUrl = getJobDetailsUrl(router, 46, '/recruiter');

    expect(
      router.parseUrl(detailsUrl).root.children['primary']?.segments.map((part) => part.path),
    ).toEqual(['jobs', '46']);
    expect(router.parseUrl(detailsUrl).queryParams['returnUrl']).toBe('/recruiter');
  });
});
