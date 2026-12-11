/**
 * 小米手环 10 Pro / 9 Pro（336x480 AMOLED 方屏）界面设计令牌与通用时钟辅助。
 * 参考 HyperOS 穿戴与无源流沙开源界面规范，同时保留原有导出以兼容模块引用。
 */
export const HYPER = {
  bg: '#000000',
  surface: '#161618',
  card: '#262626',
  cardBorder: '#343436',
  elevated: '#333336',
  accent: '#0D84FF',
  accentSolid: '#0D6EFF',
  accentSoft: '#10243E',
  success: '#25C470',
  successSoft: '#102A1C',
  danger: '#FE2626',
  dangerSoft: '#2A1215',
  dangerText: '#FF7B78',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255, 255, 255, 0.62)',
  textMuted: 'rgba(255, 255, 255, 0.4)',
};

export const MD3 = {
  surface: '#000000',
  surfaceContainer: '#161618',
  surfaceContainerHigh: '#262626',
  surfaceContainerHighest: '#333336',
  primary: '#0D84FF',
  onPrimary: '#FFFFFF',
  primaryContainer: '#0D6EFF',
  onPrimaryContainer: '#FFFFFF',
  secondary: '#E5E5EA',
  secondaryContainer: '#262626',
  onSecondaryContainer: '#FFFFFF',
  tertiary: '#6EB6FF',
  tertiaryContainer: '#10243E',
  error: '#FF7B78',
  errorContainer: '#2A1215',
  onErrorContainer: '#FFDAD6',
  onSurface: '#FFFFFF',
  onSurfaceVariant: 'rgba(255, 255, 255, 0.62)',
  outline: '#8E8E93',
  outlineVariant: '#343436',
};

export const SCREEN_W = 336;
export const SCREEN_H = 480;

export const APP_NAME = '腕上AI';
export const APP_VERSION = '1.1.7';
export const APP_VERSION_CODE = 11007;
export const APP_AUTHOR = 'LiYH';

export function getClockText() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}
