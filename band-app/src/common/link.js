/**
 * 互联通道单例（兼容 AstroBox interconn 协议）。
 *
 * AstroBox 侧（FetchBridge / 自定义插件）按 `{ tag, ...payload }` 分发消息；
 * 双方首次通信前要做一次 `__hs__` 握手，否则插件侧的 send 会一直等握手。
 * 本文件统一负责握手、消息规范化与发送，业务层只关心 payload。
 */
import interconnect from '@system.interconnect';

let conn = null;
const handlers = [];

function normalize(raw) {
  if (raw && typeof raw.data === 'string') {
    try {
      return JSON.parse(raw.data);
    } catch (e) {
      return null;
    }
  }
  if (raw && raw.data && typeof raw.data === 'object') return raw.data;
  if (raw && typeof raw === 'object' && (raw.tag || raw.type)) return raw;
  return null;
}

function replyHandshake(count) {
  if (count >= 2) return;
  const c = ensureLink();
  if (!c) return;
  try {
    c.send({ data: { tag: '__hs__', count: count + 1 } });
  } catch (e) {}
}

function dispatch(raw) {
  const msg = normalize(raw);
  if (!msg) return;
  if (msg.tag === '__hs__') {
    replyHandshake(Number(msg.count) || 0);
    return;
  }
  for (const fn of handlers) {
    try {
      fn(msg);
    } catch (e) {}
  }
}

export function ensureLink() {
  if (conn) return conn;
  try {
    conn = interconnect.instance();
    conn.onmessage = dispatch;
    conn.onopen = () => {};
    conn.onclose = () => {
      conn = null;
    };
    conn.onerror = () => {};
  } catch (e) {
    conn = null;
  }
  return conn;
}

export function subscribe(fn) {
  ensureLink();
  handlers.push(fn);
  return () => {
    const i = handlers.indexOf(fn);
    if (i >= 0) handlers.splice(i, 1);
  };
}

/** 发送一条消息；payload 必须是对象，由宿主序列化成 JSON。 */
export function send(msg) {
  return new Promise((resolve, reject) => {
    const c = ensureLink();
    if (!c) {
      reject(new Error('互联通道不可用'));
      return;
    }
    let done = false;
    const ok = () => {
      if (!done) {
        done = true;
        resolve(true);
      }
    };
    try {
      c.send({
        data: msg,
        success: ok,
        fail: () => {
          if (!done) {
            done = true;
            reject(new Error('互联消息发送失败'));
          }
        },
        complete: ok,
      });
    } catch (e) {
      reject(e);
      return;
    }
    // 部分固件不回调 success/fail，兜底避免异步流程卡死
    setTimeout(ok, 400);
  });
}

export function linkReady() {
  return !!ensureLink();
}
