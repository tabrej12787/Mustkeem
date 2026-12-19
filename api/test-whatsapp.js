// Owner/admin Settings mein "Test message" dabaye to admin number par ek message jata hai.
import { sb, sendText, userFromToken, adminNumber, normPhone } from '../lib/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await userFromToken((req.headers.authorization || '').replace('Bearer ', ''));
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [me] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!me || !['owner', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Sirf owner/admin' });
    const to = normPhone(await adminNumber());
    if (!to) return res.status(400).json({ error: 'Pehle Settings mein admin WhatsApp number save karein' });
    await sendText(to, 'Test message: salon ka WhatsApp notification sahi chal raha hai ✅');
    return res.status(200).json({ ok: true, to });
  } catch (e) {
    console.error('test-whatsapp error', e);
    return res.status(502).json({ error: process.env.WA_BOT_URL ? 'Message nahi gaya. Settings mein WhatsApp status check karein: number connected hona chahiye (QR scan karein).' : 'Message nahi gaya. Vercel mein WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID check karein, aur number ne salon number ko pehle message kiya ho (24 ghante ka rule).' });
  }
}
