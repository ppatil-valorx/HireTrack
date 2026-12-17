import { HttpError, httpErrors } from '../core/errors.js';
import { listOfParam, oneOfParam, pageOf, sortItems, textParam } from '../core/listing.js';
import { addMinutes, formatSlot, localDateString, nowIso } from '../core/time.js';
import { checkOneOf, checkText, createValidator, parseDateOnly, parseDateTime } from '../core/validation.js';
import { BUSINESS_HOURS, INTERVIEW_DURATIONS, INTERVIEW_MODES, INTERVIEW_STATUSES } from '../domain.js';

const isWebLink = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

/** Validates date, duration, mode and location, then the time rules. Times use the server's local time zone. */
function validateSlot(input) {
  const v = createValidator();
  const start = parseDateTime(input.startAt);
  v.check('startAt', Boolean(start), 'Start time must be an ISO 8601 date-time, for example 2026-12-16T10:00:00+05:30.');
  checkOneOf(v, 'durationMinutes', input.durationMinutes, INTERVIEW_DURATIONS, { label: 'Duration (minutes)' });
  checkOneOf(v, 'mode', input.mode, INTERVIEW_MODES, { label: 'Mode' });
  if (input.mode === 'online') {
    v.check('location', isWebLink(input.location), 'Enter a valid meeting link starting with http:// or https://.');
  } else if (input.mode === 'onsite') {
    checkText(v, 'location', input.location, { label: 'Address', required: true, min: 5, max: 200 });
  }
  v.throwIfInvalid();

  const end = addMinutes(start, input.durationMinutes);
  const minutesOf = (date) => date.getHours() * 60 + date.getMinutes();
  if (start.getTime() <= Date.now()) {
    v.fail('startAt', 'The interview must be in the future.');
  } else if (start.getDay() === 0 || start.getDay() === 6) {
    v.fail('startAt', 'Interviews can only be scheduled Monday to Friday.');
  } else if (
    minutesOf(start) < BUSINESS_HOURS.startHour * 60 ||
    localDateString(end) !== localDateString(start) ||
    minutesOf(end) > BUSINESS_HOURS.endHour * 60
  ) {
    v.fail('startAt', 'Interviews must start at or after 09:00 and end by 18:00.');
  }
  v.throwIfInvalid();

  return { start, end, durationMinutes: input.durationMinutes, mode: input.mode, location: input.location.trim() };
}

