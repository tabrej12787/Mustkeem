// Owner/admin booking ko staff ko assign kare aur staff + owner ko WhatsApp bhejne
import { sb, notify, adminNumber, userFromToken, normPhone, bodyOf, istString } from '../lib/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const user = await userFromToken(token);
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [prof] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!prof || !['owner', 'admin'].includes(prof.role)) return res.status(403).json({ error: 'Sirf owner/admin' });

    const body = bodyOf(req);
    if (!/^[0-9a-f-]{36}$/i.test(String(body.booking_id || '')) || !/^[0-9a-f-]{36}$/i.test(String(body.staff_id || ''))) {
      return res.status(400).json({ error: 'Galat booking/staff' });
    }
    const [b] = await sb(`bookings?id=eq.${body.booking_id}&select=id,customer_name,customer_phone,starts_at,services(name)`);
    if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
    const [st] = await sb(`staff?id=eq.${body.staff_id}&select=id,name,phone`);
    if (!st) return res.status(400).json({ error: 'Staff nahi mila' });

    await sb(`bookings?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ staff_id: st.id }) });

    const when = istString(b.starts_at);
    const svc = b.services?.name || 'Service';
    const staffPhone = normPhone(st.phone);
    await notify(staffPhone, `Nayi booking aapko assign hui hai ✂️\nCustomer: ${b.customer_name} (${b.customer_phone})\nService: ${svc}\nTime: ${when}`);
    await notify(await adminNumber(), `${st.name} ko booking assign hui: ${b.customer_name} - ${svc} - ${when}`);
    return res.status(200).json({ ok: true, staff_notified: !!staffPhone });
  } catch (e) {
    console.error('assign error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
