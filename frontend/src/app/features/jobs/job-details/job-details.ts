import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, catchError, distinctUntilChanged, map, of, startWith, Subject, switchMap } from 'rxjs';
import { JobService } from '../job.service';
import { JobDetail } from '../job.models';

type JobDetailsState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; job: JobDetail };

function isJobNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }

  const response = error.error as { code?: unknown } | null;
  return response?.code === 'NOT_FOUND';
}

function getErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const response = error.error as { message?: unknown } | null;
    if (typeof response?.message === 'string') {
      return response.message;
    }
  }

  return 'Job details could not be loaded. Please try again.';
}

@Component({
  selector: 'app-job-details',
  imports: [DatePipe, RouterLink],
  templateUrl: './job-details.html',
  styleUrl: './job-details.scss',
})
export class JobDetails {
  private readonly route = inject(ActivatedRoute);
  private readonly jobService = inject(JobService);
  private readonly retryRequests = new Subject<void>();

  readonly detailState = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
      ),
      this.retryRequests.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([jobId]) => {
        if (!jobId || !/^[1-9]\d*$/.test(jobId) ) {
          return of<JobDetailsState>({ status: 'not-found' });
        }

        return this.jobService.getJobById(Number(jobId)).pipe(
          map((job): JobDetailsState => ({ status: 'loaded', job })),
          catchError((error: unknown) =>
            of<JobDetailsState>(
              isJobNotFound(error)
                ? { status: 'not-found' }
                : { status: 'error', message: getErrorMessage(error) },
            ),
          ),
          startWith<JobDetailsState>({ status: 'loading' }),
        );
      }),
    ),
    { initialValue: { status: 'loading' }  },
  );

  retry(): void {
    this.retryRequests.next();
  }

  formatSalary(job: JobDetail): string {
    const formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    });
    return `${formatter.format(job.salaryMin)} - ${formatter.format(job.salaryMax)}`;
  }

  formatJobType(type: JobDetail['type']): string {
    return type === 'full-time'
      ? 'Full-time'
      : type === 'part-time'
        ? 'Part-time'
        : type === 'internship'
          ? 'Internship'
          : 'Contract';
  }
}
