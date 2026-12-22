import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, tap } from 'rxjs';
import { ToastService } from '../../../../../core/notifications/toast.service';
import { ApplicationStage, CandidateApplication } from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';

function getApiMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  const response: unknown = error.error;
  if (
    response &&
    typeof response === 'object' &&
    'message' in response &&
    typeof response.message === 'string'
  ) {
    return response.message;
  }
  return fallback;
}

@Component({
  selector: 'app-application-withdrawal',
  templateUrl: './application-withdrawal.html',
  styleUrl: './application-withdrawal.scss',
})
export class ApplicationWithdrawal {
  private readonly applicationsService = inject(CandidateApplicationsService);
  private readonly toastService = inject(ToastService);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly withdrawalDialog = viewChild<ElementRef<HTMLElement>>('withdrawalDialog');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly confirmButton = viewChild<ElementRef<HTMLButtonElement>>('confirmButton');
  private triggerElement: HTMLButtonElement | null = null;

  readonly application = input.required<CandidateApplication>();
  readonly actionLabel = input('Withdraw');
  readonly variant = input<'text' | 'danger'>('text');
  readonly withdrawn = output<CandidateApplication>();
  readonly dialogOpenChange = output<boolean>();
  readonly isDialogOpen = signal(false);
  readonly isWithdrawing = signal(false);
  readonly withdrawalError = signal('');

  canWithdraw(stage: ApplicationStage): boolean {
    return stage === 'applied' || stage === 'screening';
  }

  requestWithdrawal(event: MouseEvent): void {
    event.stopPropagation();
    if (!this.canWithdraw(this.application().stage) || this.isWithdrawing()) {
      return;
    }

    this.withdrawalError.set('');
    if (event.currentTarget instanceof HTMLButtonElement) {
      this.triggerElement = event.currentTarget;
    }
    this.isDialogOpen.set(true);
    this.dialogOpenChange.emit(true);
    setTimeout(() => this.cancelButton()?.nativeElement.focus());
  }

  cancelWithdrawal(): void {
    if (this.isWithdrawing()) {
      return;
    }

    this.isDialogOpen.set(false);
    this.dialogOpenChange.emit(false);
    this.withdrawalError.set('');
    const triggerElement = this.triggerElement;
    this.triggerElement = null;
    setTimeout(() => triggerElement?.focus());
  }

  confirmWithdrawal(): void {
    const application = this.application();
    if (!this.isDialogOpen() || !this.canWithdraw(application.stage) || this.isWithdrawing()) {
      return;
    }

    this.isWithdrawing.set(true);
    this.withdrawalError.set('');
    setTimeout(() => this.withdrawalDialog()?.nativeElement.focus());
    this.applicationsService
      .withdrawApplication(application.id)
      .pipe(
        tap((updatedApplication) => {
          this.isDialogOpen.set(false);
          this.dialogOpenChange.emit(false);
          this.withdrawalError.set('');
          this.toastService.success('Your application has been withdrawn.');
          this.focusAfterWithdrawal();
          this.withdrawn.emit(updatedApplication);
        }),
        catchError((error: unknown) => {
          this.withdrawalError.set(
            getApiMessage(error, 'This application could not be withdrawn.'),
          );
          setTimeout(() => this.confirmButton()?.nativeElement.focus());
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isWithdrawing.set(false)),
      )
      .subscribe();
  }

  @HostListener('document:keydown', ['$event'])
  handleWithdrawalDialogKeydown(event: KeyboardEvent): void {
    if (!this.isDialogOpen()) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cancelWithdrawal();
    } else if (event.key === 'Tab') {
      this.trapDialogFocus(event);
    } else {
      const dialog = this.withdrawalDialog()?.nativeElement;
      if (!dialog?.contains(event.target as Node)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  }

  private focusAfterWithdrawal(): void {
    const host = this.hostElement.nativeElement;
    const focusTarget =
      host.closest('.application-card') ??
      host.closest('.application-details-page')?.querySelector('.back-link');
    this.triggerElement = null;
    if (focusTarget instanceof HTMLElement) {
      setTimeout(() => focusTarget.focus());
    }
  }

  private trapDialogFocus(event: KeyboardEvent): void {
    const dialog = this.withdrawalDialog()?.nativeElement;
    if (!dialog) {
      return;
    }

    const buttons = dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    const firstButton = buttons.item(0);
    const lastButton = buttons.item(buttons.length - 1);
    if (!firstButton || !lastButton) {
      event.preventDefault();
      dialog.focus();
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
