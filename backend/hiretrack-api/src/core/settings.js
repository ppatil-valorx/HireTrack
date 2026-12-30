// Reads runtime settings from command-line flags (--name=value) and environment variables.
// Flags win over environment variables; both win over the defaults.

const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith('--'))
    .map((arg) => {
      const [name, ...rest] = arg.slice(2).split('=');
      return [name, rest.length ? rest.join('=') : 'true'];
    }),
);

function raw(flag, envName, env) {
  if (flags[flag] !== undefined) return flags[flag];
  return env[envName];
}

function readNumber(flag, envName, fallback, { min = -Infinity, max = Infinity } = {}, env) {
  const value = raw(flag, envName, env);
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    console.warn(`Ignoring invalid value "${value}" for --${flag}; using ${fallback}.`);
    return fallback;
  }
  return parsed;
}

function readSwitch(flag, envName, fallback, env) {
  const value = raw(flag, envName, env);
  if (value === undefined || value === '') return fallback;
  return !['off', 'false', '0', 'no'].includes(String(value).toLowerCase());
}

function readCorsOrigins(value, production) {
  if (!value && production) {
    throw new Error('Configuration error: CORS_ORIGINS must contain the deployed frontend origin in production.');
  }

  const origins = value
    ? value.split(',').map((origin) => origin.trim()).filter(Boolean)
    : ['http://localhost:4200', 'http://127.0.0.1:4200'];
  const normalized = origins.map((origin) => {
    if (origin.includes('*')) {
      throw new Error('Configuration error: CORS_ORIGINS must not contain a wildcard.');
    }
    let url;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(`Configuration error: "${origin}" is not a valid CORS origin.`);
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      (url.pathname !== '/' && url.pathname !== '') ||
      url.search ||
      url.hash
    ) {
      throw new Error(`Configuration error: "${origin}" must be an HTTP or HTTPS origin without a path.`);
    }
    return url.origin;
  });

  return [...new Set(normalized)];
}

export function readSettings({ port, tokenSecret, env = process.env }) {
  const minDelayMs = readNumber('min-delay', 'MIN_DELAY_MS', 300, { min: 0, max: 60_000 }, env);
  const maxDelayMs = readNumber('max-delay', 'MAX_DELAY_MS', 1500, { min: 0, max: 60_000 }, env);
  const production = env.NODE_ENV === 'production';
  const configuredSecret = raw('secret', 'TOKEN_SECRET', env)?.trim();
  const resolvedSecret = configuredSecret || tokenSecret;
  if (
    production &&
    (!configuredSecret || configuredSecret.length < 32 || configuredSecret === 'hiretrack-local-dev-secret')
  ) {
    throw new Error('Configuration error: production requires TOKEN_SECRET with at least 32 characters.');
  }

  return {
    port: readNumber('port', 'PORT', port, { min: 1, max: 65_535 }, env),
    chaos: {
      enabled: readSwitch('chaos', 'CHAOS', true, env),
      minDelayMs: Math.min(minDelayMs, maxDelayMs),
      maxDelayMs: Math.max(minDelayMs, maxDelayMs),
      failRate: readNumber('fail-rate', 'FAIL_RATE', 1 / 15, { min: 0, max: 1 }, env),
    },
    tokenTtlMinutes: readNumber('token-ttl', 'TOKEN_TTL_MINUTES', 60, { min: 0.1, max: 60 * 24 * 30 }, env),
    tokenSecret: resolvedSecret,
    corsOrigins: readCorsOrigins(raw('cors-origins', 'CORS_ORIGINS', env), production),
  };
}
