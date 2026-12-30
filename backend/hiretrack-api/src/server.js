import fs from 'node:fs';
import { createApp } from './app.js';
import { settings } from './config.js';
import { openDatabase } from './core/db.js';
import { DATA_DIR, DB_FILE, RESUMES_DIR } from './paths.js';
import { DEMO_PASSWORD, seedDatabase } from './seed/seed.js';

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(RESUMES_DIR, { recursive: true });
} catch (error) {
  console.error(`Could not initialize storage directories: ${error.message}`);
  process.exit(1);
}

if (!fs.existsSync(DB_FILE)) {
  console.log('No database file yet. Creating demo data...');
  seedDatabase();
}

let db;
try {
  db = openDatabase(DB_FILE);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const app = createApp({ db, settings });
const server = app.listen(settings.port, '0.0.0.0', () => {
  const address = server.address();
  const listenAddress = typeof address === 'object' && address ? address.address : '0.0.0.0';
  const listenPort = typeof address === 'object' && address ? address.port : settings.port;
  const base = `http://localhost:${listenPort}`;
  const { chaos } = settings;
  const chaosLine = chaos.enabled
    ? `on (${chaos.minDelayMs}-${chaos.maxDelayMs} ms delay, ${(chaos.failRate * 100).toFixed(1)}% random failures)`
    : 'off (instant responses, no random failures)';
  const users = db.collection('users').all();
  const demo = (email) => users.find((user) => user.email === email);
  const line = (user, note) => (user ? `  ${user.role.padEnd(10)} ${user.email.padEnd(26)} ${note}` : null);

  console.log(
    [
      '',
      'HireTrack mock API is running',
      `  Listening    ${listenAddress}:${listenPort}`,
      `  API          ${base}/api`,
      `  Health       ${base}/api/health`,
      `  Chaos        ${chaosLine}`,
      `  Token life   ${settings.tokenTtlMinutes} minutes`,
      `  Data         ${DB_FILE}  (stop the server, then "npm run reset" for fresh data)`,
      '',
      `Demo accounts (password for all: ${DEMO_PASSWORD})`,
      line(demo('priya@hiretrack.test'), 'recruiter at Nimbus Tech, owns job 1 with a full applicant board'),
      line(demo('aarav@hiretrack.test'), 'candidate with a complete profile and applications'),
      line(demo('diya@hiretrack.test'), 'candidate with a 40% profile (cannot apply yet)'),
      '  More accounts are listed in README.md',
      '',
    ]
      .filter((entry) => entry !== null)
      .join('\n'),
  );
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${settings.port} is already in use. Stop the other server or run: npm start -- --port=3005`);
    process.exit(1);
  }
  throw error;
});
