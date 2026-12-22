import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { App } from './app';

@Component({
  template: '',
})
class TestPage {}

describe('App', () => {
  beforeEach(async () => {
    const isAuthenticated = signal(true);

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: '**', component: TestPage }]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated,
            currentUser: signal(null),
            logout: async () => isAuthenticated.set(false),
          },
        },
      ],
    }).compileComponents();
  });

  it('renders the global application shell', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('app-header')).not.toBeNull();
    expect(compiled.querySelector('app-loading-bar')).not.toBeNull();
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(compiled.querySelector('app-toast')).not.toBeNull();
    fixture.destroy();
  });
});
