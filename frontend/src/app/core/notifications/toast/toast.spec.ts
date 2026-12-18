import { TestBed } from '@angular/core/testing';
import { Toast } from './toast';

describe('Toast', () => {
  it('creates the global toast host', () => {
    const fixture = TestBed.createComponent(Toast);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
