import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { NoAccess } from './no-access';

describe('NoAccess', () => {
  it('creates the no access page', () => {
    TestBed.configureTestingModule({
      imports: [NoAccess],
      providers: [provideRouter([])],
    });
    expect(TestBed.createComponent(NoAccess).componentInstance).toBeTruthy();
  });
});
