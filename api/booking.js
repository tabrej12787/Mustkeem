// Website booking. POST { name, phone, service_id, mode: 'queue' | 'custom', starts_at (sirf custom mein) }
//  queue  = aaj line mein turant number (date nahi poochhi jaati)
//  custom = kisi aur din/time ki booking
import { bodyOf, UserErr } from '../lib/shared.js';
import { createBooking, waitMin } from '../lib/queue.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const b = bodyOf(req);
    const mode = b.mode === 'custom' || (!b.mode && b.starts_at) ? 'custom' : 'queue';
    const r = await createBooking({ name: b.name, phone: b.phone, serviceId: b.service_id, mode, startsAt: b.starts_at, source: 'website' });
    return res.status(200).json({
      ok: true, id: r.id, kind: r.kind, queue_no: r.queue_no, ahead: r.ahead, already: !!r.already,
      wait_min: r.kind === 'queue' ? waitMin(r.ahead, r.S) : null, service: r.service, status: r.status,
    });
  } catch (e) {
    if (e instanceof UserErr) return res.status(e.closed ? 423 : 400).json({ error: e.message, closed: !!e.closed });
    console.error('booking error', e);
    return res.status(500).json({ error: 'Server error, thodi der baad try karein' });
  }
}
