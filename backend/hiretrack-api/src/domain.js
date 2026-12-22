// HireTrack business rules in one place.

export const ROLES = ['candidate', 'recruiter'];

export const JOB_TYPES = ['full-time', 'part-time', 'internship', 'contract'];

export const EXPERIENCE_LEVELS = [
  { value: 'fresher', label: 'Fresher (0-1 years)', minYears: 0, maxYears: 1 },
  { value: 'junior', label: 'Junior (1-3 years)', minYears: 1, maxYears: 3 },
  { value: 'mid', label: 'Mid-level (3-6 years)', minYears: 3, maxYears: 6 },
  { value: 'senior', label: 'Senior (6+ years)', minYears: 6, maxYears: null },
];
export const EXPERIENCE_LEVEL_VALUES = EXPERIENCE_LEVELS.map((level) => level.value);

// Applications move forward one step at a time along the pipeline.
// "rejected" can be reached from any stage that is not final. Candidates can "withdraw" early.
export const PIPELINE = ['applied', 'screening', 'interview', 'offer', 'hired'];
export const STAGES = [...PIPELINE, 'rejected', 'withdrawn'];
export const FINAL_STAGES = ['hired', 'rejected', 'withdrawn'];
export const WITHDRAWABLE_STAGES = ['applied', 'screening'];

export const INTERVIEW_DURATIONS = [30, 45, 60, 90, 120, 150, 180];
export const INTERVIEW_MODES = ['online', 'onsite'];
export const INTERVIEW_STATUSES = ['scheduled', 'confirmed', 'reschedule-requested', 'cancelled'];
export const BUSINESS_HOURS = { startHour: 9, endHour: 18 }; // Monday to Friday, server local time

export const MIN_PROFILE_COMPLETENESS = 70;
export const RESUME_MAX_BYTES = 2 * 1024 * 1024;
export const MAX_RESUMES = 5;

export function nextStagesFrom(stage) {
  if (FINAL_STAGES.includes(stage)) return [];
  const next = PIPELINE[PIPELINE.indexOf(stage) + 1];
  return next ? [next, 'rejected'] : ['rejected'];
}

/** A job is closed when the recruiter closed it or when its last date to apply has passed. */
export function jobStatus(job, today) {
  if (job.closedAt) return { status: 'closed', closedReason: 'closed-by-recruiter' };
  if (job.lastDateToApply < today) return { status: 'closed', closedReason: 'deadline-passed' };
  return { status: 'open', closedReason: null };
}

/** Five sections, 20% each. Applying needs at least 70%, so at least four sections. */
export function profileCompleteness(user, profile) {
  const sections = [
    {
      key: 'personal',
      label: 'Personal details',
      done: Boolean(user.name && profile.phone && profile.location),
      hint: 'Add your phone number and location.',
    },
    { key: 'skills', label: 'Skills', done: profile.skills.length >= 3, hint: 'Add at least 3 skills.' },
    {
      key: 'experience',
      label: 'Work experience',
      done: profile.experience.length >= 1,
      hint: 'Add at least one work experience entry.',
    },
    { key: 'education', label: 'Education', done: profile.education.length >= 1, hint: 'Add at least one education entry.' },
    { key: 'resume', label: 'Resume', done: profile.resumes.length >= 1, hint: 'Upload a resume (PDF).' },
  ];
  return {
    percent: sections.filter((section) => section.done).length * 20,
    sections: sections.map(({ key, label, done }) => ({ key, label, done })),
    missing: sections.filter((section) => !section.done).map((section) => section.hint),
  };
}

/** Sum of all experience entries in years, one decimal. Current jobs count up to today. */
export function totalExperienceYears(experience, now = new Date()) {
  const months = experience.reduce((sum, entry) => {
    const [startYear, startMonth] = entry.startDate.split('-').map(Number);
    const [endYear, endMonth] =
      entry.current || !entry.endDate ? [now.getFullYear(), now.getMonth() + 1] : entry.endDate.split('-').map(Number);
    return sum + Math.max(0, (endYear - startYear) * 12 + (endMonth - startMonth));
  }, 0);
  return Math.round((months / 12) * 10) / 10;
}

export function stageLabel(stage) {
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}
