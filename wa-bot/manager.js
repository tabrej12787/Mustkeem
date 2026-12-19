// WhatsApp (linked device) connection: QR ya pairing code se login, auto-reconnect, safe sending.
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import fs from 'fs/promises';
import { parseIncoming } from './incoming.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.floor(Math.random() * (b - a));

export function createManager({ authDir, onMessage, log = console }) {
  const logger = pino({ level: 'silent' });
  let sock = null, state = 'starting', qr = null, number = null, lastError = null;
  let timer = null, retry = 0, starting = false;
  const seen = new Set();
  const hits = new Map();                  // sender -> recent message times (spam rokne ke liye)
  let sendQueue = Promise.resolve();

  const digits = (id) => String(id || '').split('@')[0].split(':')[0];

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => start().catch((e) => { lastError = e.message; schedule(10000); }), ms); }

  async function wipeAuth() { await fs.rm(authDir, { recursive: true, force: true }); }

  function tooFast(from) {
    const now = Date.now(), arr = (hits.get(from) || []).filter((t) => now - t < 60000);
    arr.push(now); hits.set(from, arr);
    if (hits.size > 2000) hits.clear();
    return arr.length > 8;                 // 1 minute mein 8 se zyada message = ignore
  }

  async function start() {
    if (starting) return; starting = true;
    try {
      try { sock?.end?.(undefined); } catch (e) {}
      const { state: auth, saveCreds } = await useMultiFileAuthState(authDir);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({}));
      const s = makeWASocket({ ...(version ? { version } : {}), auth, logger, browser: Browsers.macOS('Chrome'), markOnlineOnConnect: false, syncFullHistory: false });
      sock = s; state = 'connecting'; qr = null;
      s.ev.on('creds.update', saveCreds);

      s.ev.on('connection.update', async (u) => {
        if (s !== sock) return;
        if (u.qr) { qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 }); state = 'qr'; }
        if (u.connection === 'open') { state = 'open'; qr = null; retry = 0; lastError = null; number = digits(s.user?.id); log.log('WhatsApp connected:', number); }
        if (u.connection === 'close') {
          const code = u.lastDisconnect?.error?.output?.statusCode;
          lastError = u.lastDisconnect?.error?.message || null; qr = null; number = null;
          if (code === DisconnectReason.loggedOut) {
            state = 'logged_out'; log.log('Logged out - auth saaf, naya QR banega');
            await wipeAuth(); schedule(1500);
          } else {
            state = 'reconnecting'; schedule(Math.min(30000, 2000 * 2 ** retry++));
          }
        }
      });

      s.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' || s !== sock) return;
        for (const m of messages) {
          try {
            const p = parseIncoming(m);
            if (!p || seen.has(p.id)) continue;
            seen.add(p.id); if (seen.size > 1000) seen.delete(seen.values().next().value);
            if (tooFast(p.from)) continue;
            const reply = async (_to, text) => { await s.sendPresenceUpdate('composing', p.jid).catch(() => {}); await sleep(jitter(600, 1400)); await enqueue(p.jid, text); };
            await onMessage(p, reply);
          } catch (e) { log.error('incoming error', e); }
        }
      });
    } finally { starting = false; }
  }

  // Sab outgoing messages ek ek karke, beech mein chhota gap (ban ka khatra kam)
  function enqueue(jid, text) {
    const job = sendQueue.then(async () => {
      if (state !== 'open' || !sock) throw new Error('WhatsApp connected nahi hai');
      await sock.sendMessage(jid, { text });
      await sleep(jitter(500, 1100));
    });
    sendQueue = job.catch(() => {});
    return job;
  }

  async function send(to, text) {
    const jid = String(to).includes('@') ? String(to) : `${String(to).replace(/\D/g, '')}@s.whatsapp.net`;
    return enqueue(jid, String(text).slice(0, 3500));
  }

  async function requestPair(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length < 10 || d.length > 15) throw new Error('Number sahi nahi hai');
    if (state === 'open') throw new Error('Number pehle se connected hai. Naya link karne ke liye pehle Disconnect karein.');
    for (let i = 0; i < 30 && !(sock && (state === 'qr' || state === 'connecting')); i++) await sleep(500);
    if (!sock || sock.authState?.creds?.registered) throw new Error('Abhi connection ready nahi hai, thodi der baad try karein');
    const code = await sock.requestPairingCode(d);
    return String(code).replace(/^(.{4})(.{4})$/, '$1-$2');
  }

  async function logout() {
    const old = sock; sock = null; state = 'starting'; qr = null; number = null;
    try { await Promise.race([old?.logout(), sleep(4000)]); } catch (e) {}      // band connection par logout atak sakta hai
    try { old?.end?.(undefined); } catch (e) {}
    await wipeAuth(); schedule(500);
  }

  return {
    start,
    send, requestPair, logout,
    getStatus: () => ({ state, number, hasQr: !!qr, lastError }),
    getQr: () => qr,
    _socket: () => sock,          // sirf test ke liye
  };
}
