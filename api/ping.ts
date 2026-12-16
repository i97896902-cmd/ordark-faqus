/**
 * Minimal health check. No imports on purpose: it tells you whether the
 * serverless runtime itself is working, separately from any route that needs
 * the Admin SDK or the request schemas.
 */
export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  res.status(200).json({ ok: true, runtime: process.version });
}
