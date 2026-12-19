// Pehli baar owner ka account banane ke liye (public/setup.html). Sirf tab chalta hai jab koi owner bana hi na ho,
// aur Vercel ke SETUP_CODE ke saath. Owner ban jaane ke baad ye hamesha ke liye band ho jata hai.
import crypto from 'crypto';
import { sb, authAdmin, UserErr, bodyOf } from '../lib/shared.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export default async function handler(req, res) {
  try {
    const owners = await sb('profiles?role=eq.owner&select=id&limit=1');
    if (req.method === 'GET') return res.status(200).json({ needs_setup: owners.length === 0, code_required: true });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (owners.length) throw new UserErr('Setup ho chuka hai. Ab login karein.');

    const expected = process.env.SETUP_CODE || '';
    if (expected.length < 6) throw new UserErr('Vercel ki Environment Variables mein SETUP_CODE set nahi hai (kam se kam 6 akshar).');
    const b = bodyOf(req);
    if (!same(b.code, expected)) throw new UserErr('Setup code galat hai.');

    const name = String(b.full_name || '').trim().slice(0, 80);
    if (!name) throw new UserErr('Apna naam likhein');
    if (!EMAIL.test(String(b.email || ''))) throw new UserErr('Sahi email likhein');
    if (String(b.password || '').length < 8) throw new UserErr('Password kam se kam 8 akshar ka rakhein');

    const u = await authAdmin('users', 'POST', { email: String(b.email).trim(), password: b.password, email_confirm: true });
    try {
      await sb('profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: u.id, role: 'owner', full_name: name }) });
    } catch (e) {
      await authAdmin('users/' + u.id, 'DELETE').catch(() => {});
      throw new UserErr('Database tayyar nahi hai. Pehle supabase/setup-all.sql Run karein.');
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e instanceof UserErr) return res.status(400).json({ error: e.message });
    console.error('setup error', e);
    return res.status(500).json({ error: 'Database se connect nahi ho paya. Pehle supabase/setup-all.sql Run karein aur Vercel env check karein.' });
  }
}
