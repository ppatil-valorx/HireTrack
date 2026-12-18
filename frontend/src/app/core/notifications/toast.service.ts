import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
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

  success(message: string, durationMs = TOAST_DURATION_MS.success): void {
    this.show('success', message, durationMs);
  }

  error(message: string, durationMs = TOAST_DURATION_MS.error): void {
    this.show('error', message, durationMs);
  }

  warning(message: string, durationMs = TOAST_DURATION_MS.warning): void {
    this.show('warning', message, durationMs);
  }

  info(message: string, durationMs = TOAST_DURATION_MS.info): void {
    this.show('info', message, durationMs);
  }

  dismiss(id: number): void {
    const timeoutHandle = this.timeoutHandles.get(id);
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
      this.timeoutHandles.delete(id);
    }

    this.activeToasts.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(type: ToastType, message: string, durationMs: number): void {
    const normalizedMessage = message.trim();
    if (!normalizedMessage) {
      return;
    }

    if (
      this.activeToasts().some(
        (toast) => toast.type === type && toast.message === normalizedMessage,
      )
    ) {
      return;
    }

    const toast: ToastMessage = {
      id: ++this.nextToastId,
      type,
      message: normalizedMessage,
    };

    this.activeToasts.update((toasts) => [...toasts, toast]);
    const timeoutHandle = setTimeout(
      () => this.dismiss(toast.id),
      Math.max(0, durationMs),
    );
    this.timeoutHandles.set(toast.id, timeoutHandle);
  }
}
