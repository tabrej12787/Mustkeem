// Line (queue) + booking ka poora logic. Website, WhatsApp bot aur dashboard teeno yahi use karte hain.
import { sb, sendText, notify, adminNumber, getSettings, istString, normPhone, UserErr } from './shared.js';

const DEFAULT_NAME = 'MUSTAKEEM HAIR CUTTING, MASSAGE & BEAUTY PARLOUR';
export const salonName = (S) => S.salon_name || DEFAULT_NAME;

// India ki date (YYYY-MM-DD)
export const istDate = (d = new Date()) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);

// Salon is din band hai? (admin ne "band" lagaya ho)
export function closedInfo(S, dateStr) {
  if (!S.is_closed) return { closed: false };
  if (S.closed_until && dateStr > String(S.closed_until).slice(0, 10)) return { closed: false };
  return { closed: true, until: S.closed_until || null, message: S.closed_message || 'Salon abhi band hai. Kripya baad mein sampark karein.' };
}

export const cleanPhone = (p) => normPhone(p) || (/^\d{10,15}$/.test(String(p || '')) ? String(p) : null);
export const waitMin = (ahead, S) => ahead * (Number(S.avg_minutes) || 20);

// Is number se pehle kitne approved log line mein hain
export async function queueAhead(date, queueNo) {
  const rows = await sb(`bookings?kind=eq.queue&queue_date=eq.${date}&status=eq.confirmed&queue_no=lt.${Number(queueNo)}&select=id`);
  return rows.length;
}

async function upsertCustomer(phone, name) {
  await sb('customers?on_conflict=phone', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ phone, name }) });
}

// mode 'queue' = aaj line mein number, 'custom' = kisi aur din/time (startsAt zaroori)
export async function createBooking({ name, phone, serviceId, mode, startsAt, source = 'website', status = 'pending', notifyAdmin = true }) {
  const ph = cleanPhone(phone);
  name = String(name || '').trim().slice(0, 80);
  if (!ph) throw new UserErr('Mobile number 10 digit hona chahiye');
  if (!name) throw new UserErr('Naam zaroori hai');
  if (!/^[0-9a-f-]{36}$/i.test(String(serviceId || ''))) throw new UserErr('Service chuniye');
  const [svc] = await sb(`services?id=eq.${serviceId}&active=eq.true&select=id,name,price`);
  if (!svc) throw new UserErr('Service available nahi hai');

  const S = await getSettings();
  const today = istDate();
  let when = new Date();
  if (mode === 'custom') {
    when = new Date(startsAt);
    if (isNaN(when) || when < new Date(Date.now() - 60000)) throw new UserErr('Sahi date/time chuniye');
    if (when > new Date(Date.now() + 90 * 86400000)) throw new UserErr('Itni door ki booking nahi ho sakti (max 90 din)');
  } else if (mode !== 'queue') throw new UserErr('Galat booking type');

  const ci = closedInfo(S, mode === 'custom' ? istDate(when) : today);
  if (ci.closed && source !== 'walkin') { const e = new UserErr(ci.message); e.closed = true; throw e; }

  if (source !== 'walkin') {
    if (mode === 'queue') {
      const [ex] = await sb(`bookings?customer_phone=eq.${ph}&kind=eq.queue&queue_date=eq.${today}&status=in.(pending,confirmed)&select=id,queue_no,status&limit=1`);
      if (ex) return { already: true, id: ex.id, kind: 'queue', queue_no: ex.queue_no, status: ex.status, service: svc.name, ahead: await queueAhead(today, ex.queue_no), S };
    }
    const pend = await sb(`bookings?customer_phone=eq.${ph}&kind=eq.scheduled&status=eq.pending&starts_at=gte.${encodeURIComponent(new Date().toISOString())}&select=id`);
    if (mode === 'custom' && pend.length >= 3) throw new UserErr('Is number ki 3 booking pehle se pending hain. Salon ko call karein.');
  }

  await upsertCustomer(ph, name);
  const row = { customer_phone: ph, customer_name: name, service_id: svc.id, starts_at: when.toISOString(), status, source, amount: svc.price, kind: mode === 'queue' ? 'queue' : 'scheduled' };
  let b = null, no = null;
  if (mode === 'queue') {
    for (let i = 0; i < 6 && !b; i++) {
      const [last] = await sb(`bookings?kind=eq.queue&queue_date=eq.${today}&select=queue_no&order=queue_no.desc&limit=1`);
      no = (last?.queue_no || 0) + 1;
      try { [b] = await sb('bookings', { method: 'POST', body: JSON.stringify({ ...row, queue_date: today, queue_no: no }) }); }
      catch (e) { if (!/23505|duplicate/i.test(e.message)) throw e; }
    }
    if (!b) throw new Error('queue number nahi mil paya');
  } else {
    [b] = await sb('bookings', { method: 'POST', body: JSON.stringify(row) });
  }

  const ahead = mode === 'queue' ? await queueAhead(today, no) : 0;
  if (notifyAdmin && source !== 'walkin') {
    const code = mode === 'queue' ? String(no) : b.id.slice(0, 6);
    const head = mode === 'queue' ? `Line mein naya request: #${no}` : `Naya booking request (${istString(when)})`;
    await notify(await adminNumber(), `${head}\n${name} (${ph}) - ${svc.name}\nApprove: approve ${code}\nReject: reject ${code}`);
  }
  return { id: b.id, kind: row.kind, queue_no: no, ahead, status, service: svc.name, when, S };
}

