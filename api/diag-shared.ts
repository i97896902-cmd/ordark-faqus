/** Temporary: does the shared module resolve from an api route? */
import { COLLECTIONS } from '../shared/index.js';

export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  res.status(200).json({ ok: true, probe: COLLECTIONS.ORDERS.slice(0, 10) });
}
