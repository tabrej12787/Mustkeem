// Dashboard se: salon par aaye customer ko line mein jodna (ya custom time par booking). Approve ki zaroorat nahi.
import { sb, userFromToken, bodyOf, UserErr } from '../lib/shared.js';
import { createBooking } from '../lib/queue.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [me] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!me || !['owner', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Sirf owner/admin' });
    const b = bodyOf(req);
    const mode = b.mode === 'custom' ? 'custom' : 'queue';
    const r = await createBooking({ name: b.name, phone: b.phone, serviceId: b.service_id, mode, startsAt: b.starts_at, source: 'walkin', status: 'confirmed', notifyAdmin: false });
    return res.status(200).json({ ok: true, id: r.id, queue_no: r.queue_no, ahead: r.ahead });
  } catch (e) {
    if (e instanceof UserErr) return res.status(400).json({ error: e.message });
    console.error('walkin error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
