import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuredDataDir = process.env.DATA_DIR?.trim();
export const DATA_DIR = configuredDataDir
  ? path.resolve(configuredDataDir)
  : path.join(ROOT_DIR, 'data');
export const DB_FILE = path.join(DATA_DIR, 'db.json');
export const RESUMES_DIR = configuredDataDir
  ? path.join(DATA_DIR, 'uploads', 'resumes')
  : path.join(ROOT_DIR, 'uploads', 'resumes');
export const RESUME_URL_PREFIX = '/api/files/resumes';
