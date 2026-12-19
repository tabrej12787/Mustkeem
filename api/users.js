// Owner/admin dashboard se: staff ka login banana, password reset, staff hatana, naya admin (sirf owner).
// POST { action, ... } with Authorization: Bearer <login token>
import { sb, userFromToken, bodyOf, authAdmin, UserErr } from '../lib/shared.js';

const UUID = /^[0-9a-f-]{36}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkCreds(email, password) {
  if (!EMAIL.test(String(email || ''))) throw new UserErr('Sahi email likhein');
  if (String(password || '').length < 8) throw new UserErr('Password kam se kam 8 akshar ka rakhein');
}

async function getStaff(id) {
  if (!UUID.test(String(id || ''))) throw new UserErr('Galat staff');
  const [st] = await sb(`staff?id=eq.${id}&select=id,name,phone,user_id`);
  if (!st) throw new UserErr('Staff nahi mila');
  return st;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const user = await userFromToken(token);
    if (!user?.id) return res.status(401).json({ error: 'Login karein' });
    const [me] = await sb(`profiles?id=eq.${user.id}&select=role`);
    if (!me || !['owner', 'admin'].includes(me.role)) return res.status(403).json({ error: 'Sirf owner/admin' });

    const b = bodyOf(req);

    if (b.action === 'create_login') {
      const st = await getStaff(b.staff_id);
      if (st.user_id) throw new UserErr('Is staff ka login pehle se bana hua hai');
      checkCreds(b.email, b.password);
      const u = await authAdmin('users', 'POST', { email: String(b.email).trim(), password: b.password, email_confirm: true });
      try {
        await sb('profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: u.id, role: 'staff', full_name: st.name, phone: st.phone || null }) });
        await sb(`staff?id=eq.${st.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: u.id }) });
      } catch (e) {
        await authAdmin('users/' + u.id, 'DELETE').catch(() => {});   // adhura login na bache
        throw e;
      }
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'reset_password') {
      const st = await getStaff(b.staff_id);
      if (!st.user_id) throw new UserErr('Is staff ka login bana hi nahi hai');
      if (String(b.password || '').length < 8) throw new UserErr('Password kam se kam 8 akshar ka rakhein');
      await authAdmin('users/' + st.user_id, 'PUT', { password: b.password });
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'delete_staff') {
      const st = await getStaff(b.staff_id);
      if (st.user_id) await authAdmin('users/' + st.user_id, 'DELETE');   // profile apne aap hat jaati hai
      await sb(`staff?id=eq.${st.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return res.status(200).json({ ok: true });
    }

    if (b.action === 'create_admin') {
      if (me.role !== 'owner') throw new UserErr('Naya admin sirf owner bana sakta hai');
      checkCreds(b.email, b.password);
      const name = String(b.full_name || '').trim().slice(0, 80);
      if (!name) throw new UserErr('Admin ka naam likhein');
      const u = await authAdmin('users', 'POST', { email: String(b.email).trim(), password: b.password, email_confirm: true });
      try {
        await sb('profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: u.id, role: 'admin', full_name: name }) });
      } catch (e) {
        await authAdmin('users/' + u.id, 'DELETE').catch(() => {});
        throw e;
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Galat action' });
  } catch (e) {
    if (e instanceof UserErr) return res.status(400).json({ error: e.message });
    console.error('users error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
