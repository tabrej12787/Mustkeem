// Chhota HTTP API (Vercel ka /api/wa aur /api/... isi se baat karte hain). Har route par secret token zaroori.
import crypto from 'crypto';

function sameToken(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 20000) throw new Error('too big'); chunks.push(c); }
  const t = Buffer.concat(chunks).toString('utf8');
  return t ? JSON.parse(t) : {};
}

export function createHandler({ manager, token }) {
  return async (req, res) => {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    try {
      const path = new URL(req.url, 'http://x').pathname;
      if (req.method === 'GET' && path === '/health') return send(200, { ok: true });
      if (!sameToken(req.headers['x-bot-token'], token)) return send(401, { error: 'unauthorized' });

      if (req.method === 'GET' && path === '/status') return send(200, manager.getStatus());
      if (req.method === 'GET' && path === '/qr') return send(200, { qr: manager.getQr(), ...manager.getStatus() });

      if (req.method === 'POST') {
        const b = await readJson(req);
        if (path === '/send') {
          if (!b.to || !b.text) return send(400, { error: 'to aur text chahiye' });
          if (manager.getStatus().state !== 'open') return send(503, { error: 'WhatsApp connected nahi hai' });
          await manager.send(b.to, b.text); return send(200, { ok: true });
        }
        if (path === '/pair') return send(200, { code: await manager.requestPair(b.phone) });
        if (path === '/logout') { await manager.logout(); return send(200, { ok: true }); }
      }
      return send(404, { error: 'not found' });
    } catch (e) {
      return send(400, { error: e.message || 'error' });
    }
  };
}
