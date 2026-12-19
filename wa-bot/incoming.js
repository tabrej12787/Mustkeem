// Baileys ka message -> chatbot ke kaam ka simple object. Group/status/purane/apne bheje messages ko chhod deta hai.
const SKIP_KEYS = new Set(['messageContextInfo', 'senderKeyDistributionMessage']);
const userPart = (jid) => String(jid || '').split('@')[0].split(':')[0];

export function parseIncoming(m, nowMs = Date.now()) {
  if (!m?.message || !m.key || m.key.fromMe) return null;
  const jid = m.key.remoteJid || '';
  if (!jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return null;

  const ts = Number(String(m.messageTimestamp ?? 0));
  if (ts && nowMs / 1000 - ts > 120) return null;            // offline ke waqt aaye purane messages ko jawab nahi

  const msg = m.message;
  const keys = Object.keys(msg).filter((k) => !SKIP_KEYS.has(k));
  if (!keys.length || msg.protocolMessage || msg.reactionMessage) return null;

  const text = msg.conversation || msg.extendedTextMessage?.text || msg.buttonsResponseMessage?.selectedDisplayText || msg.listResponseMessage?.title || '';

  // Asli phone number: kabhi remoteJid mein hota hai, kabhi (LID chat) remoteJidAlt mein
  const phoneJid = [m.key.remoteJidAlt, jid].find((j) => j && j.endsWith('@s.whatsapp.net'));
  const from = phoneJid ? userPart(phoneJid) : 'lid' + userPart(jid);

  return { id: m.key.id, jid, from, name: m.pushName || undefined, text, kind: text ? 'text' : 'other' };
}
