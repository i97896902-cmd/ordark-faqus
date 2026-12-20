/**
 * Temporary probe. Loads like /api/ping (only builtins at module scope) and
 * reports, for each firebase-admin subpath the routes use: whether it
 * resolves, whether it imports, the exact error if it does not, and what the
 * function's node_modules actually holds for firebase-admin. Removed in the
 * same commit as the fix it informs.
 */
import { readdirSync, accessSync } from 'fs';
import { createRequire } from 'module';

const SPECS = [
  'firebase-admin/app',
  'firebase-admin/auth',
  'firebase-admin/firestore',
  'firebase-admin/app-check',
];

function ls(p: string): string[] | string {
  try {
    return readdirSync(p).slice(0, 40);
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

function firstLine(err: unknown): string {
  const e = err as { code?: string; message?: string };
  const msg = String(e?.message || err).split('\n')[0] ?? '';
  return `${e?.code ? String(e.code) + ' ' : ''}${msg.slice(0, 300)}`;
}

export default async function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  const cwd = process.cwd();
  const fsInfo = {
    runtime: process.version,
    topNodeModules: has(`${cwd}/node_modules`) ? ls(`${cwd}/node_modules`) : 'MISSING',
    firebaseAdminDir: ls(`${cwd}/node_modules/firebase-admin`),
    firebaseAdminNestedNodeModules: has(`${cwd}/node_modules/firebase-admin/node_modules`)
      ? ls(`${cwd}/node_modules/firebase-admin/node_modules`)
      : 'MISSING',
    googleCloudScope: ls(`${cwd}/node_modules/@google-cloud`),
    hasGoogleGax: has(`${cwd}/node_modules/google-gax/package.json`),
    hasGoogleAuthLibrary: has(`${cwd}/node_modules/google-auth-library/package.json`),
  };

  const require = createRequire(import.meta.url);
  const results: Array<Record<string, unknown>> = [];
  for (const spec of SPECS) {
    let resolved: string | null = null;
    let resolveErr: string | null = null;
    try {
      resolved = require.resolve(spec);
    } catch (err) {
      resolveErr = firstLine(err);
    }
    let loaded = false;
    let loadErr: string | null = null;
    try {
      await import(spec);
      loaded = true;
    } catch (err) {
      loadErr = firstLine(err);
    }
    results.push({ spec, resolved, resolveErr, loaded, loadErr });
  }

  res.status(200).json({ fs: fsInfo, results });
}
