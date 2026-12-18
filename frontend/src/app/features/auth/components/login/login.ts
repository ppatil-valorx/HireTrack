import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { LoginRequest } from '../../../../core/auth/models/auth.models';
import { ToastService } from '../../../../core/notifications/toast.service';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastService = inject(ToastService);

  readonly loginModel: LoginRequest = {
    email: '',
    password: '',
  };
  readonly isProcessing = signal(false);
  readonly isPasswordVisible = signal(false);
  readonly backendError = signal('');
  readonly backendFieldErrors = signal<Record<string, string>>({});

  submit(loginForm: NgForm): void {
    if (loginForm.invalid || this.isProcessing()) {
      loginForm.control.markAllAsTouched();
      return;
    }

    this.isProcessing.set(true);
    this.backendError.set('');
    this.backendFieldErrors.set({});

    this.authService.login(this.loginModel).subscribe({
      next: () => {
        this.toastService.success('You are signed in.');
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const isSafeInternalReturnUrl =
          returnUrl?.startsWith('/') === true &&
          !returnUrl.startsWith('//') &&
          !returnUrl.includes('\\');
        void this.router.navigateByUrl(
          isSafeInternalReturnUrl ? returnUrl : '/jobs',
        );
      },
      error: (error: unknown) => {
        const apiError = this.authService.getStoredApiError(error);
        this.backendError.set(apiError?.message ?? 'Unable to log in. Please try again.');
        this.backendFieldErrors.set(apiError?.fieldErrors ?? {});
        this.isProcessing.set(false);
      },
      complete: () => this.isProcessing.set(false),
    });
  }

  togglePasswordVisibility(): void {
    this.isPasswordVisible.update((isVisible) => !isVisible);
  }
}
