import device from '@system.device';

let modelCheck;

export function getBandModel() {
  if (!modelCheck) {
    modelCheck = new Promise((resolve) => {
      const finish = (supported) => {
        clearTimeout(timer);
        resolve(supported);
      };
      const timer = setTimeout(() => finish('未知设备'), 1500);
      try {
        device.getInfo({
          success(info) {
            const identifiers = [info && info.model, info && info.product];
            for (const value of identifiers) {
              const name = String(value || '').toLowerCase().replace(/[\s_-]/g, '');
              if (/^(?:miwear\.watch\.)?q66(?:cn|tc|nfc|gln?|global)?$/.test(name)
                || /^(?:(?:xiaomi|mi)?(?:smart)?band|小米手环)11(?:nfc|nfc版)?$/.test(name)
                || name === 'm2616b1' || name === 'm2617b1') return finish('手环 11');
              if (/^(?:miwear\.watch\.)?n67(?:cn|gl|global)?$/.test(name)
                || /^(?:xiaomi|mi)?(?:smart)?band9pro$/.test(name)
                || name === '小米手环9pro' || name === 'm2401b1') return finish('9 Pro');
              if (/^(?:miwear\.watch\.)?p67(?:cn|tc|gln?|global)?$/.test(name)
                || /^(?:xiaomi|mi)?(?:smart)?band10pro$/.test(name)
                || name === '小米手环10pro' || name === 'm2551b1' || name === 'm2553b1') return finish('10 Pro');
            }
            finish('未知设备');
          },
          fail: () => finish('未知设备'),
        });
      } catch {
        finish('未知设备');
      }
    }).then(model => {
      if (model === '未知设备') modelCheck = undefined;
      return model;
    });
  }
  return modelCheck;
}
