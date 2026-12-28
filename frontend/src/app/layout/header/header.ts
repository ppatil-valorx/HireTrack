import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/notifications/toast.service';
import { ThemeService } from '../../core/theme/theme.service';

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-header',
  styleUrl: './header.scss',
  templateUrl: './header.html',
})
export class Header {
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly accountMenu = viewChild<ElementRef<HTMLElement>>('accountMenu');
  private readonly accountMenuTrigger =
    viewChild<ElementRef<HTMLButtonElement>>('accountMenuTrigger');
  private readonly logoutConfirmation = viewChild<ElementRef<HTMLElement>>('logoutConfirmation');

  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);
  readonly navigationActiveOptions = { exact: false } as const;
  readonly isUserMenuOpen = signal(false);
  readonly isLogoutConfirmationOpen = signal(false);
  readonly isLoggingOut = signal(false);

  toggleUserMenu(): void {
    this.isUserMenuOpen.update((isOpen) => !isOpen);
  }

  handleUserMenuTriggerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown') {
      return;
    }

    event.preventDefault();
    this.isUserMenuOpen.set(true);
    setTimeout(() => this.focusFirstUserMenuItem());
  }

  closeUserMenu(restoreFocus = false): void {
    this.isUserMenuOpen.set(false);
    if (restoreFocus) {
      this.accountMenuTrigger()?.nativeElement.focus();
    }
  }

  requestLogout(): void {
    this.closeUserMenu();
    this.isLogoutConfirmationOpen.set(true);
    setTimeout(() =>
      this.logoutConfirmation()
        ?.nativeElement.querySelector<HTMLButtonElement>('[data-dialog-cancel]')
        ?.focus(),
    );
  }

  cancelLogout(): void {
    this.isLogoutConfirmationOpen.set(false);
    setTimeout(() => this.accountMenuTrigger()?.nativeElement.focus());
  }

  @HostListener('document:click', ['$event'])
  closeUserMenuOnOutsideClick(event: MouseEvent): void {
    if (!this.isUserMenuOpen()) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Node) || !this.accountMenu()?.nativeElement.contains(target)) {
      this.closeUserMenu();
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleDocumentKeydown(event: KeyboardEvent): void {
    if (this.isLogoutConfirmationOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.cancelLogout();
      } else if (event.key === 'Tab') {
        this.trapLogoutDialogFocus(event);
      }
      return;
    }

    if (event.key === 'Escape' && this.isUserMenuOpen()) {
      event.preventDefault();
      this.closeUserMenu(true);
    }
  }

  async confirmLogout(): Promise<void> {
    if (!this.isLogoutConfirmationOpen() || this.isLoggingOut()) {
      return;
    }

    this.isLogoutConfirmationOpen.set(false);
    this.isLoggingOut.set(true);

    try {
      await this.authService.logout();
    } catch (error: unknown) {
      console.error('Unable to complete HireTrack logout.', error);
      this.toastService.error(
        'You are signed out in this app, but the saved session could not be cleared. Please try again.',
      );
      this.isLoggingOut.set(false);
      this.focusAccountMenuTrigger();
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

  private focusFirstUserMenuItem(): void {
    this.accountMenu()
      ?.nativeElement.querySelector<HTMLElement>('.account-menu-item:not([disabled])')
      ?.focus();
  }

  private focusAccountMenuTrigger(): void {
    setTimeout(() => this.accountMenuTrigger()?.nativeElement.focus());
  }

  private trapLogoutDialogFocus(event: KeyboardEvent): void {
    const dialog = this.logoutConfirmation()?.nativeElement;
    if (!dialog) {
      return;
    }

    const buttons = dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    const firstButton = buttons.item(0);
    const lastButton = buttons.item(buttons.length - 1);
    if (!firstButton || !lastButton) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Node) || !dialog.contains(target)) {
      event.preventDefault();
      firstButton.focus();
    } else if (event.shiftKey && target === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && target === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  }
}
