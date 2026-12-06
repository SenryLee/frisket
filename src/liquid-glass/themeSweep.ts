/**
 * themeSweep.ts —— Turn 动词原语（主题切换波浪转场）
 * 调用 liquidglass.onemorethink.dev 的 sweepPage，为 Frisket 四套内置主题
 * 匹配四色波浪尾迹；在关闭动效、强制不透明或无 View Transition / WebGL2 时
 * 自动零延迟直切，绝不阻塞主题切换。
 */
import { sweepFrom, sweepPage } from './vendor/glass-sweep'

const THEME_PALETTES: Record<string, readonly [string, string, string, string]> = {
  ink: ['#1a2744', '#2f6feb', '#93c5fd', '#fbfaf7'],
  graphite: ['#0f172a', '#2563eb', '#7ab8ff', '#e8e6e3'],
  sepia: ['#6b3a1a', '#a8542a', '#e8b382', '#f5efe1'],
  'neon-glass': ['#064e3b', '#7df9c7', '#c77dff', '#f4fbff'],
}

export function switchThemeWithSweep(
  themeId: string,
  apply: () => void,
  trigger?: Element | null,
): void {
  if (typeof document === 'undefined') {
    apply()
    return
  }
  const root = document.documentElement
  const noMotion =
    root.dataset.motion === 'off' ||
    root.dataset.forceOpaque === 'true' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (noMotion) {
    apply()
    return
  }

  const colors = THEME_PALETTES[themeId] ?? THEME_PALETTES.ink
  const origin = trigger
    ? sweepFrom(trigger, 'top')
    : { from: 'top' as const, at: { x: window.innerWidth / 2, y: 24 } }

  try {
    const started = sweepPage({
      ...origin,
      colors,
      work: Promise.resolve(),
      change: apply,
    })
    if (started === false) apply()
  } catch {
    apply()
  }
}
