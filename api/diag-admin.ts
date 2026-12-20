/** Temporary: does the shared admin helper module load inside a function? */
import { getClientIp } from './_admin.js';

export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  res.status(200).json({ ok: true, probe: typeof getClientIp });
}
