// Chatbot ka dimaag. Customers: price, line mein number, custom booking, status. Admin number se: approve/reject/done/band/khula.
// Cloud API webhook aur QR-linked bot dono yahi use karte hain.
import { sb, getSettings, env, istString, normPhone, UserErr } from './shared.js';
import { createBooking, changeStatus, adminOverview, findByRef, setClosedState, closedInfo, istDate, queueAhead, waitMin, salonName } from './queue.js';

const pad = (n) => String(n).padStart(2, '0');

export const menuText = (S) => {
  const c = closedInfo(S, istDate());
  return `*${salonName(S)}*\n` +
    (S.notice_text ? `\n📢 ${S.notice_text}\n` : '') +
    (c.closed ? `\n⛔ ${c.message}\n` : '') +
    `\nReply karein:\n1️⃣ Services & Prices\n2️⃣ Line mein number lein (aaj)\n3️⃣ Kisi aur din booking (custom)\n4️⃣ Mera number / status\n5️⃣ Website link\n0️⃣ Menu dobara`;
};

async function setState(phone, state) {
  await sb('whatsapp_sessions?on_conflict=phone', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ phone, state, updated_at: new Date().toISOString() }),
  });
}

const svcLines = (svcs) => svcs.map((s, i) => `${i + 1}. ${s.name} — ₹${Number(s.price)}`).join('\n');
const activeServices = () => sb('services?active=eq.true&select=id,name,price&order=name');

async function priceList() {
  const rows = await sb('services?active=eq.true&select=name,price&order=name');
  if (!rows.length) return 'Abhi services list update ho rahi hai. Thodi der baad try karein.';
  return '*Price List*\n' + rows.map((s) => `• ${s.name} — ₹${Number(s.price)}`).join('\n');
}

const isAdminNumber = (from, S) => { const a = normPhone(S.admin_whatsapp || process.env.OWNER_WHATSAPP || ''); return !!a && a === from; };

const ADMIN_HELP = `*Admin commands*\nqueue — aaj ka status\napprove 7 — line number 7 approve\nreject 7 — reject\ndone 7 upi 150 — bill (cash/upi, amount optional)\napprove a1b2c3 — custom booking (code ke saath)\nband aaj chutti hai — salon band + message\nband 25-12-2026 Eid ki chutti — us tareekh tak band\nkhula — salon dobara khula\nnotice <text> — site par notice (notice off = hatao)`;

