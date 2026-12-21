import {
  Component,
  ElementRef,
  HostListener,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-confirmation-dialog',
  templateUrl: './confirmation-dialog.html',
  styleUrl: './confirmation-dialog.scss',
})
export class ConfirmationDialog {
  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly isDestructive = input(true);
  readonly isProcessing = input(false);
  readonly errorMessage = input('');
  readonly cancel = output<void>();
  readonly confirm = output<void>();
  readonly isOpen = signal(true);

  constructor() {
    setTimeout(() => this.cancelButton()?.nativeElement.focus());
  }

  requestCancel(): void {
    if (!this.isProcessing()) {
      this.cancel.emit();
    }
  }

  requestConfirm(): void {
    if (!this.isProcessing()) {
      this.confirm.emit();
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.requestCancel();
    } else if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  private trapFocus(event: KeyboardEvent): void {
    const dialog = this.dialog()?.nativeElement;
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
