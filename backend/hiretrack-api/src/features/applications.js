import { httpErrors } from '../core/errors.js';
import {
  listOfParam,
  listParam,
  matchesSearch,
  numberParam,
  pageOf,
  sortItems,
  textParam,
} from '../core/listing.js';
import { localDateString, nowIso } from '../core/time.js';
import { checkInteger, checkOneOf, checkText, createValidator } from '../core/validation.js';
import {
  MIN_PROFILE_COMPLETENESS,
  STAGES,
  WITHDRAWABLE_STAGES,
  jobStatus,
  nextStagesFrom,
  profileCompleteness,
  stageLabel,
} from '../domain.js';
import { resumeView } from '../views.js';
import { findJobOr404, ownedJobOr403 } from './shared.js';

export function registerApplicationRoutes(router, { db, auth, views, notify }) {
  const users = db.collection('users');
  const jobs = db.collection('jobs');
  const applications = db.collection('applications');
  const interviews = db.collection('interviews');
  const notes = db.collection('notes');
  const candidateOnly = auth.requireRole('candidate');
  const recruiterOnly = auth.requireRole('recruiter');

  // ---------- views ----------

  const interviewsOf = (applicationId) =>
    interviews
      .filter((interview) => interview.applicationId === applicationId)
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .map(views.interviewView);

  function candidateView(application) {
    const job = jobs.get(application.jobId);
    return {
      id: application.id,
      stage: application.stage,
      appliedAt: application.appliedAt,
      updatedAt: application.updatedAt,
      coverNote: application.coverNote,
      resume: resumeView(application.resume),
      offerSalary: application.offerSalary,
      job: job ? views.jobSummary(job) : null,
      stageHistory: application.stageHistory.map(({ stage, at }) => ({ stage, at })),
      interviews: interviewsOf(application.id),
    };
  }

  function recruiterView(application) {
    const job = jobs.get(application.jobId);
    const profile = views.profileOf(application.candidateId);
    return {
      id: application.id,
      stage: application.stage,
      appliedAt: application.appliedAt,
      updatedAt: application.updatedAt,
      coverNote: application.coverNote,
      resume: resumeView(application.resume),
      offerSalary: application.offerSalary,
      rejectionReason: application.rejectionReason,
      job: job ? views.jobSummary(job) : null,
      candidate: profile ? views.profileView(profile) : null,
      stageHistory: application.stageHistory,
      interviews: interviewsOf(application.id),
      noteCount: notes.filter((note) => note.applicationId === application.id).length,
    };
  }

  function boardCard(application) {
    const upcoming = interviews
      .filter((i) => i.applicationId === application.id && i.status !== 'cancelled' && Date.parse(i.endAt) > Date.now())
      .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
    return {
      id: application.id,
      stage: application.stage,
      appliedAt: application.appliedAt,
      updatedAt: application.updatedAt,
      candidate: views.candidateSummary(application.candidateId),
      nextInterviewAt: upcoming?.startAt ?? null,
    };
  }

  // ---------- lookups with access checks ----------

  function findApplication(id) {
    const application = applications.get(id);
    if (!application) throw httpErrors.notFound('Application');
    return application;
  }

  function candidateApplication(req) {
    const application = findApplication(req.params.id);
    if (application.candidateId !== req.user.id) throw httpErrors.forbidden('This application belongs to another candidate.');
    return application;
  }

  function recruiterApplication(req) {
    const application = findApplication(req.params.id);
    const job = jobs.get(application.jobId);
    if (!job || job.recruiterId !== req.user.id) throw httpErrors.forbidden('This application is for another recruiter\'s job.');
    return application;
  }

  function changeStage(application, stage, { by, note = null }) {
    const at = nowIso();
    application.stageHistory.push({ stage, at, by, note });
    applications.update(application.id, { stage, updatedAt: at });
  }

  // ---------- candidate ----------

  router.post('/jobs/:id/applications', candidateOnly, (req, res) => {
    const job = findJobOr404(jobs, req.params.id);
    const existing = applications.find((a) => a.jobId === job.id && a.candidateId === req.user.id);
    if (existing) {
      throw httpErrors.conflict('ALREADY_APPLIED', 'You have already applied for this job.', {
        details: { applicationId: existing.id, stage: existing.stage },
      });
    }
    if (jobStatus(job, localDateString()).status === 'closed') {
      throw httpErrors.conflict('JOB_CLOSED', 'This job is no longer accepting applications.');
    }

    const profile = views.profileOf(req.user.id);
    const completeness = profileCompleteness(req.user, profile);
    if (completeness.percent < MIN_PROFILE_COMPLETENESS) {
      throw httpErrors.unprocessable(
        'PROFILE_INCOMPLETE',
        `Your profile is ${completeness.percent}% complete. It must be at least ${MIN_PROFILE_COMPLETENESS}% complete to apply.`,
        { details: { percent: completeness.percent, required: MIN_PROFILE_COMPLETENESS, missing: completeness.missing } },
      );
    }

    const body = req.body ?? {};
    const v = createValidator();
    checkText(v, 'coverNote', body.coverNote, { label: 'Cover note', max: 500 });
    const resume = profile.resumes.find((item) => item.id === body.resumeId);
    v.check('resumeId', Boolean(resume), 'Choose one of your uploaded resumes.');
    v.throwIfInvalid();

    const now = nowIso();
    const application = applications.insert({
      jobId: job.id,
      candidateId: req.user.id,
      coverNote: String(body.coverNote ?? '').trim(),
      resume: { id: resume.id, fileName: resume.fileName, storedName: resume.storedName, size: resume.size, uploadedAt: resume.uploadedAt },
      stage: 'applied',
      stageHistory: [{ stage: 'applied', at: now, by: 'candidate', note: null }],
      rejectionReason: null,
      offerSalary: null,
      appliedAt: now,
      updatedAt: now,
    });
    notify(job.recruiterId, {
      type: 'new-application',
      title: 'New application',
      message: `${req.user.name} applied for ${job.title}.`,
      target: { type: 'application', id: application.id },
    });
    res.status(201).json(candidateView(application));
  });

  router.get('/me/applications', candidateOnly, (req, res) => {
    const stages = listOfParam(req.query, 'stage', STAGES);
    const mine = applications.filter(
      (application) => application.candidateId === req.user.id && (!stages.length || stages.includes(application.stage)),
    );
    const sorted = sortItems(mine, req.query, {
      fields: { appliedAt: (a) => a.appliedAt, updatedAt: (a) => a.updatedAt },
      defaultSort: 'appliedAt',
      defaultOrder: 'desc',
    });
    res.json(pageOf(sorted, req.query, candidateView, { defaultLimit: 20, maxLimit: 100 }));
  });

  router.post('/applications/:id/withdraw', candidateOnly, (req, res) => {
    const application = candidateApplication(req);
    if (!WITHDRAWABLE_STAGES.includes(application.stage)) {
      throw httpErrors.conflict(
        'WITHDRAW_NOT_ALLOWED',
        application.stage === 'withdrawn'
          ? 'You have already withdrawn this application.'
          : `You can withdraw only while the application is "applied" or "screening". It is now "${application.stage}".`,
        { details: { stage: application.stage } },
      );
    }
    changeStage(application, 'withdrawn', { by: 'candidate' });
    const job = jobs.get(application.jobId);
    notify(job.recruiterId, {
      type: 'application-withdrawn',
      title: 'Application withdrawn',
      message: `${req.user.name} withdrew their application for ${job.title}.`,
      target: { type: 'application', id: application.id },
    });
    res.json(candidateView(application));
  });

  // ---------- both roles ----------

  router.get('/applications/:id', auth.requireAuth, (req, res) => {
    if (req.user.role === 'candidate') return res.json(candidateView(candidateApplication(req)));
    res.json(recruiterView(recruiterApplication(req)));
  });

  // ---------- recruiter ----------

  router.get('/jobs/:id/applications', recruiterOnly, (req, res) => {
    const job = ownedJobOr403(jobs, req.params.id, req.user);
    const query = req.query;
    const stages = listOfParam(query, 'stage', STAGES);
    const skills = listParam(query.skill).map((skill) => skill.toLowerCase());
    const minExperience = numberParam(query, 'minExperience', { min: 0, max: 60 });
    const search = textParam(query, 'q');

    const cards = applications
      .filter((application) => application.jobId === job.id)
      .map(boardCard)
      .filter(
        (card) =>
          (!stages.length || stages.includes(card.stage)) &&
          (!skills.length || skills.every((skill) => card.candidate.skills.some((own) => own.toLowerCase() === skill))) &&
          (minExperience === undefined || card.candidate.totalExperienceYears >= minExperience) &&
          matchesSearch(search, [card.candidate.name]),
      );
    const sorted = sortItems(cards, query, {
      fields: {
        appliedAt: (card) => card.appliedAt,
        updatedAt: (card) => card.updatedAt,
        name: (card) => card.candidate.name,
        experience: (card) => card.candidate.totalExperienceYears,
      },
      defaultSort: 'appliedAt',
      defaultOrder: 'asc',
    });
    res.json({
      job: { id: job.id, title: job.title, status: views.jobSummary(job).status },
      counts: views.stageCounts(job.id),
      data: sorted,
    });
  });

  router.patch('/applications/:id/stage', recruiterOnly, (req, res) => {
    const application = recruiterApplication(req);
    const body = req.body ?? {};
    const v = createValidator();
    checkOneOf(v, 'stage', body.stage, STAGES, { label: 'Stage' });
    v.throwIfInvalid();

    const allowed = nextStagesFrom(application.stage);
    if (!allowed.includes(body.stage)) {
      throw httpErrors.conflict(
        'INVALID_STAGE_TRANSITION',
        allowed.length
          ? `An application in "${application.stage}" can only move to: ${allowed.join(', ')}.`
          : `An application in "${application.stage}" is final and cannot move.`,
        { details: { from: application.stage, to: body.stage, allowed } },
      );
    }
    if (body.stage === 'rejected') {
      checkText(v, 'reason', body.reason, { label: 'Rejection reason', required: true, min: 5, max: 300 });
    }
    if (body.stage === 'offer') {
      checkInteger(v, 'offerSalary', body.offerSalary, { label: 'Offer salary', required: true, min: 1, max: 100_000_000 });
    }
    v.throwIfInvalid();

    const job = jobs.get(application.jobId);
    if (body.stage === 'rejected') {
      const reason = body.reason.trim();
      application.rejectionReason = reason;
      changeStage(application, 'rejected', { by: 'recruiter', note: reason });
      for (const interview of interviews.filter((i) => i.applicationId === application.id)) {
        if (interview.status !== 'cancelled' && Date.parse(interview.startAt) > Date.now()) {
          interviews.update(interview.id, { status: 'cancelled', cancelReason: 'Application rejected', updatedAt: nowIso() });
        }
      }
    } else if (body.stage === 'offer') {
      application.offerSalary = body.offerSalary;
      changeStage(application, 'offer', { by: 'recruiter', note: `Offer: ${body.offerSalary}` });
    } else {
      changeStage(application, body.stage, { by: 'recruiter' });
    }

    const messages = {
      rejected: `Your application for ${job.title} at ${job.company} was not selected.`,
      offer: `You received an offer for ${job.title} at ${job.company}.`,
      hired: `Congratulations! You are hired for ${job.title} at ${job.company}.`,
    };
    notify(application.candidateId, {
      type: 'stage-changed',
      title: 'Application update',
      message: messages[body.stage] ?? `Your application for ${job.title} at ${job.company} moved to ${stageLabel(body.stage)}.`,
      target: { type: 'application', id: application.id },
    });
    res.json(recruiterView(application));
  });

  // ---------- recruiter notes (private) ----------

  const noteView = (note) => {
    const author = users.get(note.authorId);
    return { id: note.id, text: note.text, createdAt: note.createdAt, author: author ? { id: author.id, name: author.name } : null };
  };

  router.get('/applications/:id/notes', recruiterOnly, (req, res) => {
    const application = recruiterApplication(req);
    const list = notes
      .filter((note) => note.applicationId === application.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(noteView);
    res.json(list);
  });

  router.post('/applications/:id/notes', recruiterOnly, (req, res) => {
    const application = recruiterApplication(req);
    const v = createValidator();
    checkText(v, 'text', req.body?.text, { label: 'Note', required: true, max: 1000 });
    v.throwIfInvalid();
    const note = notes.insert({
      applicationId: application.id,
      authorId: req.user.id,
      text: req.body.text.trim(),
      createdAt: nowIso(),
    });
    res.status(201).json(noteView(note));
  });
}
