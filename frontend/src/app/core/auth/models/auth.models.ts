export type UserRole = 'candidate' | 'recruiter';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  company: string | null;
  createdAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  company?: string;
}

export interface AuthSession {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user: AuthUser;
}

export interface ApiErrorResponse {
  status: number;
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: unknown;
}
