// QR-linked WhatsApp bot server. Hamesha chalne wali jagah (Render/Railway/VPS) par chalayein.
import http from 'http';
import { setTransport } from '../lib/shared.js';
import { handleMessage, handleNonText } from '../lib/chatbot.js';
import { createManager } from './manager.js';
import { createHandler } from './api.js';

const token = process.env.WA_BOT_TOKEN || '';
if (token.length < 16) { console.error('WA_BOT_TOKEN set karein (kam se kam 16 akshar ka lamba random secret)'); process.exit(1); }
for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) if (!process.env[k]) { console.error('Missing env ' + k); process.exit(1); }

const manager = createManager({
  authDir: process.env.AUTH_DIR || './auth',
  onMessage: async (p, reply) => (p.kind === 'text' ? handleMessage(p.from, p.name, p.text, reply) : handleNonText(p.from, reply)),
});

// Booking/assign ke notifications bhi isi linked number se jayenge
setTransport((to, text) => manager.send(to, text));

const server = http.createServer(createHandler({ manager, token }));
server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('wa-bot chal raha hai, port', process.env.PORT || 3000));
manager.start().catch((e) => { console.error('start failed', e); process.exit(1); });

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(); process.exit(0); });
