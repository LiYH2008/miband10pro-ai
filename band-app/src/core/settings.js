import { storageGet, storageSet } from './storage.js';

const KEY_SETTINGS = 'liyh_ai_settings_v1';

const DEFAULT_SYSTEM_PROMPT =
  '你是运行在小米手环上的 AI 助手。屏幕很小，回答要简洁直接，一般不超过 120 字；除非用户要求详细展开。';

const DEFAULT_SETTINGS = {
  endpoint: 'openai',
  baseUrl: 'https://api.openai.com',
  apiKey: '',
  model: 'gpt-4o-mini',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
};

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
