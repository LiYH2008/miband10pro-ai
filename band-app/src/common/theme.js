export const APP_VERSION = '1.1.11';
export const APP_VERSION_CODE = 11011;
export const APP_AUTHOR = 'LiYH';

export function getClockText() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}
