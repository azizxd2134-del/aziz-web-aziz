import { HEX_COLOR_REGEX } from './validation';

export function applyThemeCssVars(theme?: {
  bgPrimary?: string;
  bgSecondary?: string;
  bgDark?: string;
  accent?: string;
  accentHover?: string;
  textPrimary?: string;
  borderColor?: string;
  callBg?: string;
  whatsappBg?: string;
}) {
  if (typeof document === 'undefined' || !theme) return;
  const root = document.documentElement.style;
  const entries: Array<[string, string | undefined]> = [
    ['--del-bg-primary', theme.bgPrimary],
    ['--del-bg-secondary', theme.bgSecondary],
    ['--del-bg-dark', theme.bgDark],
    ['--del-accent', theme.accent],
    ['--del-accent-hover', theme.accentHover],
    ['--del-text', theme.textPrimary],
    ['--del-border', theme.borderColor],
    ['--del-call-bg', theme.callBg],
    ['--del-wa-bg', theme.whatsappBg],
  ];
  for (const [cssVar, value] of entries) {
    if (value && HEX_COLOR_REGEX.test(value.trim())) {
      root.setProperty(cssVar, value.trim());
    }
  }
}
