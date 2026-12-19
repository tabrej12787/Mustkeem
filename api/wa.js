// Dashboard Settings se QR-bot ko control karna: status, QR, pairing code, disconnect.
// Sirf owner/admin. Bot ka URL aur token server par hi rehte hain (browser ko nahi dikhte).
import { sb, userFromToken, normPhone, bodyOf } from '../lib/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [me] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!me || !['owner', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Sirf owner/admin' });

    const base = (process.env.WA_BOT_URL || '').replace(/\/$/, '');
    if (!base || !process.env.WA_BOT_TOKEN) return res.status(400).json({ error: 'QR bot server abhi set nahi hai. README ka "WhatsApp QR bot" hissa dekhein.', not_configured: true });

    const b = bodyOf(req);
    const routes = { status: ['GET', '/status'], qr: ['GET', '/qr'], pair: ['POST', '/pair'], logout: ['POST', '/logout'] };
    const rt = routes[b.action];
    if (!rt) return res.status(400).json({ error: 'Galat action' });

    let payload;
    if (b.action === 'pair') {
      const phone = normPhone(b.phone);
      if (!phone) return res.status(400).json({ error: 'Number 10 digit ka sahi likhein' });
      payload = { phone };
    }
    let r;
    try {
      r = await fetch(base + rt[1], {
        method: rt[0],
        headers: { 'x-bot-token': process.env.WA_BOT_TOKEN, 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : rt[0] === 'POST' ? '{}' : undefined,
        signal: AbortSignal.timeout(20000),
      });
    } catch (e) {
      return res.status(502).json({ error: 'Bot server se connect nahi ho paya. Check karein ki wo chal raha hai (Render/Railway) aur WA_BOT_URL sahi hai.' });
    }
    const data = await r.json().catch(() => ({}));
    return res.status(r.ok ? 200 : r.status === 401 ? 502 : r.status).json(r.status === 401 ? { error: 'Bot ka token match nahi hua. Dono jagah WA_BOT_TOKEN same rakhein.' } : data);
  } catch (e) {
    console.error('wa proxy error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
