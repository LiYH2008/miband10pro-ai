import { subscribe, send } from './link.js';
import { loadSettings, saveSettings } from './config.js';
import { APP_VERSION, APP_VERSION_CODE } from './theme.js';

let inited = false;
let onConfigApplied = null;
let helloTimer = null;

function sendAppHello() {
  send({
    type: 'app_hello',
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
  }).catch(() => {});
}

function startAppHello() {
  if (helloTimer) return;
  sendAppHello();
  helloTimer = setInterval(sendAppHello, 2500);
}

function stopAppHello() {
  if (helloTimer) {
    clearInterval(helloTimer);
    helloTimer = null;
  }
}

function pickConfig(src) {
  const c = src && typeof src === 'object' ? src : {};
  return {
    endpoint: c.endpoint === 'responses' ? 'responses' : 'openai',
    baseUrl: String(c.baseUrl || ''),
    apiKey: String(c.apiKey || ''),
    model: String(c.model || ''),
    systemPrompt: String(c.systemPrompt || ''),
  };
}

export function initPluginLink(onApplied) {
  if (onApplied) onConfigApplied = onApplied;
  if (inited) return;
  inited = true;

  subscribe(async (msg) => {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'app_hello_ack') {
      return;
    }

    if (msg.type === 'hs_ping') {
      let s = {};
      try { s = await loadSettings(); } catch {}
      await send({
        type: 'hs_pong',
        session: String(msg.session || ''),
        versionName: APP_VERSION,
        versionCode: APP_VERSION_CODE,
        settings: s,
      });
      return;
    }

    if (msg.type === 'ai_config_push') {
      const current = await loadSettings();
      const next = { ...current, ...pickConfig(msg.config) };
      const ok = await saveSettings(next);
      await send({
        type: 'ai_config_ack',
        ok: !!ok,
        message: ok ? '已保存到本机' : '写入本地存储失败',
        versionName: APP_VERSION,
        versionCode: APP_VERSION_CODE,
      });
      if (ok && onConfigApplied) onConfigApplied(next);
      return;
    }

    if (msg.type === 'ai_config_pull') {
      let s = {};
      try { s = await loadSettings(); } catch {}
      await send({ type: 'ai_config', config: s });
      return;
    }

    if (msg.type === 'ai_ping') {
      await send({
        type: 'ai_pong',
        versionName: APP_VERSION,
        versionCode: APP_VERSION_CODE,
      });
    }
  });

  startAppHello();
}

export function announcePresence() {
  startAppHello();
  sendAppHello();
}

export function stopPluginLinkHello() {
  stopAppHello();
}
