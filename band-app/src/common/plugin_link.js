/**
 * 与 AstroBox 插件（腕上AI 伴侣）的配置通道。
 *
 * 插件 -> 手环：
 *   { type:'ai_config_push', config:{ endpoint, baseUrl, apiKey, model, systemPrompt } }
 *   { type:'ai_config_pull' }
 *   { type:'ai_ping' }
 * 手环 -> 插件：
 *   { type:'ai_config_ack', ok:true, message:'已保存到本机' }
 *   { type:'ai_config', config:{...} }
 *   { type:'ai_pong', versionCode, versionName }
 */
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

// 只在聊天页前台存活期间持续报到：插件可能晚于应用启动才进入握手，
// 单次报到容易错过；周期性报到可确保插件挂起推送后一定能被唤醒。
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

    // 快应用主动报到，让插件即使收不到下行 ping 也能确认应用已启动。
    if (msg.type === 'app_hello_ack') {
      return;
    }

    // AstroBox 插件自定义握手：插件启动快应用后会持续发 hs_ping，
    // 只有收到 hs_pong 才认为 JS 侧已就绪，随后才发送配置。
    if (msg.type === 'hs_ping') {
      let s = {};
      try { s = await loadSettings(); } catch (e) {}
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
      try { s = await loadSettings(); } catch (e) {}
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

/** 页面重新进入前台时补发报到，避免插件重启或通道晚建立后互相等待。 */
export function announcePresence() {
  startAppHello();
  sendAppHello();
}

/** 页面销毁或进入后台时停止报到，避免后台常驻耗电。 */
export function stopPluginLinkHello() {
  stopAppHello();
}
