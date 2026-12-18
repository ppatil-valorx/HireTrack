import { TestBed } from '@angular/core/testing';
import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  it('provides request loading state', () => {
    const service = TestBed.inject(LoadingService);
    expect(service.isLoading()).toBe(false);
  });
});
