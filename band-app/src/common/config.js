import storage from '@system.storage';

const KEY_SETTINGS = 'liyh_ai_settings_v1';
const KEY_CHAT = 'liyh_ai_chat_v1';
export const CHAT_HISTORY_LIMIT = 30;

const DEFAULT_SYSTEM_PROMPT =
  '你是运行在小米手环上的 AI 助手。屏幕很小，回答要简洁直接，一般不超过 120 字；除非用户要求详细展开。';

const DEFAULT_SETTINGS = {
  endpoint: 'openai',
  baseUrl: 'https://api.openai.com',
  apiKey: '',
  model: 'gpt-4o-mini',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
};

function storageGet(key) {
  return new Promise((resolve) => {
    storage.get({
      key,
      success: (val) => resolve(val || ''),
      fail: () => resolve(''),
    });
  });
}

function storageSet(key, value) {
  return new Promise((resolve) => {
    storage.set({
      key,
      value: typeof value === 'string' ? value : JSON.stringify(value),
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

export async function loadSettings() {
  const raw = await storageGet(KEY_SETTINGS);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  return storageSet(KEY_SETTINGS, settings);
}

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

export async function loadChat(id) {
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
