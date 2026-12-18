import { Component, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { LoadingBar } from './core/loading/loading-bar/loading-bar';
import { Toast } from './core/notifications/toast/toast';
import { AuthService } from './core/auth/auth.service';
import { ToastService } from './core/notifications/toast.service';

@Component({
  imports: [LoadingBar, RouterLink, RouterOutlet, Toast],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly pageTitle = inject(Title);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  readonly authService = inject(AuthService);
  readonly isLoggingOut = signal(false);

  constructor() {
    this.pageTitle.setTitle('HireTrack');
  }

  async logout(): Promise<void> {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);

    try {
      await this.authService.logout();
    } catch (error: unknown) {
      console.error('Unable to complete HireTrack logout.', error);
      this.toastService.error('You could not be signed out. Please try again.');
      this.isLoggingOut.set(false);
      return;
    }

    this.toastService.success('You have been signed out.');
    try {
      const navigatedToLogin = await this.router.navigate(['/login']);
      if (!navigatedToLogin) {
        this.toastService.error('You are signed out, but could not be redirected to Login.');
      }
    } catch (error: unknown) {
      console.error('Unable to navigate to Login after signing out.', error);
      this.toastService.error('You are signed out, but could not be redirected to Login.');
    } finally {
      this.isLoggingOut.set(false);
    }
  }
}
