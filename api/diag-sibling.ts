/** Temporary: does a sibling api/ module get shipped into this function's bundle? */
import { SERVER_MESSAGES } from './_messages.js';

export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  res.status(200).json({ ok: true, probe: SERVER_MESSAGES.PIN_INVALID.slice(0, 10) });
}
