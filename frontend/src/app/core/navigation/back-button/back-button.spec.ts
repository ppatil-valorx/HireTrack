import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackButton } from './back-button';

describe('BackButton', () => {
  let location: { back: ReturnType<typeof vi.fn>; getState: ReturnType<typeof vi.fn> };
  let router: Router;
  let fixture: ComponentFixture<BackButton>;
  let component: BackButton;

  beforeEach(() => {
    location = { back: vi.fn(), getState: vi.fn().mockReturnValue({ navigationId: 1 }) };
    TestBed.configureTestingModule({
      imports: [BackButton],
      providers: [provideRouter([]), { provide: Location, useValue: location }],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(BackButton);
    component = fixture.componentInstance;
  });

  it('uses browser history when the current entry follows an in-app navigation', () => {
    location.getState.mockReturnValue({ navigationId: 2 });

    component.goBack();

    expect(location.back).toHaveBeenCalledOnce();
  });

  it('uses the configured safe fallback when there is no in-app history', async () => {
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentRef.setInput('fallbackUrl', '/recruiter/jobs');

    component.goBack();
    await Promise.resolve();

    expect(location.back).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/recruiter/jobs');
  });

  it('accepts a fallback UrlTree without dropping its query parameters', async () => {
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fallback = router.parseUrl('/candidate/applications?status=active&page=3');
    fixture.componentRef.setInput('fallbackUrl', fallback);

    component.goBack();
    await Promise.resolve();

    expect(navigateByUrl).toHaveBeenCalledWith(fallback);
  });
});
