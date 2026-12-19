import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApplicationWithdrawal } from '../application-withdrawal/application-withdrawal';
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
  selector: 'app-my-applications',
  imports: [ApplicationWithdrawal, DatePipe, RouterLink],
  templateUrl: './my-applications.html',
  styleUrl: './my-applications.scss',
})
export class MyApplications implements OnInit {
  readonly applicationsService = inject(CandidateApplicationsService);

  readonly pageState = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly pageError = signal('');

  ngOnInit(): void {
    this.loadApplications();
  }

  loadApplications(forceRefresh = false): void {
    this.pageState.set('loading');
    this.pageError.set('');
    this.applicationsService.loadMyApplications(forceRefresh).subscribe({
      next: () => this.pageState.set('loaded'),
      error: (error: unknown) => {
        this.pageError.set(getApiMessage(error, 'Your applications could not be loaded.'));
        this.pageState.set('error');
      },
    });
  }

  stageLabel(stage: ApplicationStage): string {
    return stage === 'withdrawn' ? 'Withdrawn' : stage[0].toLocaleUpperCase() + stage.slice(1);
  }
}
