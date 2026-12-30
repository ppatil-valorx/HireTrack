import fs from 'node:fs';
import { DB_FILE, RESUMES_DIR } from '../src/paths.js';
import { seedDatabase } from '../src/seed/seed.js';

fs.rmSync(RESUMES_DIR, { recursive: true, force: true });
const summary = seedDatabase();
console.log(
  `Fresh demo data written to ${DB_FILE}: ${summary.users} users, ${summary.jobs} jobs, ` +
    `${summary.applications} applications, ${summary.interviews} interviews.`,
);
console.log('If the server is running, restart it so it loads the new data.');
