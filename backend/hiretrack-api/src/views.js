// Shapes stored records into API responses. Internal fields (password hashes,
// stored file names) never leave the server.
import { localDateString } from './core/time.js';
import { STAGES, jobStatus, profileCompleteness, totalExperienceYears } from './domain.js';
import { RESUME_URL_PREFIX } from './paths.js';

export function userView(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    company: user.company ?? null,
    createdAt: user.createdAt,
  };
}

const shorten = (text, max) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}...`);

export function resumeView(resume) {
  if (!resume) return null;
  return {
    id: resume.id,
    fileName: resume.fileName,
    size: resume.size,
    uploadedAt: resume.uploadedAt,
    url: `${RESUME_URL_PREFIX}/${resume.storedName}`,
  };
}

export function createViews(db) {
  const users = db.collection('users');
  const profiles = db.collection('profiles');
  const applications = db.collection('applications');
  const jobs = db.collection('jobs');

  function jobSummary(job) {
    const { status, closedReason } = jobStatus(job, localDateString());
    return {
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      type: job.type,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      skills: job.skills,
      shortDescription: shorten(job.description.split('\n')[0], 160),
      postedAt: job.postedAt,
      lastDateToApply: job.lastDateToApply,
      status,
      closedReason,
    };
  }

  function jobDetail(job) {
    const recruiter = users.get(job.recruiterId);
    return {
      ...jobSummary(job),
      description: job.description,
      recruiter: recruiter ? { id: recruiter.id, name: recruiter.name } : null,
      updatedAt: job.updatedAt,
    };
  }

  function stageCounts(jobId) {
    const counts = Object.fromEntries(STAGES.map((stage) => [stage, 0]));
    let total = 0;
    for (const application of applications.all()) {
      if (application.jobId === jobId) {
        counts[application.stage] += 1;
        total += 1;
      }
    }
    return { ...counts, total };
  }

  function recruiterJobView(job) {
    return { ...jobDetail(job), applicantCounts: stageCounts(job.id) };
  }

  function profileOf(userId) {
    return profiles.find((profile) => profile.userId === userId);
  }

  function profileView(profile) {
    const user = users.get(profile.userId);
    return {
      userId: profile.userId,
      name: user.name,
      email: user.email,
      phone: profile.phone,
      location: profile.location,
      headline: profile.headline,
      skills: profile.skills,
      experience: profile.experience,
      education: profile.education,
      resumes: profile.resumes.map(resumeView),
      totalExperienceYears: totalExperienceYears(profile.experience),
      completeness: profileCompleteness(user, profile),
      updatedAt: profile.updatedAt,
    };
  }

  /** Short candidate card used on the applicant board. */
  function candidateSummary(userId) {
    const user = users.get(userId);
    const profile = profileOf(userId);
    if (!user || !profile) return null;
    return {
      id: user.id,
      name: user.name,
      headline: profile.headline,
      location: profile.location,
      skills: profile.skills,
      totalExperienceYears: totalExperienceYears(profile.experience),
    };
  }

  function interviewView(interview) {
    const job = jobs.get(interview.jobId);
    const candidate = users.get(interview.candidateId);
    const recruiter = users.get(interview.recruiterId);
    return {
      id: interview.id,
      applicationId: interview.applicationId,
      startAt: interview.startAt,
      endAt: interview.endAt,
      durationMinutes: interview.durationMinutes,
      mode: interview.mode,
      location: interview.location,
      status: interview.status,
      candidateResponse: interview.candidateResponse,
      cancelReason: interview.cancelReason,
      job: job ? { id: job.id, title: job.title, company: job.company } : null,
      candidate: candidate ? { id: candidate.id, name: candidate.name } : null,
      recruiter: recruiter ? { id: recruiter.id, name: recruiter.name } : null,
      createdAt: interview.createdAt,
      updatedAt: interview.updatedAt,
    };
  }

  return {
    jobSummary,
    jobDetail,
    recruiterJobView,
    stageCounts,
    profileOf,
    profileView,
    candidateSummary,
    interviewView,
  };
}
