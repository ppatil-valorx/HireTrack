import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, tap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { LoginRequest } from '../../../../core/auth/models/auth.models';
import { getApiErrorMessage } from '../../../../core/http/api-error.util';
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
  private readonly destroyRef = inject(DestroyRef);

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

    this.authService
      .login(this.loginModel)
      .pipe(
        tap(() => {
          this.toastService.success('You are signed in.');
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          const isInternalReturnUrl =
            returnUrl?.startsWith('/') === true &&
            !returnUrl.startsWith('//') &&
            !returnUrl.includes('\\');
          void this.router.navigateByUrl(isInternalReturnUrl ? returnUrl : '/jobs', {
            replaceUrl: true,
          });
        }),
        catchError((error: unknown) => {
          const apiError = this.authService.getStoredApiError(error);
          this.backendError.set(getApiErrorMessage(error, 'Unable to log in. Please try again.'));
          this.backendFieldErrors.set(apiError?.fieldErrors ?? {});
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessing.set(false)),
      )
      .subscribe();
  }

  togglePasswordVisibility(): void {
    this.isPasswordVisible.update((isVisible) => !isVisible);
  }
}
