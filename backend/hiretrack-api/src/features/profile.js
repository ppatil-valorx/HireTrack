import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { HttpError, httpErrors } from '../core/errors.js';
import { localDateString, nowIso } from '../core/time.js';
import {
  checkBoolean,
  checkInteger,
  checkText,
  createValidator,
  isBlank,
  parseMonthOrDate,
} from '../core/validation.js';
import { MAX_RESUMES, RESUME_MAX_BYTES } from '../domain.js';
import { RESUMES_DIR } from '../paths.js';
import { resumeView } from '../views.js';
import { checkSkills, cleanSkills, shortId } from './shared.js';

const ENTRY_ID = /^(exp|edu)-[a-z0-9]{4,20}$/;

function validateExperience(v, list) {
  if (!Array.isArray(list)) return v.fail('experience', 'Work experience must be a list.') || [];
  if (list.length > 20) return v.fail('experience', 'Add at most 20 work experience entries.') || [];
  const today = localDateString();

  return list.map((entry, index) => {
    const field = (name) => `experience[${index}].${name}`;
    if (!entry || typeof entry !== 'object') return v.fail(`experience[${index}]`, 'Each entry must be an object.');
    checkText(v, field('company'), entry.company, { label: 'Company', required: true, max: 80 });
    checkText(v, field('title'), entry.title, { label: 'Job title', required: true, max: 80 });
    checkText(v, field('description'), entry.description, { label: 'Description', max: 1000 });
    checkBoolean(v, field('current'), entry.current, { label: 'Currently working here' });

    const current = entry.current === true;
    const start = parseMonthOrDate(entry.startDate);
    if (!start) v.fail(field('startDate'), 'Start date is required (YYYY-MM-DD or YYYY-MM).');
    else if (start > today) v.fail(field('startDate'), 'Start date cannot be in the future.');

    let end = null;
    if (current) {
      if (!isBlank(entry.endDate)) v.fail(field('endDate'), 'Leave the end date empty for a job you currently work at.');
    } else {
      end = parseMonthOrDate(entry.endDate);
      if (!end) v.fail(field('endDate'), 'End date is required unless you currently work here (YYYY-MM-DD or YYYY-MM).');
      else if (end > today) v.fail(field('endDate'), 'End date cannot be in the future.');
      else if (start && end < start) v.fail(field('endDate'), 'End date cannot be before the start date.');
    }

    return {
      id: ENTRY_ID.test(entry.id ?? '') ? entry.id : shortId('exp'),
      company: String(entry.company ?? '').trim(),
      title: String(entry.title ?? '').trim(),
      startDate: start,
      endDate: end,
      current,
      description: String(entry.description ?? '').trim(),
    };
  });
}

function validateEducation(v, list) {
  if (!Array.isArray(list)) return v.fail('education', 'Education must be a list.') || [];
  if (list.length > 10) return v.fail('education', 'Add at most 10 education entries.') || [];
  const thisYear = new Date().getFullYear();

  return list.map((entry, index) => {
    const field = (name) => `education[${index}].${name}`;
    if (!entry || typeof entry !== 'object') return v.fail(`education[${index}]`, 'Each entry must be an object.');
    checkText(v, field('institute'), entry.institute, { label: 'Institute', required: true, max: 100 });
    checkText(v, field('degree'), entry.degree, { label: 'Degree', required: true, max: 80 });
    checkText(v, field('fieldOfStudy'), entry.fieldOfStudy, { label: 'Field of study', max: 80 });
    checkText(v, field('grade'), entry.grade, { label: 'Grade', max: 20 });
    checkInteger(v, field('startYear'), entry.startYear, { label: 'Start year', required: true, min: 1950, max: thisYear });
    checkInteger(v, field('endYear'), entry.endYear, { label: 'End year', required: true, min: 1950, max: thisYear + 6 });
    if (!v.has(field('startYear')) && !v.has(field('endYear')) && entry.endYear < entry.startYear) {
      v.fail(field('endYear'), 'End year cannot be before the start year.');
    }
    return {
      id: ENTRY_ID.test(entry.id ?? '') ? entry.id : shortId('edu'),
      institute: String(entry.institute ?? '').trim(),
      degree: String(entry.degree ?? '').trim(),
      fieldOfStudy: String(entry.fieldOfStudy ?? '').trim(),
      startYear: entry.startYear,
      endYear: entry.endYear,
      grade: String(entry.grade ?? '').trim(),
    };
  });
}

