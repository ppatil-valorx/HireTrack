import { readSettings } from './core/settings.js';

export const settings = readSettings({ port: 3000, tokenSecret: 'hiretrack-local-dev-secret' });
