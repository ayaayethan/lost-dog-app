const failures = {
  DATABASE_URL_MISSING: ['configuration', 'Set DATABASE_URL in the Vercel environment used by this deployment, then redeploy.'],
  DATABASE_URL_INVALID: ['configuration', 'DATABASE_URL must be the PostgreSQL URL only, without psql, surrounding quotes, or a variable assignment.'],
  ADMIN_PASSWORD_MISSING: ['configuration', 'Set ADMIN_PASSWORD in the Vercel environment used by this deployment, then redeploy.'],
  ADMIN_PASSWORD_TOO_SHORT: ['configuration', 'ADMIN_PASSWORD must contain at least 12 characters. Update it and redeploy.'],
  PHOTO_CATALOG_TOO_SMALL: ['photo_catalog', 'Include at least three images from lost dog photos in the deployment.'],
  DATABASE_CONNECTION_TIMEOUT: ['database_connection', 'The database connection timed out. Check Neon availability, network restrictions, and the connection URL.'],
  DATABASE_TLS_ERROR: ['database_connection', 'TLS negotiation failed. Copy the full Neon connection URL with its TLS parameters; do not disable certificate verification.'],
  DATABASE_AUTH_CONFIGURATION: ['database_connection', 'The PostgreSQL password was not supplied correctly. Copy a fresh complete connection URL from Neon.'],
  '28P01': ['database_connection', 'PostgreSQL rejected the database username or password. Copy a fresh Neon connection URL.'],
  '3D000': ['database_connection', 'The database named by DATABASE_URL does not exist. Check the database selected in Neon.'],
  '42501': ['database_schema', 'The database role lacks permission to create or access the application tables.'],
  '53300': ['database_connection', 'The database has too many connections. Use the Neon pooled connection URL.'],
  ENOTFOUND: ['database_connection', 'The database hostname could not be resolved. Check the Neon connection URL.'],
  ECONNREFUSED: ['database_connection', 'The database refused the connection. Use the hosted Neon URL rather than localhost.'],
  ETIMEDOUT: ['database_connection', 'The database connection timed out. Check Neon availability and network restrictions.'],
  ENOENT: ['photo_catalog', 'A required application file is missing. Check the photo folder and the Vercel includeFiles configuration.'],
};

export class StartupError extends Error {
  constructor(code) {
    super(failures[code]?.[1] || 'Application startup failed.');
    this.name = 'StartupError';
    this.code = code;
    this.startupStage = failures[code]?.[0];
  }
}

export function markStartupStage(error, stage) {
  if (error instanceof Error && !error.startupStage) error.startupStage = stage;
  return error;
}

// Only log known guidance and error codes. Raw driver messages, stacks, and
// connection URLs can contain credentials and must not reach logs or clients.
export function startupDiagnostic(error, fallbackStage = 'application') {
  let code = error?.code;
  const message = String(error?.message || '');
  if (!code && /timeout|timed out/i.test(message)) code = 'DATABASE_CONNECTION_TIMEOUT';
  if (/CERT|TLS|SSL/.test(String(code)) || /certificate|does not support ssl/i.test(message)) code = 'DATABASE_TLS_ERROR';
  if (/client password must be a string/i.test(message)) code = 'DATABASE_AUTH_CONFIGURATION';
  const known = failures[code];
  return {
    stage: error?.startupStage || known?.[0] || fallbackStage,
    code: known ? code : /^[A-Z0-9]{5}$/.test(String(code)) ? code : 'UNKNOWN_STARTUP_ERROR',
    hint: known?.[1] || 'Application startup failed at this stage. Check configuration and database availability.',
  };
}
