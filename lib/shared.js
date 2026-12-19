// Shared server helpers. Sirf Vercel server par chalta hai. Secrets sirf env vars se.
import crypto from 'crypto';

export const GRAPH = 'https://graph.facebook.com/v20.0';

export function env(k) {
  const v = process.env[k];
  if (!v) throw new Error('Missing env ' + k);
  return v;
}

// Service role se Supabase REST (RLS bypass) - sirf server par
export async function sb(path, opts = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(env('SUPABASE_URL') + '/rest/v1/' + path, {
    ...opts,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(opts.headers || {}),
    },
  });
  if (!r.ok) throw new Error('supabase ' + r.status + ' ' + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// Login user ka token check karke user return karta hai
// Dashboard Settings wali row (service role se). Na mile to khaali object.
export async function getSettings() {
  try { const [s] = await sb('settings?id=eq.1&select=*'); return s || {}; } catch (e) { return {}; }
}
// Owner ko notification kis number par jaaye: Settings ka admin number, warna env OWNER_WHATSAPP
export async function adminNumber() {
  const s = await getSettings();
  return s.admin_whatsapp || process.env.OWNER_WHATSAPP || null;
}

export class UserErr extends Error {}

// Supabase Auth admin API (login users banana / password badalna / hatana) - sirf server par
export async function authAdmin(path, method, body) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(env('SUPABASE_URL') + '/auth/v1/admin/' + path, {
    method,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
  if (!r.ok) throw new UserErr(j?.msg || j?.message || j?.error_description || ('Login system error ' + r.status));
  return j;
}

export async function userFromToken(token) {
  if (!token) return null;
  const r = await fetch(env('SUPABASE_URL') + '/auth/v1/user', {
    headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + token },
  });
  return r.ok ? r.json() : null;
}

// Message kis rasta se jaaye:
//  1) bot process ke andar: setTransport() se (QR-linked number)
//  2) Vercel par WA_BOT_URL set ho: QR-bot server ko /send bhejta hai (usi linked number se jata hai)
//  3) warna official Cloud API
let transport = null;
export function setTransport(fn) { transport = fn; }

export async function sendText(to, body) {
  const num = normPhone(to) || String(to || '').replace(/\D/g, '');
  if (!num) return;
  if (transport) return transport(num, body);
  if (process.env.WA_BOT_URL) {
    const r = await fetch(process.env.WA_BOT_URL.replace(/\/$/, '') + '/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bot-token': env('WA_BOT_TOKEN') },
      body: JSON.stringify({ to: num, text: body }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('wa-bot send failed ' + r.status + ' ' + (await r.text()));
    return;
  }
  const r = await fetch(`${GRAPH}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: num, type: 'text', text: { body } }),
  });
  if (!r.ok) console.error('whatsapp send failed', r.status, await r.text());
}

// WhatsApp notification fail ho to booking/assign fail na ho
export async function notify(to, body) {
  try { await sendText(to, body); } catch (e) { console.error('notify failed', e.message); }
}

// 10 digit (6-9 se shuru) -> 91XXXXXXXXXX. +91, 0 prefix, spaces sab chalenge.
export function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) return '91' + d;
  if (d.length === 12 && d.startsWith('91') && /^[6-9]/.test(d[2])) return d;
  return null;
}

export function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Meta webhook signature check
export function validSignature(raw, header) {
  if (!header || !process.env.WHATSAPP_APP_SECRET) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', process.env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function bodyOf(req) {
  return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
}

export function istString(d) {
  return new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}
