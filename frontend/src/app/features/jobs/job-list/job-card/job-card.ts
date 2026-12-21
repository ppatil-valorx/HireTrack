import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { CandidateApplicationsService } from '../../../candidate/applications/services/candidate-applications.service';
import { JobSummary, JobType, ExperienceLevel } from '../../job.models';
import { getJobApplyUrl, getJobDetailsUrl } from '../../job-navigation';

const JOB_TYPE_LABELS: Record<JobType, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
};

const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  fresher: 'Fresher',
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
};

@Component({
  selector: 'app-job-card',
  imports: [RouterLink],
  templateUrl: './job-card.html',
  styleUrl: './job-card.scss',
})
export class JobCard {
  private readonly authService = inject(AuthService);
  private readonly applicationsService = inject(CandidateApplicationsService);
  private readonly router = inject(Router);

  readonly job = input.required<JobSummary>();
  readonly returnUrl = input('/jobs');
  readonly canShowApplyAction = computed(() => {
    const currentUser = this.authService.currentUser();
    return currentUser === null || currentUser.role === 'candidate';
  });
  readonly hasApplied = computed(() => this.applicationsService.hasApplied(this.job().id));
  readonly applicationId = computed(
    () => this.applicationsService.getApplicationForJob(this.job().id)?.id ?? null,
  );

  readonly salaryRange = computed(() => {
    const formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    });
    const currentJob = this.job();
    return `${formatter.format(currentJob.salaryMin)} - ${formatter.format(currentJob.salaryMax)}`;
  });

  readonly postedDate = computed(() => {
    const postedAt = Date.parse(this.job().postedAt);

    const elapsedDays = Math.floor((Date.now() - postedAt) / 86_400_000);
    if (elapsedDays < 30) {
      return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
        -Math.max(elapsedDays, 0),
        'day',
      );
    }

    const elapsedMonths = Math.floor(elapsedDays / 30);
    if (elapsedMonths < 12) {
      return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-elapsedMonths, 'month');
    }

    return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
      -Math.floor(elapsedDays / 365),
      'year',
    );
  });

  getJobTypeLabel(type: JobType): string {
    return JOB_TYPE_LABELS[type];
  }

  getExperienceLabel(level: ExperienceLevel): string {
    return EXPERIENCE_LABELS[level];
  }

  applyForJob(): void {
    const currentUser = this.authService.currentUser();
    const jobId = this.job().id;

    if (!currentUser) {
      void this.router.navigate(['/login'], {
        queryParams: {
          returnUrl: getJobDetailsUrl(this.router, jobId, this.returnUrl()),
        },
      });
      return;
    }

    if (currentUser.role === 'candidate') {
      void this.router.navigateByUrl(getJobApplyUrl(this.router, jobId, this.returnUrl()));
    }
  }
}
