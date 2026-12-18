import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { NotFound } from './not-found';

describe('NotFound', () => {
  it('creates the not found page', () => {
    TestBed.configureTestingModule({
      imports: [NotFound],
      providers: [provideRouter([])],
    });
    expect(TestBed.createComponent(NotFound).componentInstance).toBeTruthy();
  });
});
