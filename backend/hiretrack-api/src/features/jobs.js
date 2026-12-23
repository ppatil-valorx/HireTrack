import { httpErrors } from '../core/errors.js';
import {
  listOfParam,
  listParam,
  matchesSearch,
  numberParam,
  oneOfParam,
  pageOf,
  sortItems,
  textParam,
} from '../core/listing.js';
import { localDateString, nowIso } from '../core/time.js';
import { checkInteger, checkOneOf, checkText, createValidator, parseDateOnly } from '../core/validation.js';
import { EXPERIENCE_LEVEL_VALUES, JOB_TYPES, jobStatus } from '../domain.js';
import { checkSkills, cleanSkills, findJobOr404, ownedJobOr403 } from './shared.js';

const EDITABLE_FIELDS = [
  'title',
  'description',
  'location',
  'type',
  'experienceLevel',
  'salaryMin',
  'salaryMax',
  'skills',
  'lastDateToApply',
];

const pickFields = (source) =>
  Object.fromEntries(EDITABLE_FIELDS.filter((field) => source[field] !== undefined).map((field) => [field, source[field]]));

function validateJob(input, previous) {
  const v = createValidator();
  checkText(v, 'title', input.title, { label: 'Title', required: true, min: 3, max: 100 });
  checkText(v, 'description', input.description, { label: 'Description', required: true, min: 30, max: 5000 });
  checkText(v, 'location', input.location, { label: 'Location', required: true, min: 2, max: 60 });
  checkOneOf(v, 'type', input.type, JOB_TYPES, { label: 'Job type' });
  checkOneOf(v, 'experienceLevel', input.experienceLevel, EXPERIENCE_LEVEL_VALUES, { label: 'Experience level' });
  checkInteger(v, 'salaryMin', input.salaryMin, { label: 'Minimum salary', required: true, min: 0, max: 100_000_000 });
  checkInteger(v, 'salaryMax', input.salaryMax, { label: 'Maximum salary', required: true, min: 0, max: 100_000_000 });
  if (!v.has('salaryMin') && !v.has('salaryMax') && input.salaryMin >= input.salaryMax) {
    v.fail('salaryMax', 'Maximum salary must be greater than minimum salary.');
  }
  checkSkills(v, 'skills', input.skills, { min: 1, max: 15 });

  const lastDate = parseDateOnly(input.lastDateToApply);
  const dateChanged = !previous || previous.lastDateToApply !== input.lastDateToApply;
  if (!lastDate) v.fail('lastDateToApply', 'Last date to apply must be a date in YYYY-MM-DD format.');
  else if (dateChanged && lastDate < localDateString()) v.fail('lastDateToApply', 'Last date to apply cannot be in the past.');
  v.throwIfInvalid();

  return {
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    type: input.type,
    experienceLevel: input.experienceLevel,
    salaryMin: input.salaryMin,
    salaryMax: input.salaryMax,
    skills: cleanSkills(input.skills),
    lastDateToApply: lastDate,
  };
}

