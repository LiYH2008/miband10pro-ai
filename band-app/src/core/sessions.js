import { storageGet, storageSet } from './storage.js';

const KEY_CHAT = 'liyh_ai_chat_v1';
export const CHAT_HISTORY_LIMIT = 30;

const KEY_ACTIVE = 'liyh_ai_active_v1';

export async function activeChat() {
  const value = await storageGet(KEY_ACTIVE);
  return value === '2' || value === '3' ? Number(value) : 1;
}

export function selectChat(id) {
  return storageSet(KEY_ACTIVE, String(id));
}

function chatKey(id) {
  return id === 1 ? KEY_CHAT : KEY_CHAT + '_' + id;
}

async function loadChat(id) {
  const raw = await storageGet(chatKey(id));
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveChat(id, messages, failed = '') {
  const tail = messages.slice(-CHAT_HISTORY_LIMIT).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  if (failed) tail.push({ role: 'failed', content: failed });
  return storageSet(chatKey(id), tail);
}

export async function readSession(id) {
  const rows = await loadChat(id);
  const history = [];
  let failed = '';
  for (const row of rows) {
    if (!row || !row.content) continue;
    if (row.role === 'user' || row.role === 'failed') {
      failed = row.content;
    } else if (row.role === 'assistant') {
      if (failed) history.push({ role: 'user', content: failed });
      history.push(row);
      failed = '';
    }
  }
  return { history: history.slice(-CHAT_HISTORY_LIMIT), failed };
}
