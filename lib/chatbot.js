// Chatbot ka dimaag (menu, price list, website link, booking). Cloud API webhook aur QR-linked bot dono yahi use karte hain.
import { sb, notify, adminNumber, getSettings, env, istString } from './shared.js';

const pad = (n) => String(n).padStart(2, '0');

export const menuText = (name) => `*${name}*\n\nReply karein:\n1️⃣ Services & Prices\n2️⃣ Website link\n3️⃣ Appointment booking\n0️⃣ Menu dobara`;

async function setState(phone, state) {
  await sb('whatsapp_sessions?on_conflict=phone', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ phone, state, updated_at: new Date().toISOString() }),
  });
}

async function priceList() {
  const rows = await sb('services?active=eq.true&select=name,price&order=name');
  if (!rows.length) return 'Abhi services list update ho rahi hai. Thodi der baad try karein.';
  return '*Price List*\n' + rows.map((s) => `• ${s.name} — ₹${Number(s.price)}`).join('\n');
}

// send(to, text) = jis tarah se jawab bhejna hai (Cloud API ya QR-linked bot)
export async function handleMessage(from, name, text, send) {
  const S = await getSettings();
  const MENU = menuText(S.salon_name || 'MUSTAKEEM HAIR CUTTING, MASSAGE & BEAUTY PARLOUR');
  const t = (text || '').trim().toLowerCase();
  if (['0', 'menu', 'hi', 'hello', 'hii'].includes(t)) { await setState(from, 'menu'); return send(from, MENU); }

  const [sess] = await sb(`whatsapp_sessions?phone=eq.${from}&select=state`);
  const state = sess?.state || 'menu';

  if (state === 'booking_service') {
    const svcs = await sb('services?active=eq.true&select=id,name,price&order=name');
    const idx = parseInt(t, 10) - 1;
    if (!svcs[idx]) return send(from, 'Sahi number bhejein:\n' + svcs.map((s, i) => `${i + 1}. ${s.name} — ₹${Number(s.price)}`).join('\n'));
    await setState(from, 'booking_time:' + svcs[idx].id);
    return send(from, `${svcs[idx].name} select hua.\nDate aur time likhein (jaise: 20-12-2026 4:00 PM).\nCancel ke liye 0 bhejein.`);
  }

  if (state.startsWith('booking_time:')) {
    const serviceId = state.split(':')[1];
    const m = text.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!m) return send(from, 'Format: DD-MM-YYYY HH:MM PM (jaise 20-12-2026 4:00 PM)');
    let h = parseInt(m[4], 10);
    const min = parseInt(m[5] || '0', 10);
    const ap = (m[6] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    const iso = `${m[3]}-${pad(m[2])}-${pad(m[1])}T${pad(h)}:${pad(min)}:00+05:30`;
    const when = new Date(iso);
    if (isNaN(when) || when < new Date()) return send(from, 'Ye date/time sahi nahi hai ya beet chuka hai. Dobara bhejein.');

    if (!/^\d{10,15}$/.test(from)) { await setState(from, 'menu'); return send(from, 'Is chat se aapka mobile number nahi mil paya. Kripya website se booking karein ya salon ko call karein.'); }
    const [svc] = await sb(`services?id=eq.${serviceId}&select=name,price`);
    if (!svc) { await setState(from, 'menu'); return send(from, 'Service nahi mili, menu se dobara try karein.'); }

    await sb('customers?on_conflict=phone', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ phone: from, name: name || from }),
    });
    const [bk] = await sb('bookings', {
      method: 'POST',
      body: JSON.stringify({
        customer_phone: from, customer_name: name || from, service_id: serviceId,
        starts_at: when.toISOString(), status: 'pending', source: 'whatsapp', amount: svc.price,
      }),
    });
    await setState(from, 'menu');
    await notify(await adminNumber(), `Naya WhatsApp booking: ${name || from} (${from}) - ${svc.name} - ${istString(when)}`);
    return send(from, `Booking request mil gayi hai ✅\nService: ${svc.name}\nTime: ${istString(when)}\nBooking ID: ${bk.id.slice(0, 8)}\nSalon jald confirm karega.`);
  }

  if (t === '1' || t === 'price' || t === 'services') return send(from, await priceList());
  if (t === '2' || t === 'website') return send(from, `Website: ${env('SITE_URL')}`);
  if (t === '3' || t === 'book' || t === 'booking') {
    const svcs = await sb('services?active=eq.true&select=id,name,price&order=name');
    await setState(from, 'booking_service');
    return send(from, 'Kaun si service chahiye? Number bhejein:\n' + svcs.map((s, i) => `${i + 1}. ${s.name} — ₹${Number(s.price)}`).join('\n'));
  }
  return send(from, MENU);
}


export async function handleNonText(from, send) {
  const S = await getSettings();
  return send(from, menuText(S.salon_name || 'MUSTAKEEM HAIR CUTTING, MASSAGE & BEAUTY PARLOUR'));
}
