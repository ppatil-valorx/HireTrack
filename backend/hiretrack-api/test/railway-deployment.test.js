import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const originalDataDir = process.env.DATA_DIR;
delete process.env.DATA_DIR;
const localPaths = await import('../src/paths.js?local-path-check');
const configuredDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiretrack-paths-'));
process.env.DATA_DIR = configuredDataDir;
const paths = await import('../src/paths.js');
const { readSettings } = await import('../src/core/settings.js');
const { seedDatabase } = await import('../src/seed/seed.js');

after(() => {
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
  fs.rmSync(configuredDataDir, { recursive: true, force: true });
});

test('uses existing local paths by default and DATA_DIR for database and resumes', () => {
  assert.equal(localPaths.DATA_DIR, path.join(localPaths.ROOT_DIR, 'data'));
  assert.equal(localPaths.DB_FILE, path.join(localPaths.ROOT_DIR, 'data', 'db.json'));
  assert.equal(
    localPaths.RESUMES_DIR,
    path.join(localPaths.ROOT_DIR, 'uploads', 'resumes'),
  );
  assert.equal(paths.DATA_DIR, configuredDataDir);
  assert.equal(paths.DB_FILE, path.join(configuredDataDir, 'db.json'));
  assert.equal(
    paths.RESUMES_DIR,
    path.join(configuredDataDir, 'uploads', 'resumes'),
  );
});

test('uses local secret and origins in development and requires production configuration', () => {
  const local = readSettings({ port: 3000, tokenSecret: 'local-secret', env: {} });
  assert.equal(local.tokenSecret, 'local-secret');
  assert.deepEqual(local.corsOrigins, ['http://localhost:4200', 'http://127.0.0.1:4200']);

  assert.throws(
    () =>
      readSettings({
        port: 3000,
        tokenSecret: 'hiretrack-local-dev-secret',
        env: { NODE_ENV: 'production', CORS_ORIGINS: 'https://hiretrack.example' },
      }),
    /TOKEN_SECRET/,
  );
  assert.throws(
    () =>
      readSettings({
        port: 3000,
        tokenSecret: 'local-secret',
        env: { NODE_ENV: 'production', TOKEN_SECRET: 'short', CORS_ORIGINS: 'https://hiretrack.example' },
      }),
    /TOKEN_SECRET/,
  );

  const production = readSettings({
    port: 3000,
    tokenSecret: 'local-secret',
    env: {
      NODE_ENV: 'production',
      TOKEN_SECRET: 'a-valid-production-secret-with-32-chars',
      CORS_ORIGINS: 'https://hiretrack.example, http://localhost:4200',
    },
  });
  assert.deepEqual(production.corsOrigins, ['https://hiretrack.example', 'http://localhost:4200']);
  assert.throws(
    () =>
      readSettings({
        port: 3000,
        tokenSecret: 'local-secret',
        env: { CORS_ORIGINS: '*' },
      }),
    /valid CORS origin|wildcard/,
  );
  assert.throws(
    () =>
      readSettings({
        port: 3000,
        tokenSecret: 'local-secret',
        env: { NODE_ENV: 'production', TOKEN_SECRET: 'a-valid-production-secret-with-32-chars' },
      }),
    /CORS_ORIGINS/,
  );
});

test('first-start seeding preserves existing uploaded resumes', () => {
  fs.mkdirSync(paths.RESUMES_DIR, { recursive: true });
  const uploadedResume = path.join(paths.RESUMES_DIR, 'existing-upload.pdf');
  fs.writeFileSync(uploadedResume, '%PDF-existing upload');

  const summary = seedDatabase();

  assert.ok(summary.users > 0);
  assert.ok(fs.existsSync(paths.DB_FILE));
  assert.equal(fs.readFileSync(uploadedResume, 'utf8'), '%PDF-existing upload');
});

function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (!address || typeof address === 'string') {
        probe.close();
        reject(new Error('Could not determine an available test port.'));
        return;
      }
      probe.close((error) => (error ? reject(error) : resolve(address.port)));
    });
  });
}

