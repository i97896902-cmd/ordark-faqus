/**
 * Temporary diagnostic. Loads each dependency a route needs and reports which
 * one fails, so a function crash can be read without dashboard access.
 * Reports module names and error messages only, never environment values.
 */
type Result = { module: string; ok: boolean; error?: string; code?: string };

const MODULES = [
  'firebase-admin/app',
  'firebase-admin/auth',
  'firebase-admin/firestore',
  'firebase-admin/app-check',
  'zod',
];

const ENV_FLAGS = [
  'FIREBASE_SERVICE_ACCOUNT_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'PIN_HMAC_SECRET',
  'ENFORCE_APP_CHECK',
  'ALLOWED_ORIGINS',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_DATABASE_ID',
  'VITE_RECAPTCHA_SITE_KEY',
];

export default async function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  const results: Result[] = [];
  for (const name of MODULES) {
    try {
      await import(name);
      results.push({ module: name, ok: true });
    } catch (err) {
      const e = err as { message?: string; code?: string };
      results.push({
        module: name,
        ok: false,
        error: String(e?.message || err).slice(0, 300),
        code: e?.code ? String(e.code) : undefined,
      });
    }
  }

  const env = Object.fromEntries(ENV_FLAGS.map((key) => [key, Boolean(process.env[key])]));

  res.status(200).json({
    runtime: process.version,
    results,
    env,
  });
}
