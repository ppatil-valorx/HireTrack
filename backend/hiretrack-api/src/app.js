import cors from 'cors';
import express from 'express';
import { createAuth } from './core/auth.js';
import { chaos } from './core/chaos.js';
import { errorHandler, notFoundRoute, requestLogger } from './core/http.js';
import { registerApplicationRoutes } from './features/applications.js';
import { registerAuthRoutes } from './features/auth.js';
import { registerInterviewRoutes } from './features/interviews.js';
import { registerJobRoutes } from './features/jobs.js';
import { registerMetaRoutes } from './features/meta.js';
import { createNotifier, registerNotificationRoutes } from './features/notifications.js';
import { registerProfileRoutes } from './features/profile.js';
import { registerSavedJobRoutes } from './features/saved-jobs.js';
import { RESUMES_DIR } from './paths.js';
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
  // Not affected by delays, failures or tokens.
  api.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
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
  app.use(cors({ origin: true, credentials: true }));
  app.use(requestLogger());
  app.get('/', (req, res) =>
    res.json({ name: 'HireTrack mock API', api: '/api', health: '/api/health', docs: 'See README.md' }),
  );
  app.use('/api', api);
  app.use(notFoundRoute);
  app.use(errorHandler);
  return app;
}