async function startServer(dataDir) {
  const port = await getAvailablePort();
  const child = spawn(process.execPath, ['src/server.js', '--chaos=off'], {
    cwd: backendRoot,
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      PORT: String(port),
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:4200,https://hiretrack-qa.example',
      TOKEN_SECRET: 'test-only-secret-for-railway-deployment-tests',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => (output += chunk));
  child.stderr.setEncoding('utf8').on('data', (chunk) => (output += chunk));

  const baseUrl = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`API server exited before becoming ready:\n${output}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return { child, baseUrl, output: () => output };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  child.kill();
  throw new Error(`API server did not become ready:\n${output}`);
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
}

test('Railway-style startup preserves data, applies CORS, and reports storage health', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiretrack-railway-'));
  const resumesDir = path.join(dataDir, 'uploads', 'resumes');
  fs.mkdirSync(resumesDir, { recursive: true });

  const database = {
    meta: { locations: ['QA marker'], skills: ['QA skill'] },
    users: [],
    profiles: [],
    jobs: [],
    applications: [],
    interviews: [],
    notes: [],
    savedJobs: [],
    notifications: [],
    _sequences: {},
  };
  const dbFile = path.join(dataDir, 'db.json');
  fs.writeFileSync(dbFile, JSON.stringify(database, null, 2));
  const originalDatabase = fs.readFileSync(dbFile, 'utf8');
  fs.writeFileSync(path.join(resumesDir, 'qa-resume.pdf'), '%PDF-QA resume');
  const outsideFile = path.join(dataDir, 'outside.txt');
  fs.writeFileSync(outsideFile, 'must not be served');

  let server;
  try {
    server = await startServer(dataDir);
    assert.match(server.output(), /Listening\s+0\.0\.0\.0:\d+/);

    const health = await fetch(`${server.baseUrl}/api/health`, {
      headers: { Origin: 'https://hiretrack-qa.example' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('access-control-allow-origin'), 'https://hiretrack-qa.example');
    assert.equal(health.headers.get('access-control-allow-credentials'), 'true');
    assert.deepEqual(Object.keys(await health.json()).sort(), ['status', 'time']);

    const noOrigin = await fetch(`${server.baseUrl}/api/health`);
    assert.equal(noOrigin.status, 200);
    assert.equal(noOrigin.headers.get('access-control-allow-origin'), null);

    const denied = await fetch(`${server.baseUrl}/api/health`, {
      headers: { Origin: 'https://unapproved.example' },
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, 'CORS_ORIGIN_DENIED');

    const preflight = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://hiretrack-qa.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://hiretrack-qa.example');
    assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /authorization/i);

    const meta = await fetch(`${server.baseUrl}/api/meta`);
    assert.deepEqual((await meta.json()).locations, ['QA marker']);
    const jobs = await fetch(`${server.baseUrl}/api/jobs`);
    assert.deepEqual(Object.keys(await jobs.json()).sort(), ['data', 'meta']);

    // Resume links remain public by contract; no Authorization header is sent here.
    const resume = await fetch(`${server.baseUrl}/api/files/resumes/qa-resume.pdf`);
    assert.equal(resume.status, 200);
    assert.equal(await resume.text(), '%PDF-QA resume');

    const traversal = await fetch(
      `${server.baseUrl}/api/files/resumes/..%2F..%2Foutside.txt`,
    );
    assert.ok(traversal.status >= 400);
    assert.notEqual(await traversal.text(), 'must not be served');
    assert.equal(fs.readFileSync(dbFile, 'utf8'), originalDatabase);

    await stopServer(server.child);
    server = await startServer(dataDir);

    const restartedMeta = await fetch(`${server.baseUrl}/api/meta`);
    assert.deepEqual((await restartedMeta.json()).locations, ['QA marker']);
    const persistedResume = await fetch(`${server.baseUrl}/api/files/resumes/qa-resume.pdf`);
    assert.equal(persistedResume.status, 200);
    assert.equal(await persistedResume.text(), '%PDF-QA resume');
    assert.equal(fs.readFileSync(dbFile, 'utf8'), originalDatabase);

    fs.renameSync(dbFile, `${dbFile}.unavailable`);
    try {
      const unavailableDatabase = await fetch(`${server.baseUrl}/api/health`);
      assert.equal(unavailableDatabase.status, 503);
      assert.deepEqual(Object.keys(await unavailableDatabase.json()).sort(), ['status', 'time']);
    } finally {
      fs.renameSync(`${dbFile}.unavailable`, dbFile);
    }

    fs.renameSync(resumesDir, `${resumesDir}.unavailable`);
    try {
      const unavailableResumes = await fetch(`${server.baseUrl}/api/health`);
      assert.equal(unavailableResumes.status, 503);
      assert.deepEqual(Object.keys(await unavailableResumes.json()).sort(), ['status', 'time']);
    } finally {
      fs.renameSync(`${resumesDir}.unavailable`, resumesDir);
    }

    const recoveredHealth = await fetch(`${server.baseUrl}/api/health`);
    assert.equal(recoveredHealth.status, 200);
  } finally {
    if (server) await stopServer(server.child);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('production startup fails before listening when TOKEN_SECRET is missing', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiretrack-production-config-'));
  try {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['-e', "import('./src/config.js')"], {
        cwd: backendRoot,
        env: {
          ...process.env,
          DATA_DIR: dataDir,
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://hiretrack-qa.example',
          TOKEN_SECRET: '',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => (output += chunk));
      child.stderr.setEncoding('utf8').on('data', (chunk) => (output += chunk));
      child.once('error', reject);
      child.once('exit', (code) => resolve({ code, output }));
    });

    assert.notEqual(result.code, 0);
    assert.match(result.output, /production requires TOKEN_SECRET/);
    assert.doesNotMatch(result.output, /hiretrack-local-dev-secret/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
