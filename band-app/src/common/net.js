/**
 * 手环联网层：通过 AstroBox 互联通道，由电脑侧 FetchBridge 网桥代发 HTTP。
 *
 * 协议对齐开源实现 leset0ng/interconn-fetch（网桥 FetchBridge 同源）：
 *   请求：{ tag:'fetch', id, url, options:{ method, headers, body } }
 *   响应：{ tag:'fetch', id, resp:{ status, headers, body } }
 * 握手 __hs__ 由 link.js 统一处理。
 *
 * 同时兼容若干别名（type/requestId/statusCode/data.body），便于适配其它网桥。
 */
import { subscribe, send, linkReady } from './link.js';

const TIMEOUT_MS = 90000;

let seq = 0;
let lastExchange = '（暂无请求）';
const pending = new Map();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function initBridge() {
  return linkReady();
}

export function isBridgeReady() {
  return linkReady();
}

export function getLastExchange() {
  return lastExchange;
}

function pickStatus(msg) {
  const r = msg.resp || (msg.data && msg.data.resp) || {};
  const list = [r.status, msg.status, msg.statusCode, msg.status_code];
  for (const c of list) {
    const n = Number(c);
    if (n) return n;
  }
  return 0;
}

function pickBody(msg) {
  const r = msg.resp || (msg.data && msg.data.resp) || {};
  let body = r.body;
  if (body === undefined) body = msg.body;
  if (body === undefined) body = msg.bodyText;
  if (body === undefined) body = msg.text;
  if (body === undefined) body = msg.data;
  if (body && typeof body === 'object') {
    // FetchBridge 正常返回字符串；对象兜底转成 JSON 文本
    try {
      return JSON.stringify(body);
    } catch (e) {
      return String(body);
    }
  }
  return body === undefined || body === null ? '' : String(body);
}

subscribe((msg) => {
  if (msg.tag && msg.tag !== 'fetch') return;
  const id = msg.id !== undefined ? msg.id : msg.requestId !== undefined ? msg.requestId : msg.request_id;
  if (id === undefined) return;
  const waiter = pending.get(String(id));
  if (!waiter) return;

  clearTimeout(waiter.timer);
  pending.delete(String(id));

  const status = pickStatus(msg);
  const body = pickBody(msg);
  lastExchange = `#${id} ${status || 'ERR'} ${String(body).slice(0, 200)}`;

  if (msg.type === 'fetch_error' || msg.ok === false || (status && status >= 400)) {
    waiter.reject(new Error(`网桥返回 ${status || '错误'}：${String(body).slice(0, 150)}`));
    return;
  }
  waiter.resolve({ status: status || 200, body });
});

async function sendWithRetry(payload) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await send(payload);
      return;
    } catch (e) {
      lastErr = e;
      await delay(700);
    }
  }
  throw lastErr || new Error('互联消息发送失败');
}

/**
 * 发起一次 HTTP 请求，由电脑侧网桥代发。
 * @returns {Promise<{status:number, body:string}>}
 */
export function request({ url, method = 'GET', headers = {}, body = '' }) {
  if (!url) return Promise.reject(new Error('请求地址为空'));
  const id = `f${++seq}-${Date.now()}`;
  const payload = {
    tag: 'fetch',
    id,
    url,
    options: {
      method,
      headers,
      body,
    },
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('请求超时（90 秒），请确认 FetchBridge 已监听本应用（com.liyh.aichat）'));
    }, TIMEOUT_MS);

    // 先登记再发送，避免响应比登记更快到达
    pending.set(id, { resolve, reject, timer });

    sendWithRetry(payload).catch((e) => {
      clearTimeout(timer);
      pending.delete(id);
      reject(e);
    });
  });
}
