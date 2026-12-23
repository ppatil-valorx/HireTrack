import { Location } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

@Component({
  selector: 'app-back-button',
  template: `
    <button
      class="back-button"
      type="button"
      aria-label="Go back"
      (click)="goBack()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M19 12H5m7 7-7-7 7-7" />
      </svg>
    </button>
  `,
  styleUrl: './back-button.scss',
})
export class BackButton {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  readonly fallbackUrl = input<string | UrlTree>('/jobs');

  goBack(): void {
    if (this.hasMeaningfulApplicationHistory()) {
      // this.location.back();
      history.back()
      return;
    }

    void this.router.navigateByUrl(this.fallbackUrl());
  }

  private hasMeaningfulApplicationHistory(): boolean {
    const state: unknown = this.location.getState();
    if (!state || typeof state !== 'object' || !('navigationId' in state)) {
      return false;
    }

    const navigationId = state.navigationId;
    return typeof navigationId === 'number' && navigationId > 1;
  }
}
