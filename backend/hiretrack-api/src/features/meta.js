import { numberParam, textParam } from '../core/listing.js';
import {
  BUSINESS_HOURS,
  EXPERIENCE_LEVELS,
  INTERVIEW_DURATIONS,
  INTERVIEW_MODES,
  JOB_TYPES,
  MAX_RESUMES,
  MIN_PROFILE_COMPLETENESS,
  RESUME_MAX_BYTES,
  STAGES,
} from '../domain.js';

function uniqueSorted(values) {
  const byKey = new Map();
  for (const value of values) {
    const key = value.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, value);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

export function registerMetaRoutes(router, { db }) {
  const jobs = db.collection('jobs');
  const meta = db.value('meta');

  router.get('/meta', (req, res) => {
    res.json({
      locations: uniqueSorted([...meta.locations, ...jobs.all().map((job) => job.location)]),
      jobTypes: JOB_TYPES,
      experienceLevels: EXPERIENCE_LEVELS,
      applicationStages: STAGES,
      interviewDurations: INTERVIEW_DURATIONS,
      interviewModes: INTERVIEW_MODES,
      businessHours: {
        days: 'Monday to Friday',
        start: `${String(BUSINESS_HOURS.startHour).padStart(2, '0')}:00`,
        end: `${BUSINESS_HOURS.endHour}:00`,
      },
      minProfileCompleteness: MIN_PROFILE_COMPLETENESS,
      resumeRules: { maxBytes: RESUME_MAX_BYTES, allowedTypes: ['application/pdf'], maxResumes: MAX_RESUMES },
    });
  });

  // Skill suggestions for type-ahead inputs.
  router.get('/meta/skills', (req, res) => {
    const search = textParam(req.query, 'q').toLowerCase();
    const limit = numberParam(req.query, 'limit', { min: 1, max: 200, integer: true }) ?? (search ? 10 : 200);
    const all = uniqueSorted([...meta.skills, ...jobs.all().flatMap((job) => job.skills)]);
    const matches = search
      ? all
          .filter((skill) => skill.toLowerCase().includes(search))
          .sort((a, b) => Number(!a.toLowerCase().startsWith(search)) - Number(!b.toLowerCase().startsWith(search)))
      : all;
    res.json(matches.slice(0, limit));
  });
}
