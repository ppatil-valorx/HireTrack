import crypto from 'node:crypto';
import { httpErrors } from '../core/errors.js';

/** A list of 1-40 character skills with no repeats (case-insensitive). */
export function checkSkills(v, field, value, { min = 0, max }) {
  if (!Array.isArray(value)) return v.fail(field, 'Skills must be a list of text values.');
  if (value.some((skill) => typeof skill !== 'string' || !skill.trim() || skill.trim().length > 40)) {
    return v.fail(field, 'Each skill must be 1 to 40 characters.');
  }
  if (new Set(value.map((skill) => skill.trim().toLowerCase())).size !== value.length) {
    return v.fail(field, 'Skills must not repeat.');
  }
  if (value.length < min) return v.fail(field, `Add at least ${min} skill${min === 1 ? '' : 's'}.`);
  if (value.length > max) return v.fail(field, `Add at most ${max} skills.`);
  return true;
}

export const cleanSkills = (skills) => skills.map((skill) => skill.trim());

export function shortId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function findJobOr404(jobs, id) {
  const job = jobs.get(id);
  if (!job) throw httpErrors.notFound('Job');
  return job;
}

export function ownedJobOr403(jobs, id, user) {
  const job = findJobOr404(jobs, id);
  if (job.recruiterId !== user.id) throw httpErrors.forbidden('This job belongs to another recruiter.');
  return job;
}