export function registerJobRoutes(router, { db, auth, views }) {
  const jobs = db.collection('jobs');
  const applications = db.collection('applications');
  const interviews = db.collection('interviews');
  const notes = db.collection('notes');
  const notifications = db.collection('notifications');
  const savedJobs = db.collection('savedJobs');
  const recruiterOnly = auth.requireRole('recruiter');

  // ---------- public ----------

  router.get('/jobs', (req, res) => {
    const query = req.query;
    const today = localDateString();
    const status = oneOfParam(query, 'status', ['open', 'closed', 'all'], 'open');
    const locations = listParam(query.location).map((value) => value.toLowerCase());
    const types = listOfParam(query, 'type', JOB_TYPES);
    const levels = listOfParam(query, 'experienceLevel', EXPERIENCE_LEVEL_VALUES);
    const skills = listParam(query.skill).map((value) => value.toLowerCase());
    const salaryMin = numberParam(query, 'salaryMin', { min: 0 });
    const salaryMax = numberParam(query, 'salaryMax', { min: 0 });
    const search = textParam(query, 'q');

    const matches = jobs.filter((job) => {
      if (status !== 'all' && jobStatus(job, today).status !== status) return false;
      if (locations.length && !locations.includes(job.location.toLowerCase())) return false;
      if (types.length && !types.includes(job.type)) return false;
      if (levels.length && !levels.includes(job.experienceLevel)) return false;
      // A job matches a salary filter when its range overlaps the filter range.
      if (salaryMin !== undefined && job.salaryMax < salaryMin) return false;
      if (salaryMax !== undefined && job.salaryMin > salaryMax) return false;
      if (skills.length && !skills.every((skill) => job.skills.some((own) => own.toLowerCase() === skill))) return false;
      return matchesSearch(search, [job.title, job.company, job.location, ...job.skills]);
    });

    const sorted = sortItems(matches, query, {
      fields: {
        postedAt: (job) => job.postedAt,
        salary: (job) => job.salaryMax,
        title: (job) => job.title,
        lastDateToApply: (job) => job.lastDateToApply,
      },
      defaultSort: 'postedAt',
      defaultOrder: 'desc',
    });
    res.json(pageOf(sorted, query, views.jobSummary, { defaultLimit: 10, maxLimit: 50 }));
  });

  router.get('/jobs/:id', (req, res) => {
    res.json(views.jobDetail(findJobOr404(jobs, req.params.id)));
  });

  // ---------- recruiter ----------

  router.get('/me/jobs', recruiterOnly, (req, res) => {
    const query = req.query;
    const today = localDateString();
    const status = oneOfParam(query, 'status', ['open', 'closed', 'all'], 'all');
    const search = textParam(query, 'q');
    const mine = jobs.filter(
      (job) =>
        job.recruiterId === req.user.id &&
        (status === 'all' || jobStatus(job, today).status === status) &&
        matchesSearch(search, [job.title, job.location, ...job.skills]),
    );
    const sorted = sortItems(mine, query, {
      fields: {
        postedAt: (job) => job.postedAt,
        title: (job) => job.title,
        lastDateToApply: (job) => job.lastDateToApply,
        applicants: (job) => views.stageCounts(job.id).total,
      },
      defaultSort: 'postedAt',
      defaultOrder: 'desc',
    });
    res.json(pageOf(sorted, query, views.recruiterJobView, { defaultLimit: 10, maxLimit: 50 }));
  });

  router.post('/jobs', recruiterOnly, (req, res) => {
    const fields = validateJob(pickFields(req.body ?? {}));
    const now = nowIso();
    const job = jobs.insert({
      ...fields,
      company: req.user.company,
      recruiterId: req.user.id,
      postedAt: now,
      updatedAt: now,
      closedAt: null,
    });
    res.status(201).json(views.recruiterJobView(job));
  });

  router.patch('/jobs/:id', recruiterOnly, (req, res) => {
    const job = ownedJobOr403(jobs, req.params.id, req.user);
    const fields = validateJob({ ...pickFields(job), ...pickFields(req.body ?? {}) }, job);
    jobs.update(job.id, { ...fields, updatedAt: nowIso() });
    res.json(views.recruiterJobView(job));
  });

  router.post('/jobs/:id/close', recruiterOnly, (req, res) => {
    const job = ownedJobOr403(jobs, req.params.id, req.user);
    if (!job.closedAt) jobs.update(job.id, { closedAt: nowIso(), updatedAt: nowIso() });
    res.json(views.recruiterJobView(job));
  });

  router.post('/jobs/:id/reopen', recruiterOnly, (req, res) => {
    const job = ownedJobOr403(jobs, req.params.id, req.user);
    if (job.lastDateToApply < localDateString()) {
      throw httpErrors.conflict(
        'DEADLINE_PASSED',
        'The last date to apply has passed. Change the last date to apply to reopen this job.',
        { details: { lastDateToApply: job.lastDateToApply } },
      );
    }
    if (job.closedAt) jobs.update(job.id, { closedAt: null, updatedAt: nowIso() });
    res.json(views.recruiterJobView(job));
  });

  router.delete('/jobs/:id', recruiterOnly, (req, res) => {
    const job = ownedJobOr403(jobs, req.params.id, req.user);
    const applicationIds = new Set(applications.filter((application) => application.jobId === job.id).map((application) => application.id));
    const interviewIds = new Set(interviews.filter((interview) => interview.jobId === job.id || applicationIds.has(interview.applicationId)).map((interview) => interview.id));
    db.transaction(() => {
      interviews.removeWhere((interview) => interviewIds.has(interview.id));
      notes.removeWhere((note) => applicationIds.has(note.applicationId));
      applications.removeWhere((application) => applicationIds.has(application.id));
      notifications.removeWhere((notification) =>
        (notification.target?.type === 'application' && applicationIds.has(notification.target.id)) ||
        (notification.target?.type === 'interview' && interviewIds.has(notification.target.id)),
      );
      jobs.remove(job.id);
      savedJobs.removeWhere((saved) => saved.jobId === job.id);
    });
    res.status(204).end();
  });
}
