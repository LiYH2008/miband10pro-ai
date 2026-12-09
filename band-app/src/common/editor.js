/**
 * 跨页面文本编辑中转。
 *
 * 手环屏幕太小，聊天页和设置页都不再内嵌键盘，统一跳到 pages/textinput：
 * beginEdit() 写入待编辑文本与来源字段，textinput 页保存后写回 saved 标记，
 * 来源页在 onShow 里 consumeEdit() 取回。
 */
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

/** 打开输入页前调用：field 用于来源页识别，label 显示在标题下 */
export async function beginEdit(text, field, label) {
  await set(KEY_TEXT, text || '');
  await set(KEY_FIELD, field || '');
  await set(KEY_LABEL, label || '输入');
  await set(KEY_SAVED, '0');
}

/** 输入页读取 */
export async function readEdit() {
  const text = await get(KEY_TEXT);
  const field = await get(KEY_FIELD);
  const label = await get(KEY_LABEL);
  return { text, field, label };
}

/** 输入页点“完成” */
export async function finishEdit(text) {
  await set(KEY_TEXT, text || '');
  await set(KEY_SAVED, '1');
}

/** 输入页点“取消” */
export async function cancelEdit() {
  await set(KEY_SAVED, '0');
}

/** 来源页 onShow 调用：只有 saved=1 才返回内容，并立即清掉标记 */
export async function consumeEdit() {
  const saved = await get(KEY_SAVED);
  if (saved !== '1') return { saved: false, text: '', field: '', label: '' };
  const text = await get(KEY_TEXT);
  const field = await get(KEY_FIELD);
  const label = await get(KEY_LABEL);
  await set(KEY_SAVED, '0');
  return { saved: true, text, field, label };
}
