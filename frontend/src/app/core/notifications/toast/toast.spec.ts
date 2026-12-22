import { TestBed } from '@angular/core/testing';
import { ToastService } from '../toast.service';
import { Toast } from './toast';

describe('Toast', () => {
  it('creates the global toast host', () => {
    const fixture = TestBed.createComponent(Toast);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders only toasts assigned to its placement', () => {
    const fixture = TestBed.createComponent(Toast);
    const toastService = TestBed.inject(ToastService);
    fixture.componentRef.setInput('placement', 'profile');
    toastService.success('Global message');
    toastService.success('Profile message', undefined, 'profile');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Profile message');
    expect(fixture.nativeElement.textContent).not.toContain('Global message');
    toastService.toasts().forEach((toast) => toastService.dismiss(toast.id));
  });

  it('shows global and profile notifications in the global host', () => {
    const fixture = TestBed.createComponent(Toast);
    const toastService = TestBed.inject(ToastService);
    toastService.success('Global message');
    toastService.success('Profile message', undefined, 'profile');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Global message');
    expect(fixture.nativeElement.textContent).toContain('Profile message');
    toastService.toasts().forEach((toast) => toastService.dismiss(toast.id));
  });
});
