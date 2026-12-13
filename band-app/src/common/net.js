import { subscribe, send } from './link.js';

const TIMEOUT_MS = 90000;

let seq = 0;
let lastExchange = '（暂无请求）';
const pending = new Map();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getLastExchange() {
  return lastExchange;
}

function pickStatus(msg) {
  const r = msg.resp || (msg.data && msg.data.resp) || {};
  const list = [r.status, r.statusCode, r.status_code, msg.status, msg.statusCode, msg.status_code];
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

    try {
      return JSON.stringify(body);
    } catch {
      return String(body);
    }
  }
  return body === undefined || body === null ? '' : String(body);
}

subscribe((msg) => {
  if (msg.tag && msg.tag !== 'fetch') return;
  const id = msg.id !== undefined ? msg.id : msg.requestId !== undefined ? msg.requestId : msg.request_id;
  if (id === undefined) return;
  const key = String(id);
  const waiter = pending.get(key);
  if (!waiter) return;

  clearTimeout(waiter.timer);
  pending.delete(key);

  const status = pickStatus(msg);
  const body = pickBody(msg);
  const response = msg.resp || (msg.data && msg.data.resp) || {};
  const responsePreview = waiter.diagnostic ? '' : ` ${body.slice(0, 200)}`;
  lastExchange = `FetchBridge #${id} ${status || 'ERR'}${responsePreview}`;

  if (status < 400 && (msg.type === 'fetch_error' || msg.ok === false || response.ok === false)) {
    waiter.reject(bridgeError('bridge_error', `网桥转发失败：${body.slice(0, 150)}`));
    return;
  }
  waiter.resolve({ status: status || 200, body });
});

function bridgeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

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

export function request({ url, method = 'GET', headers = {}, body = '', diagnostic = false }) {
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
      lastExchange = `FetchBridge #${id} 等待响应超时`;
      reject(bridgeError('no_response', 'FetchBridge 请求超时（90 秒），请检查 AstroBox 连接和监听状态'));
    }, TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer, diagnostic });

    sendWithRetry(payload).catch((e) => {
      if (!pending.has(id)) return;
      clearTimeout(timer);
      pending.delete(id);
      lastExchange = `FetchBridge #${id} 互联发送失败`;
      reject(bridgeError('send_failed', e && e.message ? e.message : '互联消息发送失败'));
    });
  });
}
