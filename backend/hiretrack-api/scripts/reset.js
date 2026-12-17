import { seedDatabase } from '../src/seed/seed.js';

const summary = seedDatabase();
console.log(
  `Fresh demo data written to data/db.json: ${summary.users} users, ${summary.jobs} jobs, ` +
    `${summary.applications} applications, ${summary.interviews} interviews.`,
);
console.log('If the server is running, restart it so it loads the new data.');
