import { storageGet, storageSet } from '../core/storage.js';

const KEY_KEYBOARD = 'liyh_ai_keyboard_v1';
let keyboardWrite;

export async function loadKeyboard() {
  if (keyboardWrite) await keyboardWrite;
  const layout = await storageGet(KEY_KEYBOARD);
  return layout === 'T9' ? 'T9' : 'QWERTY';
}

export function saveKeyboard(layout) {
  const write = () => storageSet(KEY_KEYBOARD, layout === 'T9' ? 'T9' : 'QWERTY');
  keyboardWrite = keyboardWrite ? keyboardWrite.then(write) : write();
  return keyboardWrite;
}