/** Only the fields present in the request change (PATCH). */
function validateProfileChanges(body, current) {
  const v = createValidator();
  const changes = {};

  if (body.name !== undefined) {
    checkText(v, 'name', body.name, { label: 'Name', required: true, min: 2, max: 60 });
    changes.name = String(body.name ?? '').trim();
  }
  if (body.phone !== undefined) {
    const phone = String(body.phone ?? '').trim();
    v.check('phone', phone === '' || /^\d{10}$/.test(phone), 'Phone must be a 10-digit number.');
    changes.phone = phone;
  }
  if (body.location !== undefined) {
    checkText(v, 'location', body.location, { label: 'Location', max: 60 });
    changes.location = String(body.location ?? '').trim();
  }
  if (body.headline !== undefined) {
    checkText(v, 'headline', body.headline, { label: 'Headline', max: 120 });
    changes.headline = String(body.headline ?? '').trim();
  }
  if (body.skills !== undefined) {
    if (checkSkills(v, 'skills', body.skills, { max: 30 })) changes.skills = cleanSkills(body.skills);
  }
  if (body.experience !== undefined) changes.experience = validateExperience(v, body.experience);
  if (body.education !== undefined) changes.education = validateEducation(v, body.education);

  v.throwIfInvalid();
  return { ...current, ...changes };
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: RESUME_MAX_BYTES, files: 1, fields: 10 } });

function receiveResume(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new HttpError(413, 'FILE_TOO_LARGE', 'The resume must be 2 MB or smaller.'));
    }
    if (error instanceof multer.MulterError) {
      return next(new HttpError(400, 'UPLOAD_ERROR', `Upload failed (${error.code}). Send one PDF in a form-data field named "file".`));
    }
    next(error);
  });
}

function cleanFileName(name) {
  const base = path.basename(String(name || 'resume.pdf')).replace(/[^\w.\- ()]/g, '_');
  return base.length > 100 ? `${base.slice(0, 96)}.pdf` : base;
}

export function registerProfileRoutes(router, { db, auth, views }) {
  const users = db.collection('users');
  const profiles = db.collection('profiles');
  const applications = db.collection('applications');
  const candidateOnly = auth.requireRole('candidate');

  function myProfile(user) {
    return (
      views.profileOf(user.id) ??
      profiles.insert({
        userId: user.id,
        phone: '',
        location: '',
        headline: '',
        skills: [],
        experience: [],
        education: [],
        resumes: [],
        updatedAt: nowIso(),
      })
    );
  }

  router.get('/me/profile', candidateOnly, (req, res) => {
    res.json(views.profileView(myProfile(req.user)));
  });

  router.patch('/me/profile', candidateOnly, (req, res) => {
    const profile = myProfile(req.user);
    const next = validateProfileChanges(req.body ?? {}, {
      name: req.user.name,
      phone: profile.phone,
      location: profile.location,
      headline: profile.headline,
      skills: profile.skills,
      experience: profile.experience,
      education: profile.education,
    });
    users.update(req.user.id, { name: next.name });
    profiles.update(profile.id, {
      phone: next.phone,
      location: next.location,
      headline: next.headline,
      skills: next.skills,
      experience: next.experience,
      education: next.education,
      updatedAt: nowIso(),
    });
    res.json(views.profileView(profile));
  });

  router.post('/me/profile/resumes', candidateOnly, receiveResume, (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(400, 'FILE_REQUIRED', 'Attach a PDF in a form-data field named "file".');
    if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new HttpError(415, 'UNSUPPORTED_FILE_TYPE', 'Only PDF files are allowed.');
    }
    const profile = myProfile(req.user);
    if (profile.resumes.length >= MAX_RESUMES) {
      throw httpErrors.conflict('RESUME_LIMIT_REACHED', `You can keep up to ${MAX_RESUMES} resumes. Delete one first.`);
    }

    const storedName = `${crypto.randomUUID()}.pdf`;
    fs.mkdirSync(RESUMES_DIR, { recursive: true });
    fs.writeFileSync(path.join(RESUMES_DIR, storedName), file.buffer);
    const resume = {
      id: `res-${crypto.randomBytes(4).toString('hex')}`,
      fileName: cleanFileName(file.originalname),
      storedName,
      size: file.size,
      uploadedAt: nowIso(),
    };
    profile.resumes.push(resume);
    profiles.update(profile.id, { updatedAt: nowIso() });
    res.status(201).json(resumeView(resume));
  });

  router.delete('/me/profile/resumes/:resumeId', candidateOnly, (req, res) => {
    const profile = myProfile(req.user);
    const index = profile.resumes.findIndex((resume) => resume.id === req.params.resumeId);
    if (index === -1) throw httpErrors.notFound('Resume');
    const [resume] = profile.resumes.splice(index, 1);
    profiles.update(profile.id, { updatedAt: nowIso() });
    // Applications keep their own copy of the resume link, so the file stays while one uses it.
    const inUse = applications.some((application) => application.resume?.storedName === resume.storedName);
    if (!inUse) fs.rmSync(path.join(RESUMES_DIR, resume.storedName), { force: true });
    res.status(204).end();
  });
}
