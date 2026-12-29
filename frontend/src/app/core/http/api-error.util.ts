import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorResponse } from '../auth/models/auth.models';

function hasApiMessage(value: unknown): string {
  if (typeof value !== 'object' || value === null || !('message' in value)) {
    return '';
  }

  return typeof value.message === 'string' && value.message.trim().length > 0 ? value.message.trim() : '';
}

export function getApiErrorMessage(error: unknown, fallbackMessage: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallbackMessage;
  }

  const response: unknown = error.error;
  return hasApiMessage(response) || fallbackMessage;
}