// Status badalna (approve / cancel / done + bill). Customer ko WhatsApp aur line ke agle logon ko alert.
export async function changeStatus(id, b, { quiet = false } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) throw new UserErr('Galat booking');
  if (!['pending', 'confirmed', 'cancelled', 'done'].includes(b.status)) throw new UserErr('Galat status');
  const [bk] = await sb(`bookings?id=eq.${id}&select=id,status,source,kind,queue_no,queue_date,customer_name,customer_phone,starts_at,amount,services(name)`);
  if (!bk) throw new UserErr('Booking nahi mili');

  const patch = { status: b.status };
  if (b.status === 'done') {
    if (!['cash', 'upi'].includes(b.payment_method)) throw new UserErr('Cash ya UPI chuniye');
    const paid = b.paid_amount === '' || b.paid_amount == null ? Number(bk.amount || 0) : Number(b.paid_amount);
    if (!(paid >= 0)) throw new UserErr('Amount sahi likhein');
    patch.paid_amount = paid; patch.payment_method = b.payment_method;
  }
  await sb(`bookings?id=eq.${bk.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });

  const changed = bk.status !== b.status;
  const S = await getSettings();
  const salon = salonName(S), svc = bk.services?.name || 'Service';
  let customer_notified = false;
  if (!quiet && changed && bk.source !== 'walkin' && ['confirmed', 'cancelled', 'done'].includes(b.status)) {
    let msg;
    if (b.status === 'confirmed' && bk.kind === 'queue') {
      const ahead = await queueAhead(bk.queue_date, bk.queue_no);
      msg = `*${salon}*\n\nNamaste ${bk.customer_name}, aapki request approve ho gayi.\nAapka number: *#${bk.queue_no}*\nAapse pehle: ${ahead} log${ahead ? ` (lagbhag ${waitMin(ahead, S)} minute)` : ''}\nService: ${svc}\n\nKripya samay par aa jaiye. Status jaanne ke liye 4 bhejein.`;
    } else if (b.status === 'confirmed') {
      msg = `*${salon}*\n\nNamaste ${bk.customer_name}, aapki booking confirm ho gayi hai.\nService: ${svc}\nTime: ${istString(bk.starts_at)}\n\nHum aapka intezaar karenge.`;
    } else if (b.status === 'cancelled') {
      msg = bk.kind === 'queue'
        ? `*${salon}*\n\nNamaste ${bk.customer_name}, aapka line number #${bk.queue_no} cancel kar diya gaya hai. Dobara number lene ke liye is chat mein 2 bhejein.`
        : `*${salon}*\n\nNamaste ${bk.customer_name}, aapki booking (${svc}, ${istString(bk.starts_at)}) cancel kar di gayi hai. Naya time lene ke liye is chat mein message karein.`;
    } else {
      msg = `*${salon}*\n\nDhanyavaad ${bk.customer_name}! Aapka bill: Rs ${patch.paid_amount} (${patch.payment_method === 'upi' ? 'UPI' : 'Cash'}). Phir milenge.`;
    }
    try { await sendText(bk.customer_phone, msg); customer_notified = true; } catch (e) { console.error('customer notify failed', e.message); }
  }
  if (!quiet && changed && bk.kind === 'queue' && bk.status === 'confirmed' && ['done', 'cancelled'].includes(b.status)) await nextUp(bk, S).catch((e) => console.error('nextUp failed', e.message));
  return { ok: true, customer_notified, queue_no: bk.queue_no, status: b.status };
}

