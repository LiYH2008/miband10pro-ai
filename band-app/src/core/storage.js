import storage from '@system.storage';

export function storageGet(key) {
  return new Promise((resolve) => {
    storage.get({
      key,
      success: (val) => resolve(val || ''),
      fail: () => resolve(''),
    });
  });
}

export function storageSet(key, value) {
  return new Promise((resolve) => {
    storage.set({
      key,
      value: typeof value === 'string' ? value : JSON.stringify(value),
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}
