import storage from '@system.storage';

const KEY_TEXT = 'liyh_ai_edit_text_v1';
const KEY_SAVED = 'liyh_ai_edit_saved_v1';
const KEY_FIELD = 'liyh_ai_edit_field_v1';
const KEY_LABEL = 'liyh_ai_edit_label_v1';

function get(key) {
  return new Promise((resolve) => {
    storage.get({
      key,
      success: (val) => resolve(val || ''),
      fail: () => resolve(''),
    });
  });
}

function set(key, value) {
  return new Promise((resolve) => {
    storage.set({
      key,
      value: String(value == null ? '' : value),
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

export async function beginEdit(text, field, label) {
  await set(KEY_TEXT, text || '');
  await set(KEY_FIELD, field || '');
  await set(KEY_LABEL, label || '输入');
  await set(KEY_SAVED, '0');
}

export async function readEdit() {
  const text = await get(KEY_TEXT);
  const field = await get(KEY_FIELD);
  const label = await get(KEY_LABEL);
  return { text, field, label };
}

export async function finishEdit(text) {
  await set(KEY_TEXT, text || '');
  await set(KEY_SAVED, '1');
}

export async function cancelEdit() {
  await set(KEY_SAVED, '0');
}

export async function consumeEdit() {
  const saved = await get(KEY_SAVED);
  if (saved !== '1') return { saved: false, text: '', field: '', label: '' };
  const text = await get(KEY_TEXT);
  const field = await get(KEY_FIELD);
  const label = await get(KEY_LABEL);
  await set(KEY_SAVED, '0');
  return { saved: true, text, field, label };
}
