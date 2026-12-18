import { HttpContextToken } from '@angular/common/http';

export const SUPPRESS_GLOBAL_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
export const SUPPRESS_AUTH_REDIRECT = new HttpContextToken<boolean>(() => false);
