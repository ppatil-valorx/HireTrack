import { pageOf, sortItems } from '../core/listing.js';
import { nowIso } from '../core/time.js';
import { findJobOr404 } from './shared.js';

export function registerSavedJobRoutes(router, { db, auth, views }) {
  const jobs = db.collection('jobs');
  const savedJobs = db.collection('savedJobs');
  const candidateOnly = auth.requireRole('candidate');

  const savedView = (saved) => {
    const job = jobs.get(saved.jobId);
    return { jobId: saved.jobId, savedAt: saved.savedAt, job: job ? views.jobSummary(job) : null };
  };

  router.get('/me/saved-jobs', candidateOnly, (req, res) => {
    const mine = savedJobs.filter((saved) => saved.userId === req.user.id);
    const sorted = sortItems(mine, req.query, {
      fields: { savedAt: (saved) => saved.savedAt },
      defaultSort: 'savedAt',
      defaultOrder: 'desc',
    });
    res.json(pageOf(sorted, req.query, savedView, { defaultLimit: 20, maxLimit: 100 }));
  });

  // Saving twice is harmless: the same record comes back.
  router.put('/me/saved-jobs/:jobId', candidateOnly, (req, res) => {
    const job = findJobOr404(jobs, req.params.jobId);
    const existing = savedJobs.find((saved) => saved.userId === req.user.id && saved.jobId === job.id);
    const saved = existing ?? savedJobs.insert({ userId: req.user.id, jobId: job.id, savedAt: nowIso() });
    res.json(savedView(saved));
  });

  router.delete('/me/saved-jobs/:jobId', candidateOnly, (req, res) => {
    const jobId = Number(req.params.jobId);
    savedJobs.removeWhere((saved) => saved.userId === req.user.id && saved.jobId === jobId);
    res.status(204).end();
  });
}
