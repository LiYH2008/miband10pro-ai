/**
 * 应用设置：端点类型、基础地址、密钥、模型、系统提示词。
 * 存储在手环本地（system.storage），不经过任何第三方服务器。
 */
import storage from '@system.storage';

const KEY_SETTINGS = 'liyh_ai_settings_v1';
const KEY_CHAT = 'liyh_ai_chat_v1';
export const CHAT_HISTORY_LIMIT = 30;

export const DEFAULT_SYSTEM_PROMPT =
  '你是运行在小米手环上的 AI 助手。屏幕很小，回答要简洁直接，一般不超过 120 字；除非用户要求详细展开。';

export const DEFAULT_SETTINGS = {
  endpoint: 'openai', // 'openai' | 'responses'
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
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  return storageSet(KEY_SETTINGS, settings);
}

export async function loadChat() {
  const raw = await storageGet(KEY_CHAT);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

export function saveChat(messages) {
  // 只保留最近 30 条，避免占满手环存储
  const tail = messages.slice(-CHAT_HISTORY_LIMIT).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  return storageSet(KEY_CHAT, tail);
}

export function clearChat() {
  return storageSet(KEY_CHAT, []);
}