// Line aage badhi: ab jinki baari aa rahi hai unhe batao (har insaan ko max 2 message: "1 log aage", "ab aapki baari")
async function nextUp(done, S) {
  const rows = await sb(`bookings?kind=eq.queue&queue_date=eq.${done.queue_date}&status=eq.confirmed&select=customer_name,customer_phone,queue_no,source&order=queue_no.asc&limit=2`);
  const salon = salonName(S);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.queue_no < done.queue_no || r.source === 'walkin') continue;
    const msg = i === 0
      ? `*${salon}*\n\nNamaste ${r.customer_name}, ab aapki baari hai (#${r.queue_no}). Kripya salon par aa jaiye.`
      : `*${salon}*\n\nNamaste ${r.customer_name}, aapke aage sirf 1 log hai (#${r.queue_no}). Salon ke paas pahunch jaiye.`;
    try { await sendText(r.customer_phone, msg); } catch (e) { console.error('nextUp send failed', e.message); }
  }
}

// ---- admin helpers (WhatsApp commands + dashboard) ----
export async function adminOverview() {
  const today = istDate();
  const [pendQ, line, pendC, done] = await Promise.all([
    sb(`bookings?kind=eq.queue&queue_date=eq.${today}&status=eq.pending&select=id,queue_no,customer_name,services(name)&order=queue_no.asc`),
    sb(`bookings?kind=eq.queue&queue_date=eq.${today}&status=eq.confirmed&select=id,queue_no,customer_name,services(name)&order=queue_no.asc`),
    sb(`bookings?kind=eq.scheduled&status=eq.pending&starts_at=gte.${encodeURIComponent(new Date(Date.now() - 3600000).toISOString())}&select=id,customer_name,starts_at,services(name)&order=starts_at.asc&limit=15`),
    sb(`bookings?status=eq.done&starts_at=gte.${encodeURIComponent(new Date(Date.now() - 86400000).toISOString())}&select=id,starts_at`),
  ]);
  const served = done.filter((x) => istDate(new Date(x.starts_at)) === today).length;
  return { today, pendQ, line, pendC, served };
}

// "7" = aaj ka line number 7, "a1b2c3" = custom booking ka code
export async function findByRef(ref) {
  ref = String(ref || '').trim().toLowerCase();
  const sel = 'id,status,kind,queue_no,customer_name,services(name)';
  if (/^\d{1,4}$/.test(ref)) {
    const [b] = await sb(`bookings?kind=eq.queue&queue_date=eq.${istDate()}&queue_no=eq.${Number(ref)}&select=${sel}`);
    return b || null;
  }
  if (/^[0-9a-f]{4,8}$/.test(ref)) {
    const rows = await sb(`bookings?status=in.(pending,confirmed)&select=${sel}&order=created_at.desc&limit=300`);
    const m = rows.filter((x) => x.id.startsWith(ref));
    return m.length === 1 ? m[0] : null;
  }
  return null;
}

export async function setClosedState({ closed, message, until, notice }) {
  const patch = { updated_at: new Date().toISOString() };
  if (closed !== undefined) { patch.is_closed = !!closed; patch.closed_message = closed ? (message || null) : null; patch.closed_until = closed ? (until || null) : null; }
  if (notice !== undefined) patch.notice_text = notice || null;
  await sb('settings?id=eq.1', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
}