async function adminCommand(raw, S, send, from) {
  const parts = raw.trim().split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase(), rest = parts.slice(1);

  if (['help', 'madad', 'commands'].includes(cmd)) { await send(from, ADMIN_HELP); return true; }

  if (['queue', 'line', 'list'].includes(cmd)) {
    const o = await adminOverview();
    const fmt = (rows) => rows.slice(0, 12).map((b) => `#${b.queue_no} ${b.customer_name} - ${b.services?.name || ''}`).join('\n') || '-';
    await send(from, `*Aaj ka status*\nLine mein: ${o.line.length} | Approval baaki: ${o.pendQ.length} | Ho chuke: ${o.served}\n\n*Approval baaki*\n${fmt(o.pendQ)}\n\n*Line (order mein)*\n${fmt(o.line)}` +
      (o.pendC.length ? `\n\n*Custom requests*\n${o.pendC.map((b) => `${b.id.slice(0, 6)} ${b.customer_name} - ${b.services?.name || ''} - ${istString(b.starts_at)}`).join('\n')}` : '') +
      `\n\nApprove: approve <number ya code>`);
    return true;
  }

  if (['approve', 'ok', 'haan', 'reject', 'cancel', 'done'].includes(cmd) && rest[0]) {
    const b = await findByRef(rest[0]);
    if (!b) { await send(from, `"${rest[0]}" nahi mila. 'queue' bhejkar list dekhein.`); return true; }
    const label = b.kind === 'queue' ? `#${b.queue_no} ${b.customer_name}` : `${b.customer_name} (${b.id.slice(0, 6)})`;
    const status = cmd === 'done' ? 'done' : ['reject', 'cancel'].includes(cmd) ? 'cancelled' : 'confirmed';
    if (b.status === status) { await send(from, `${label} pehle se ${status} hai.`); return true; }
    const patch = { status };
    if (status === 'done') {
      const extra = rest.slice(1).map((x) => x.toLowerCase());
      patch.payment_method = extra.includes('upi') ? 'upi' : 'cash';
      const amt = extra.find((x) => /^\d+(\.\d+)?$/.test(x)); if (amt) patch.paid_amount = Number(amt);
    }
    try {
      const r = await changeStatus(b.id, patch);
      await send(from, `${label}: ${{ confirmed: 'approve ho gaya', cancelled: 'cancel ho gaya', done: 'bill save ho gaya' }[status]}${r.customer_notified ? ' (customer ko message gaya)' : ''}`);
    } catch (e) { await send(from, e instanceof UserErr ? e.message : 'Kuch gadbad hui, dashboard se try karein.'); }
    return true;
  }

  if (['band', 'close', 'chutti'].includes(cmd)) {
    let until = null, words = rest;
    const m = (rest[0] || '').match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) { until = `${m[3]}-${pad(m[2])}-${pad(m[1])}`; words = rest.slice(1); }
    const message = words.join(' ').trim() || 'Salon abhi band hai.';
    await setClosedState({ closed: true, message, until });
    await send(from, `Salon band mark ho gaya${until ? ' (' + until + ' tak)' : ''}.\nCustomers ko ye message dikhega: ${message}\nDobara kholne ke liye: khula`);
    return true;
  }
  if (['khula', 'open', 'khol'].includes(cmd)) { await setClosedState({ closed: false }); await send(from, 'Salon khula mark ho gaya. Ab bookings aur line chalu hain.'); return true; }

  if (cmd === 'notice') {
    const text = rest.join(' ').trim();
    if (!text) { await send(from, 'Likhein: notice <message>  (hatane ke liye: notice off)'); return true; }
    await setClosedState({ notice: /^(off|hatao|none)$/i.test(text) ? null : text });
    await send(from, /^(off|hatao|none)$/i.test(text) ? 'Notice hata diya.' : 'Notice site aur bot par lag gaya.');
    return true;
  }
  return false;
}

