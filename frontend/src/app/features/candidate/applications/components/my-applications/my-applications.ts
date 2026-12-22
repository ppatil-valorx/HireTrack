import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, tap } from 'rxjs';
import { ApplicationWithdrawal } from '../application-withdrawal/application-withdrawal';
import { ApplicationStage, CandidateApplication } from '../../models/application.models';
import { CandidateApplicationsService } from '../../services/candidate-applications.service';

type ApplicationFilter = 'applied' | 'withdrawn';

const ACTIVE_APPLICATION_STAGES: readonly ApplicationStage[] = [
  'applied',
  'screening',
  'interview',
  'offer',
];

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
  selector: 'app-my-applications',
  imports: [ApplicationWithdrawal, DatePipe, RouterLink],
  templateUrl: './my-applications.html',
  styleUrl: './my-applications.scss',
})
export class MyApplications implements OnInit {
  readonly applicationsService = inject(CandidateApplicationsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageState = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly pageError = signal('');
  readonly applicationFilter = signal<ApplicationFilter>('applied');
  readonly openWithdrawalApplicationId = signal<string | null>(null);
  readonly filteredApplications = computed(() => {
    const filter = this.applicationFilter();
    const applications = this.applicationsService
      .applications()
      .filter((application) =>
        filter === 'withdrawn'
          ? application.stage === 'withdrawn'
          : ACTIVE_APPLICATION_STAGES.includes(application.stage),
      );

    return applications
      .slice()
      .sort((first, second) => Date.parse(second.appliedAt) - Date.parse(first.appliedAt));
  });

  ngOnInit(): void {
    this.loadApplications();
  }

  loadApplications(forceRefresh = false): void {
    this.pageState.set('loading');
    this.pageError.set('');
    this.applicationsService
      .loadMyApplications(forceRefresh)
      .pipe(
        tap(() => this.pageState.set('loaded')),
        catchError((error: unknown) => {
          this.pageError.set(getApiMessage(error, 'Your applications could not be loaded.'));
          this.pageState.set('error');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  stageLabel(stage: ApplicationStage): string {
    return stage === 'withdrawn' ? 'Withdrawn' : stage[0].toLocaleUpperCase() + stage.slice(1);
  }

  openApplication(application: CandidateApplication, event: MouseEvent): void {
    if (this.openWithdrawalApplicationId() !== null || this.isInteractiveTarget(event.target)) {
      return;
    }

    void this.router.navigate(['/candidate/applications', application.id], {
      queryParams: { returnUrl: '/candidate/applications' },
    });
  }

  onApplicationCardKeydown(application: CandidateApplication, event: KeyboardEvent): void {
    if (
      this.openWithdrawalApplicationId() !== null ||
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    ) {
      return;
    }

    event.preventDefault();
    void this.router.navigate(['/candidate/applications', application.id], {
      queryParams: { returnUrl: '/candidate/applications' },
    });
  }

  onWithdrawalDialogOpenChange(applicationId: string, isOpen: boolean): void {
    this.openWithdrawalApplicationId.set(isOpen ? applicationId : null);
  }

  onApplicationFilterChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement && this.isApplicationFilter(target.value)) {
      this.applicationFilter.set(target.value);
    }
  }

  private isApplicationFilter(value: string): value is ApplicationFilter {
    return value === 'applied' || value === 'withdrawn';
  }

  private isInteractiveTarget(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.closest('button, a, input, select, textarea, [contenteditable="true"]') !== null
    );
  }
}
