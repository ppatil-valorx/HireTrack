import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { JobSummary, JobType } from '../../job.models';

const JOB_TYPE_LABELS: Record<JobType, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
};

const EXPERIENCE_LABELS = {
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
  readonly job = input.required<JobSummary>();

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

  getExperienceLabel(type: keyof typeof EXPERIENCE_LABELS): string {
    return EXPERIENCE_LABELS[type];
  }
}
