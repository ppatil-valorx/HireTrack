import { hashPassword, verifyPassword } from '../core/auth.js';
import { HttpError, httpErrors } from '../core/errors.js';
import { nowIso } from '../core/time.js';
import { checkEmail, checkPassword, checkText, createValidator } from '../core/validation.js';
import { ROLES } from '../domain.js';
import { userView } from '../views.js';

export function registerAuthRoutes(router, { db, auth }) {
  const users = db.collection('users');
  const profiles = db.collection('profiles');

  router.post('/auth/register', (req, res) => {
    const body = req.body ?? {};
    const v = createValidator();
    checkText(v, 'name', body.name, { label: 'Name', required: true, min: 2, max: 60 });
    checkEmail(v, 'email', body.email);
    checkPassword(v, 'password', body.password);
    v.check('role', ROLES.includes(body.role), 'Role must be "candidate" or "recruiter".');
    if (body.role === 'recruiter') {
      checkText(v, 'company', body.company, { label: 'Company name', required: true, min: 2, max: 80 });
    }
    v.throwIfInvalid();

    const email = body.email.trim().toLowerCase();
    if (users.some((user) => user.email === email)) {
      throw httpErrors.conflict('EMAIL_TAKEN', 'An account with this email already exists.', {
        fieldErrors: { email: 'This email is already registered.' },
      });
    }

    const user = users.insert({
      name: body.name.trim(),
      email,
      role: body.role,
      company: body.role === 'recruiter' ? body.company.trim() : null,
      passwordHash: hashPassword(body.password),
      createdAt: nowIso(),
    });
    if (user.role === 'candidate') {
      profiles.insert({
        userId: user.id,
        phone: '',
        location: '',
        headline: '',
        skills: [],
        experience: [],
        education: [],
        resumes: [],
        updatedAt: nowIso(),
      });
    }
    res.status(201).json(auth.issueSession(user));
  });

  router.post('/auth/login', (req, res) => {
    const body = req.body ?? {};
    const v = createValidator();
    checkEmail(v, 'email', body.email);
    v.check('password', typeof body.password === 'string' && body.password.length > 0, 'Password is required.');
    v.throwIfInvalid();

    const user = users.find((candidate) => candidate.email === body.email.trim().toLowerCase());
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    res.json(auth.issueSession(user));
  });

  router.get('/auth/me', auth.requireAuth, (req, res) => {
    res.json(userView(req.user));
  });
}
