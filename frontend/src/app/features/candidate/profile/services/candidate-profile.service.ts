import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CandidateProfile,
  CandidateProfileUpdate,
  CandidateResume,
} from '../models/candidate-profile.models';

@Injectable({
  providedIn: 'root',
})
export class CandidateProfileService {
  private readonly http = inject(HttpClient);
  private readonly profileState = signal<CandidateProfile | null>(null);

  readonly profile = this.profileState.asReadonly();
  readonly completenessPercent = computed(
    () => this.profileState()?.completeness.percent ?? 0,
  );

  loadProfile(): Observable<CandidateProfile> {
    return this.http
      .get<CandidateProfile>(`${environment.apiBaseUrl}/me/profile`)
      .pipe(tap((profile) => this.profileState.set(profile)));
  }

  getResumeUrl(resume: CandidateResume): string {
    return new URL(resume.url, environment.apiBaseUrl).toString();
  }

  updateProfile(changes: CandidateProfileUpdate): Observable<CandidateProfile> {
    return this.http
      .patch<CandidateProfile>(`${environment.apiBaseUrl}/me/profile`, changes)
      .pipe(tap((profile) => this.profileState.set(profile)));
  }

  uploadResume(file: File): Observable<CandidateResume> {
    const body = new FormData();
    body.append('file', file, file.name);

    return this.http
      .post<CandidateResume>(`${environment.apiBaseUrl}/me/profile/resumes`, body)
      .pipe(
        tap((resume) => {
          this.profileState.update((profile) =>
            profile
              ? {
                  ...profile,
                  resumes: [...profile.resumes, resume],
                  updatedAt: resume.uploadedAt,
                }
              : profile,
          );
        }),
      );
  }

  deleteResume(resumeId: string): Observable<void> {
    return this.http
      .delete<void>(`${environment.apiBaseUrl}/me/profile/resumes/${encodeURIComponent(resumeId)}`)
      .pipe(
        tap(() => {
          this.profileState.update((profile) =>
            profile
              ? {
                  ...profile,
                  resumes: profile.resumes.filter((resume) => resume.id !== resumeId),
                }
              : profile,
          );
        }),
      );
  }
}
