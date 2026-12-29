import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, tap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegisterRequest } from '../../../../core/auth/models/auth.models';
import { getApiErrorMessage } from '../../../../core/http/api-error.util';
import { ToastService } from '../../../../core/notifications/toast.service';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-register',
  styleUrl: './register.scss',
  templateUrl: './register.html',
})
export class Register {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly registerModel: RegisterRequest = {
    name: '',
    email: '',
    password: '',
    role: 'candidate',
    company: '',
  };
  readonly isProcessing = signal(false);
  readonly isPasswordVisible = signal(false);
  readonly backendError = signal('');
  readonly backendFieldErrors = signal<Record<string, string>>({});

  submit(registerForm: NgForm): void {
    if (registerForm.invalid || this.isProcessing()) {
      registerForm.control.markAllAsTouched();
      return;
    }

    this.isProcessing.set(true);
    this.backendError.set('');
    this.backendFieldErrors.set({});

    const request: RegisterRequest = {
      name: this.registerModel.name.trim(),
      email: this.registerModel.email.trim(),
      password: this.registerModel.password,
      role: this.registerModel.role,
      ...(this.registerModel.role === 'recruiter'
        ? { company: this.registerModel.company?.trim() }
        : {}),
    };

    this.authService
      .register(request)
      .pipe(
        tap(() => {
          this.toastService.success('Your account has been created.');
          void this.router.navigate(['/jobs']);
        }),
        catchError((error: unknown) => {
          const apiError = this.authService.getStoredApiError(error);
          this.backendError.set(
            getApiErrorMessage(error, 'Unable to create your account. Please try again.'),
          );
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
