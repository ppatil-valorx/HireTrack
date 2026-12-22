import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';
export type ToastPlacement = 'global' | 'profile';

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
  placement: ToastPlacement;
}

const TOAST_DURATION_MS: Record<ToastType, number> = {
  success: 4000,
  error: 6000,
  warning: 5000,
  info: 5000,
};

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  private readonly activeToasts = signal<ToastMessage[]>([]);
  private readonly timeoutHandles = new Map<number, ReturnType<typeof setTimeout>>();
  private nextToastId = 0;

  readonly toasts = this.activeToasts.asReadonly();

  success(
    message: string,
    durationMs = TOAST_DURATION_MS.success,
    placement: ToastPlacement = 'global',
  ): void {
    this.show('success', message, durationMs, placement);
  }

  error(
    message: string,
    durationMs = TOAST_DURATION_MS.error,
    placement: ToastPlacement = 'global',
  ): void {
    this.show('error', message, durationMs, placement);
  }

  warning(
    message: string,
    durationMs = TOAST_DURATION_MS.warning,
    placement: ToastPlacement = 'global',
  ): void {
    this.show('warning', message, durationMs, placement);
  }

  info(
    message: string,
    durationMs = TOAST_DURATION_MS.info,
    placement: ToastPlacement = 'global',
  ): void {
    this.show('info', message, durationMs, placement);
  }

  dismiss(id: number): void {
    const timeoutHandle = this.timeoutHandles.get(id);
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
      this.timeoutHandles.delete(id);
    }

    this.activeToasts.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(
    type: ToastType,
    message: string,
    durationMs: number,
    placement: ToastPlacement,
  ): void {
    const normalizedMessage = message.trim();
    if (!normalizedMessage) {
      return;
    }

    if (
      this.activeToasts().some(
        (toast) =>
          toast.type === type && toast.message === normalizedMessage && toast.placement === placement,
      )
    ) {
      return;
    }

    const toast: ToastMessage = {
      id: ++this.nextToastId,
      type,
      message: normalizedMessage,
      placement,
    };

    this.activeToasts.update((toasts) => [...toasts, toast]);
    const timeoutHandle = setTimeout(
      () => this.dismiss(toast.id),
      Math.max(0, durationMs),
    );
    this.timeoutHandles.set(toast.id, timeoutHandle);
  }
}
