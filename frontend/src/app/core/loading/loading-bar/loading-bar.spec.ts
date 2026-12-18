import { TestBed } from '@angular/core/testing';
import { LoadingBar } from './loading-bar';

describe('LoadingBar', () => {
  it('creates the global loading host', () => {
    const fixture = TestBed.createComponent(LoadingBar);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
