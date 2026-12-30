import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import { createAuth } from './core/auth.js';
import { chaos } from './core/chaos.js';
import { HttpError } from './core/errors.js';
import { errorHandler, notFoundRoute, requestLogger } from './core/http.js';
import { registerApplicationRoutes } from './features/applications.js';
import { registerAuthRoutes } from './features/auth.js';
import { registerInterviewRoutes } from './features/interviews.js';
import { registerJobRoutes } from './features/jobs.js';
import { registerMetaRoutes } from './features/meta.js';
import { createNotifier, registerNotificationRoutes } from './features/notifications.js';
import { registerProfileRoutes } from './features/profile.js';
import { registerSavedJobRoutes } from './features/saved-jobs.js';
import { DATA_DIR, DB_FILE, RESUMES_DIR } from './paths.js';
import { createViews, userView } from './views.js';

export function createApp({ db, settings }) {
  const auth = createAuth({
    secret: settings.tokenSecret,
    ttlMinutes: settings.tokenTtlMinutes,
    users: db.collection('users'),
    toUserView: userView,
    publicPaths: ['/auth/login', '/auth/register'],
  });
  const context = { db, auth, views: createViews(db), notify: createNotifier(db) };

  const api = express.Router();
  api.get('/health', (req, res) => {
    try {
      const database = fs.openSync(DB_FILE, 'r');
      fs.closeSync(database);
      for (const directory of [DATA_DIR, RESUMES_DIR]) {
        fs.accessSync(directory, fs.constants.R_OK | fs.constants.W_OK);
      }
      res.json({ status: 'ok', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', time: new Date().toISOString() });
    }
  });
  api.use('/files/resumes', express.static(RESUMES_DIR, { index: false }));

  api.use(chaos(settings.chaos));
  api.use(express.json({ limit: '1mb' }));
  api.use(context.auth.identify);

  registerAuthRoutes(api, context);
  registerMetaRoutes(api, context);
  registerJobRoutes(api, context);
  registerProfileRoutes(api, context);
  registerApplicationRoutes(api, context);
  registerInterviewRoutes(api, context);
  registerSavedJobRoutes(api, context);
  registerNotificationRoutes(api, context);
  api.use(notFoundRoute);

  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, false);
        if (settings.corsOrigins.includes(origin)) return callback(null, origin);
        return callback(new HttpError(403, 'CORS_ORIGIN_DENIED', 'This origin is not allowed.'));
      },
      credentials: true,
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Simulate-Error'],
    }),
  );
  app.use(requestLogger());
  app.get('/', (req, res) =>
    res.json({ name: 'HireTrack mock API', api: '/api', health: '/api/health', docs: 'See README.md' }),
  );
  app.use('/api', api);
  app.use(notFoundRoute);
  app.use(errorHandler);
  return app;
}
