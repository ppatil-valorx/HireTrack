export interface ProfileExperience {
  id: string;
  company: string;
  title: string;
  startDate: string;
  endDate: string | null;
  current: boolean;
  description: string;
}

export interface ProfileEducation {
  id: string;
  institute: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear: number;
  grade: string;
}

export interface CandidateResume {
  id: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  url: string;
}

export interface ProfileCompletenessSection {
  key: string;
  label: string;
  done: boolean;
}

export interface ProfileCompleteness {
  percent: number;
  sections: ProfileCompletenessSection[];
  missing: string[];
}

export interface CandidateProfile {
  userId: number;
  name: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  skills: string[];
  experience: ProfileExperience[];
  education: ProfileEducation[];
  resumes: CandidateResume[];
  totalExperienceYears: number;
  completeness: ProfileCompleteness;
  updatedAt: string;
}

export interface ProfileExperienceUpdate {
  id?: string;
  company: string;
  title: string;
  startDate: string;
  endDate: string | null;
  current: boolean;
  description: string;
}

export interface ProfileEducationUpdate {
  id?: string;
  institute: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear: number;
  grade: string;
}

export interface CandidateProfileUpdate {
  name?: string;
  phone?: string;
  location?: string;
  headline?: string;
  skills?: string[];
  experience?: ProfileExperienceUpdate[];
  education?: ProfileEducationUpdate[];
}