// send(to, text) = jis tarah se jawab bhejna hai (Cloud API ya QR-linked bot)
export async function handleMessage(from, name, text, send) {
  const S = await getSettings();
  const raw = String(text || '').trim();
  const t = raw.toLowerCase();

  if (isAdminNumber(from, S) && (await adminCommand(raw, S, send, from))) return;

  const MENU = menuText(S);
  const today = istDate();
  if (['0', 'menu', 'hi', 'hello', 'hii', 'hey', 'namaste'].includes(t)) { await setState(from, 'menu'); return send(from, MENU); }

  const [sess] = await sb(`whatsapp_sessions?phone=eq.${from}&select=state`);
  const state = sess?.state || 'menu';
  const needPhone = async () => { await setState(from, 'menu'); return send(from, 'Is chat se aapka mobile number nahi mil paya. Kripya website se booking karein ya salon ko call karein.'); };
  const fail = async (e) => { await setState(from, 'menu'); return send(from, e instanceof UserErr ? e.message : 'Kuch gadbad ho gayi, thodi der baad try karein.'); };

  if (state === 'queue_service') {
    const svcs = await activeServices();
    const idx = parseInt(t, 10) - 1;
    if (!svcs[idx]) return send(from, 'Sahi number bhejein:\n' + svcLines(svcs));
    if (!/^\d{10,15}$/.test(from)) return needPhone();
    try {
      const r = await createBooking({ name: name || from, phone: from, serviceId: svcs[idx].id, mode: 'queue', source: 'whatsapp' });
      await setState(from, 'menu');
      const eta = r.ahead ? ` (lagbhag ${waitMin(r.ahead, r.S)} minute)` : '';
      return send(from, r.already
        ? `Aap pehle se line mein hain.\nAapka number: *#${r.queue_no}*\nAapse pehle: ${r.ahead} log${eta}\nStatus: ${r.status === 'pending' ? 'approval ka intezaar' : 'approved'}`
        : `*Line mein aapka number: #${r.queue_no}*\nService: ${r.service}\nAapse pehle: ${r.ahead} log${eta}\n\nSalon approve karte hi yahin message aayega. Status ke liye 4 bhejein.`);
    } catch (e) { return fail(e); }
  }

  if (state === 'custom_service') {
    const svcs = await activeServices();
    const idx = parseInt(t, 10) - 1;
    if (!svcs[idx]) return send(from, 'Sahi number bhejein:\n' + svcLines(svcs));
    await setState(from, 'custom_time:' + svcs[idx].id);
    return send(from, `${svcs[idx].name} select hua.\nDate aur time likhein (jaise: 20-12-2026 4:00 PM).\nCancel ke liye 0 bhejein.`);
  }

  if (state.startsWith('custom_time:')) {
    const serviceId = state.split(':')[1];
    const m = raw.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!m) return send(from, 'Format: DD-MM-YYYY HH:MM PM (jaise 20-12-2026 4:00 PM)');
    let h = parseInt(m[4], 10); const min = parseInt(m[5] || '0', 10); const ap = (m[6] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    const when = new Date(`${m[3]}-${pad(m[2])}-${pad(m[1])}T${pad(h)}:${pad(min)}:00+05:30`);
    if (isNaN(when) || when < new Date()) return send(from, 'Ye date/time sahi nahi hai ya beet chuka hai. Dobara bhejein.');
    if (!/^\d{10,15}$/.test(from)) return needPhone();
    try {
      const r = await createBooking({ name: name || from, phone: from, serviceId, mode: 'custom', startsAt: when, source: 'whatsapp' });
      await setState(from, 'menu');
      return send(from, `Booking request mil gayi.\nService: ${r.service}\nTime: ${istString(when)}\nBooking ID: ${r.id.slice(0, 8)}\nSalon approve karega to yahin message aayega.`);
    } catch (e) { return fail(e); }
  }

  if (t === '1' || t === 'price' || t === 'services') return send(from, await priceList());

  if (t === '2' || t === 'line' || t === 'number') {
    const c = closedInfo(S, today);
    if (c.closed) return send(from, `⛔ ${c.message}`);
    const svcs = await activeServices();
    if (!svcs.length) return send(from, 'Abhi services list update ho rahi hai. Thodi der baad try karein.');
    await setState(from, 'queue_service');
    return send(from, 'Line mein number lene ke liye service chuniye (number bhejein):\n' + svcLines(svcs));
  }

  if (t === '3' || t === 'book' || t === 'booking' || t === 'custom') {
    const svcs = await activeServices();
    if (!svcs.length) return send(from, 'Abhi services list update ho rahi hai. Thodi der baad try karein.');
    await setState(from, 'custom_service');
    return send(from, 'Kaun si service chahiye? Number bhejein:\n' + svcLines(svcs));
  }

  if (t === '4' || t === 'status') {
    if (!/^\d{10,15}$/.test(from)) return needPhone();
    const [q] = await sb(`bookings?customer_phone=eq.${from}&kind=eq.queue&queue_date=eq.${today}&status=in.(pending,confirmed)&select=queue_no,status,services(name)&limit=1`);
    const up = await sb(`bookings?customer_phone=eq.${from}&kind=eq.scheduled&status=in.(pending,confirmed)&starts_at=gte.${encodeURIComponent(new Date().toISOString())}&select=starts_at,status,services(name)&order=starts_at.asc&limit=3`);
    const lines = [];
    if (q) {
      const ahead = await queueAhead(today, q.queue_no);
      lines.push(q.status === 'pending'
        ? `*Line number #${q.queue_no}* (${q.services?.name || ''})\nSalon ke approval ka intezaar hai.`
        : `*Line number #${q.queue_no}* (${q.services?.name || ''})\nAapse pehle: ${ahead} log${ahead ? ` (lagbhag ${waitMin(ahead, S)} minute)` : ' - aapki baari agli hai'}`);
    }
    for (const b of up) lines.push(`Booking: ${b.services?.name || ''} - ${istString(b.starts_at)} (${b.status === 'pending' ? 'approval baaki' : 'confirmed'})`);
    return send(from, lines.length ? lines.join('\n\n') : 'Abhi aapki koi booking ya line number nahi hai. Number lene ke liye 2 bhejein.');
  }

  if (t === '5' || t === 'website') return send(from, `Website: ${env('SITE_URL')}`);
  return send(from, MENU);
}


export async function handleNonText(from, send) {
  return send(from, menuText(await getSettings()));
}
