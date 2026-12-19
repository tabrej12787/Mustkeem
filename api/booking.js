// Website booking: POST { name, phone, service_id, starts_at }
import { sb, notify, adminNumber, normPhone, bodyOf, istString } from '../lib/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = bodyOf(req);
    const phone = normPhone(body.phone);
    const name = String(body.name || '').trim().slice(0, 80);
    const when = new Date(body.starts_at);
    if (!phone) return res.status(400).json({ error: 'Mobile number 10 digit hona chahiye' });
    if (!name) return res.status(400).json({ error: 'Naam zaroori hai' });
    if (isNaN(when) || when < new Date(Date.now() - 60000)) return res.status(400).json({ error: 'Sahi date/time chuniye' });
    if (when > new Date(Date.now() + 90 * 86400000)) return res.status(400).json({ error: 'Itni door ki booking nahi ho sakti (max 90 din)' });
    if (!/^[0-9a-f-]{36}$/i.test(String(body.service_id || ''))) return res.status(400).json({ error: 'Service chuniye' });

    const [svc] = await sb(`services?id=eq.${body.service_id}&active=eq.true&select=id,name,price`);
    if (!svc) return res.status(400).json({ error: 'Service available nahi hai' });

    // spam rokne ke liye: ek number ki max 3 upcoming pending bookings
    const pend = await sb(`bookings?customer_phone=eq.${phone}&status=eq.pending&starts_at=gte.${encodeURIComponent(new Date().toISOString())}&select=id`);
    if (pend.length >= 3) return res.status(429).json({ error: 'Is number ki 3 booking pehle se pending hain. Salon ko call karein.' });

    await sb('customers?on_conflict=phone', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ phone, name }),
    });
    const [b] = await sb('bookings', {
      method: 'POST',
      body: JSON.stringify({
        customer_phone: phone, customer_name: name, service_id: svc.id,
        starts_at: when.toISOString(), status: 'pending', source: 'website', amount: svc.price,
      }),
    });
    await notify(await adminNumber(), `Naya website booking: ${name} (${phone}) - ${svc.name} - ${istString(when)}`);
    return res.status(200).json({ ok: true, id: b.id });
  } catch (e) {
    console.error('booking error', e);
    return res.status(500).json({ error: 'Server error, thodi der baad try karein' });
  }
}
