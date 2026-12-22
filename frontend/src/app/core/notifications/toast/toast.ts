import { Component, computed, inject, input } from '@angular/core';
import { ToastPlacement, ToastService } from '../toast.service';

@Component({
  selector: 'app-toast',
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
})
export class Toast {
  readonly toastService = inject(ToastService);
  readonly placement = input<ToastPlacement>('global');
  readonly visibleToasts = computed(() =>
    this.placement() === 'global'
      ? this.toastService.toasts()
      : this.toastService.toasts().filter((toast) => toast.placement === this.placement()),
  );
}
