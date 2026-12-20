/**
 * Temporary diagnostic. Imports nothing but Node builtins, so it loads exactly
 * like /api/ping, and reports what the deployed function actually received:
 * whether node_modules is in the bundle, which files the api and shared folders
 * hold, and which env vars are set (booleans only, never values).
 * Remove once the failing piece is identified.
 */
import { readdirSync, accessSync } from 'fs';

function ls(p: string): string[] | string {
  try {
    return readdirSync(p).slice(0, 60);
  } catch (err) {
    return `ERR ${(err as { code?: string }).code || 'unknown'}`;
  }
}

function has(p: string): boolean {
  try {
    accessSync(p);
    return true;
  } catch {
    return false;
  }
}

const ENV_FLAGS = [
  'FIREBASE_SERVICE_ACCOUNT_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'PIN_HMAC_SECRET',
  'ALLOWED_ORIGINS',
  'ENFORCE_APP_CHECK',
];

export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  const cwd = process.cwd();
  res.status(200).json({
    runtime: process.version,
    cwd,
    root: ls(cwd),
    hasPackageJson: has(`${cwd}/package.json`),
    nodeModules: has(`${cwd}/node_modules`) ? ls(`${cwd}/node_modules`) : 'MISSING',
    firebaseAdmin: has(`${cwd}/node_modules/firebase-admin/package.json`),
    zod: has(`${cwd}/node_modules/zod/package.json`),
    apiDir: ls(`${cwd}/api`),
    sharedDir: ls(`${cwd}/shared`),
    env: Object.fromEntries(ENV_FLAGS.map((k) => [k, Boolean(process.env[k])])),
  });
}
