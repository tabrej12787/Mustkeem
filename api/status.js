// Dashboard se: booking approve / cancel / done + bill. Customer ko WhatsApp bhi jata hai.
import { sb, userFromToken, bodyOf, UserErr } from '../lib/shared.js';
import { changeStatus } from '../lib/queue.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [me] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!me || !['owner', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Sirf owner/admin' });
    const b = bodyOf(req);
    return res.status(200).json(await changeStatus(b.booking_id, b));
  } catch (e) {
    if (e instanceof UserErr) return res.status(400).json({ error: e.message });
    console.error('status error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
