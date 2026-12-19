// Official WhatsApp Cloud API webhook (sirf tab jab QR-bot use nahi kar rahe). Logic lib/chatbot.js mein hai.
import { sendText, validSignature, readRaw } from '../../lib/shared.js';
import { handleMessage, handleNonText } from '../../lib/chatbot.js';

export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  if (req.method === 'GET') {
    const q = req.query;
    const ok = q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === process.env.WHATSAPP_VERIFY_TOKEN;
    return ok ? res.status(200).send(q['hub.challenge']) : res.status(403).send('forbidden');
  }
  if (req.method !== 'POST') return res.status(405).end();

  const raw = await readRaw(req);
  if (!validSignature(raw, req.headers['x-hub-signature-256'])) return res.status(401).send('bad signature');

  try {
    const body = JSON.parse(raw.toString('utf8'));
    for (const entry of body.entry || []) for (const change of entry.changes || []) {
      const contacts = change.value?.contacts || [];
      for (const m of change.value?.messages || []) {
        if (m.type !== 'text') { await handleNonText(m.from, sendText); continue; }
        const name = contacts.find((c) => c.wa_id === m.from)?.profile?.name;
        await handleMessage(m.from, name, m.text.body, sendText);
      }
    }
  } catch (e) {
    console.error('webhook error', e);
  }
  return res.status(200).end();
}