export function registerInterviewRoutes(router, { db, auth, views, notify }) {
  const users = db.collection('users');
  const jobs = db.collection('jobs');
  const applications = db.collection('applications');
  const interviews = db.collection('interviews');
  const recruiterOnly = auth.requireRole('recruiter');
  const candidateOnly = auth.requireRole('candidate');

  function findClashes({ start, end, recruiterId, candidateId, ignoreId }) {
    return interviews.filter(
      (other) =>
        other.id !== ignoreId &&
        other.status !== 'cancelled' &&
        (other.recruiterId === recruiterId || other.candidateId === candidateId) &&
        Date.parse(other.startAt) < end.getTime() &&
        start.getTime() < Date.parse(other.endAt),
    );
  }

  function clashError(clashes, { recruiterId, candidateId }) {
    const list = clashes.map((other) => {
      const sameRecruiter = other.recruiterId === recruiterId;
      const sameCandidate = other.candidateId === candidateId;
      const candidate = users.get(other.candidateId);
      const job = jobs.get(other.jobId);
      const slot = formatSlot(other.startAt, other.endAt);
      return {
        interviewId: sameRecruiter ? other.id : null,
        startAt: other.startAt,
        endAt: other.endAt,
        conflictFor: sameRecruiter && sameCandidate ? 'both' : sameRecruiter ? 'recruiter' : 'candidate',
        summary: sameRecruiter
          ? `your interview with ${candidate?.name} for ${job?.title} (${slot})`
          : `another interview the candidate already has (${slot})`,
      };
    });
    const more = list.length > 1 ? ` and ${list.length - 1} more` : '';
    return httpErrors.conflict('INTERVIEW_CLASH', `This time clashes with ${list[0].summary}${more}.`, {
      details: { clashes: list },
    });
  }

  function findInterview(id) {
    const interview = interviews.get(id);
    if (!interview) throw httpErrors.notFound('Interview');
    return interview;
  }

  function ownInterview(req) {
    const interview = findInterview(req.params.id);
    if (interview.recruiterId !== req.user.id) throw httpErrors.forbidden('This interview belongs to another recruiter.');
    return interview;
  }

  function notifyCandidate(interview, title, message) {
    notify(interview.candidateId, { type: 'interview', title, message, target: { type: 'interview', id: interview.id } });
  }

  // ---------- recruiter ----------

  router.post('/applications/:id/interviews', recruiterOnly, (req, res) => {
    const application = applications.get(req.params.id);
    if (!application) throw httpErrors.notFound('Application');
    const job = jobs.get(application.jobId);
    if (job.recruiterId !== req.user.id) throw httpErrors.forbidden('This application is for another recruiter\'s job.');
    if (application.stage !== 'interview') {
      throw httpErrors.conflict(
        'NOT_IN_INTERVIEW_STAGE',
        `Move the applicant to the "interview" stage before scheduling. The application is "${application.stage}".`,
        { details: { stage: application.stage } },
      );
    }

    const slot = validateSlot(req.body ?? {});
    const people = { recruiterId: req.user.id, candidateId: application.candidateId };
    const clashes = findClashes({ ...slot, ...people });
    if (clashes.length) throw clashError(clashes, people);

    const now = nowIso();
    const interview = interviews.insert({
      applicationId: application.id,
      jobId: job.id,
      ...people,
      startAt: slot.start.toISOString(),
      endAt: slot.end.toISOString(),
      durationMinutes: slot.durationMinutes,
      mode: slot.mode,
      location: slot.location,
      status: 'scheduled',
      candidateResponse: null,
      cancelReason: null,
      createdAt: now,
      updatedAt: now,
    });
    notifyCandidate(
      interview,
      'Interview scheduled',
      `Your interview for ${job.title} at ${job.company} is on ${formatSlot(interview.startAt, interview.endAt)}.`,
    );
    res.status(201).json(views.interviewView(interview));
  });

  router.patch('/interviews/:id', recruiterOnly, (req, res) => {
    const interview = ownInterview(req);
    if (interview.status === 'cancelled') {
      throw httpErrors.conflict('INTERVIEW_CANCELLED', 'This interview was cancelled. Schedule a new one instead.');
    }
    const body = req.body ?? {};
    const slot = validateSlot({
      startAt: body.startAt ?? interview.startAt,
      durationMinutes: body.durationMinutes ?? interview.durationMinutes,
      mode: body.mode ?? interview.mode,
      location: body.location ?? interview.location,
    });
    const people = { recruiterId: interview.recruiterId, candidateId: interview.candidateId };
    const clashes = findClashes({ ...slot, ...people, ignoreId: interview.id });
    if (clashes.length) throw clashError(clashes, people);

    interviews.update(interview.id, {
      startAt: slot.start.toISOString(),
      endAt: slot.end.toISOString(),
      durationMinutes: slot.durationMinutes,
      mode: slot.mode,
      location: slot.location,
      status: 'scheduled',
      candidateResponse: null,
      updatedAt: nowIso(),
    });
    const job = jobs.get(interview.jobId);
    notifyCandidate(
      interview,
      'Interview rescheduled',
      `Your interview for ${job.title} at ${job.company} moved to ${formatSlot(interview.startAt, interview.endAt)}.`,
    );
    res.json(views.interviewView(interview));
  });

  router.post('/interviews/:id/cancel', recruiterOnly, (req, res) => {
    const interview = ownInterview(req);
    if (interview.status !== 'cancelled') {
      const v = createValidator();
      checkText(v, 'reason', req.body?.reason, { label: 'Reason', max: 300 });
      v.throwIfInvalid();
      interviews.update(interview.id, {
        status: 'cancelled',
        cancelReason: String(req.body?.reason ?? '').trim() || null,
        updatedAt: nowIso(),
      });
      const job = jobs.get(interview.jobId);
      notifyCandidate(
        interview,
        'Interview cancelled',
        `Your interview for ${job.title} on ${formatSlot(interview.startAt, interview.endAt)} was cancelled.`,
      );
    }
    res.json(views.interviewView(interview));
  });

  // ---------- candidate ----------

  router.post('/interviews/:id/respond', candidateOnly, (req, res) => {
    const interview = findInterview(req.params.id);
    if (interview.candidateId !== req.user.id) throw httpErrors.forbidden('This interview belongs to another candidate.');
    if (interview.status === 'cancelled') throw httpErrors.conflict('INTERVIEW_CANCELLED', 'This interview was cancelled.');
    if (Date.parse(interview.startAt) <= Date.now()) {
      throw httpErrors.conflict('INTERVIEW_IN_PAST', 'This interview has already started or finished.');
    }

    const body = req.body ?? {};
    const v = createValidator();
    checkOneOf(v, 'response', body.response, ['confirm', 'reschedule'], { label: 'Response' });
    checkText(v, 'note', body.note, { label: 'Note', max: 300, required: body.response === 'reschedule' });
    v.throwIfInvalid();

    interviews.update(interview.id, {
      status: body.response === 'confirm' ? 'confirmed' : 'reschedule-requested',
      candidateResponse: { response: body.response, note: String(body.note ?? '').trim() || null, at: nowIso() },
      updatedAt: nowIso(),
    });
    const job = jobs.get(interview.jobId);
    notify(interview.recruiterId, {
      type: 'interview-response',
      title: body.response === 'confirm' ? 'Interview confirmed' : 'Reschedule requested',
      message:
        body.response === 'confirm'
          ? `${req.user.name} confirmed the interview for ${job.title} on ${formatSlot(interview.startAt, interview.endAt)}.`
          : `${req.user.name} asked to reschedule the interview for ${job.title}.`,
      target: { type: 'interview', id: interview.id },
    });
    res.json(views.interviewView(interview));
  });

  // ---------- both roles ----------

  router.get('/me/interviews', auth.requireAuth, (req, res) => {
    const query = req.query;
    const when = oneOfParam(query, 'when', ['upcoming', 'past', 'all'], 'upcoming');
    const statuses = listOfParam(query, 'status', INTERVIEW_STATUSES);
    const dateParam = (name) => {
      const raw = textParam(query, name);
      if (!raw) return null;
      const date = parseDateOnly(raw);
      if (!date) throw new HttpError(400, 'INVALID_QUERY', `Query parameter "${name}" must be a date in YYYY-MM-DD format.`);
      return date;
    };
    const from = dateParam('from');
    const to = dateParam('to');
    const now = Date.now();
    const mineKey = req.user.role === 'recruiter' ? 'recruiterId' : 'candidateId';

    const mine = interviews.filter((interview) => {
      if (interview[mineKey] !== req.user.id) return false;
      if (statuses.length && !statuses.includes(interview.status)) return false;
      const ended = Date.parse(interview.endAt) <= now;
      if (when === 'upcoming' && ended) return false;
      if (when === 'past' && !ended) return false;
      const day = localDateString(new Date(interview.startAt));
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
    const sorted = sortItems(mine, query, {
      fields: { startAt: (interview) => interview.startAt },
      defaultSort: 'startAt',
      defaultOrder: when === 'past' ? 'desc' : 'asc',
    });
    res.json(pageOf(sorted, query, views.interviewView, { defaultLimit: 50, maxLimit: 200 }));
  });

  router.get('/interviews/:id', auth.requireAuth, (req, res) => {
    const interview = findInterview(req.params.id);
    if (interview.recruiterId !== req.user.id && interview.candidateId !== req.user.id) {
      throw httpErrors.forbidden('You are not part of this interview.');
    }
    res.json(views.interviewView(interview));
  });
}
