/**
 * Vue 3 composable bridging any DOM element to the shared WebGL2 Liquid Glass engine.
 * Single shared WebGL2 context across the entire app, zero GPU cost at rest,
 * zero CLS impact (canvas sits behind host content with pointer-events: none).
 */
import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { drawAround, drawDom } from './vendor/dom-snapshot'
import {
  DESIGN_HEIGHT,
  PULL,
  SPRINGS,
  clamp,
  cohesionSoftness,
  getGlassEngine,
  lerp,
  mixRgb,
  rgbCss,
  setGlassTempo,
  stepSpring,
  surfaceColorOf,
  type GlassView,
  type Rgb,
} from './vendor/engine'

export type LiquidMaterial = 'clear' | 'tinted' | 'frosted'

export interface LiquidGlassOptions {
  material?: LiquidMaterial
  /** True for interactive buttons/toolbars (enables hover wobble, GLOW flash, COHESION). */
  button?: boolean
  /** True to enable rubber-band drag pull on press. */
  pull?: boolean
  /** Tint cover amount for clear/frosted (0..1). */
  tint?: number
  /** Frosted gaussian blur in CSS px (for material="frosted"). */
  blur?: number
  /** Optional CSS selector for backdrop root (defaults to document.body). */
  backdrop?: string
  /** Re-sample backdrop continuously while visible (only for moving backdrops). */
  live?: boolean
  /** Disable WebGL2 rendering dynamically (falls back to CSS styling). */
  disabled?: boolean
}

let tempoInitialized = false
function ensureQuickTempo(): void {
  if (tempoInitialized || typeof document === 'undefined') return
  tempoInitialized = true
  setGlassTempo('quick')
}

function isGlassSuppressed(): boolean {
  if (typeof document === 'undefined') return true
  const root = document.documentElement
  if (root.dataset.forceOpaque === 'true') return true
  if (window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches) return true
  return false
}

function isMotionSuppressed(): boolean {
  if (typeof document === 'undefined') return true
  const root = document.documentElement
  if (root.dataset.motion === 'off') return true
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export function useLiquidGlass(
  hostRef: Ref<HTMLElement | null>,
  getOptions: () => LiquidGlassOptions = () => ({}),
): { repaint: () => void } {
  let cleanup: (() => void) | null = null
  let triggerRepaint: (() => void) | null = null

  function mount(): void {
    cleanup?.()
    cleanup = null
    triggerRepaint = null

    const host = hostRef.value
    if (!host || typeof window === 'undefined') return

    const opts = getOptions()
    if (opts.disabled || isGlassSuppressed()) {
      delete host.dataset.glassReady
      return
    }

    ensureQuickTempo()
    const engine = getGlassEngine()
    if (!engine) {
      delete host.dataset.glassReady
      return
    }

    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.dataset.glassCanvas = ''
    Object.assign(canvas.style, {
      position: 'absolute',
      pointerEvents: 'none',
      zIndex: '-1',
      display: 'block',
    })

    host.dataset.glassHost = ''
    host.prepend(canvas)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      canvas.remove()
      return
    }

    const material = opts.material ?? 'clear'
    const isClear = material === 'clear' || material === 'frosted'
    const isFrosted = material === 'frosted'
    const swell = opts.button ?? material !== 'frosted'
    const allowPull = (opts.pull ?? swell) && swell

    let w = 0
    let h = 0
    let corner: number | null = null
    let surface: Rgb = [1, 1, 1]
    let color: [Rgb, Rgb] = [[1, 1, 1], [1, 1, 1]]
    let border: [Rgb, Rgb] | null = null
    let colorT = 1
    let sampled = false
    let hovered = false
    let pressed = false
    let ready = false

    const press = { x: 0, v: 0 }
    const growX = { x: 0, v: 0 }
    const growY = { x: 0, v: 0 }
    const scale = { x: 1, v: 0 }

    const HOVER_SCALE = 1.022
    const PRESS_SCALE = 1.032
    const HOVER_GROW = 0.032
    const MAX_GROW_PX = 4

    const maxScale = () => 1 + (2 * MAX_GROW_PX) / Math.max(w, 1)

    let lastPaintAt = 0
    let lastPaintKey = ''

    const view: GlassView = {
      canvas,
      ctx,
      dirty: true,
      visible: true,
      button: swell,
      pull: allowPull,
      grow: 1,
      step(dt, reducedMotion) {
        const still = reducedMotion || isMotionSuppressed()
        if (still) {
          press.x = growX.x = growY.x = press.v = growX.v = growY.v = 0
          scale.x = 1
          view.grow = 1
          if (colorT !== 1) view.dirty = true
          colorT = 1
          return false
        }
        const hov = hovered && swell ? 1 : 0
        const down = (pressed || (swell && view.held === true)) && swell
        const target = down ? Math.min(PRESS_SCALE, maxScale()) : hov ? Math.min(HOVER_SCALE, maxScale()) : 1
        const a = stepSpring(press, down ? 1 : 0, SPRINGS.press, dt)
        const b = stepSpring(growX, hov, SPRINGS.hoverX, dt)
        const c = stepSpring(growY, hov, SPRINGS.hoverY, dt)
        const d = stepSpring(scale, target, SPRINGS.press, dt)
        view.grow = scale.x
        const fading = 1 - colorT > 0.004
        colorT = fading ? colorT + (1 - colorT) * Math.min(1, dt * 14) : 1
        return a || b || c || d || fading || (isClear && Boolean(opts.live) && view.visible)
      },
      lens(refresh) {
        if (refresh || w === 0 || h === 0) {
          w = host.offsetWidth
          h = host.offsetHeight
          if (w < 2 || h < 2) return null

          const style = getComputedStyle(host)
          const pxOf = (val: string) =>
            val.endsWith('%') ? (Math.min(w, h) * parseFloat(val)) / 100 : parseFloat(val) || 0
          const rPx = pxOf(style.borderTopLeftRadius)
          corner = rPx >= Math.min(w, h) / 2 - 0.5 ? null : rPx

          const s = engine.resolveColor(surfaceColorOf(host.parentElement))
          surface = [s[0], s[1], s[2]]

          if (isClear) {
            const luminance = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2]
            const custom = getComputedStyle(host).getPropertyValue('--glass-tint').trim()
            const t = custom ? engine.resolveColor(custom) : null
            const tc: Rgb = t ? [t[0], t[1], t[2]] : luminance > 0.45 ? [1, 1, 1] : [0.16, 0.17, 0.2]
            const tone = 0.2126 * tc[0] + 0.7152 * tc[1] + 0.0722 * tc[2] > 0.5 ? 'light' : 'dark'
            if (host.dataset.glassTone !== tone) host.dataset.glassTone = tone
            color = [tc, tc]
            border = null
            colorT = 1
            sampled = true
          } else {
            const had = 'glassReady' in host.dataset
            const prevTransition = host.style.transition
            host.style.transition = 'none'
            if (had) delete host.dataset.glassReady
            const st = getComputedStyle(host)
            const fill = engine.resolveColor(st.backgroundColor)
            const bc = engine.resolveColor(st.borderTopColor)
            const bw = st.borderTopStyle === 'solid' ? parseFloat(st.borderTopWidth) || 0 : 0
            if (had) {
              host.dataset.glassReady = ''
              void getComputedStyle(host).backgroundColor
            }
            host.style.transition = prevTransition
            const next: Rgb = fill[3] > 0.05 ? mixRgb(surface, [fill[0], fill[1], fill[2]], fill[3]) : [0.18, 0.44, 0.92]
            const nextBorder: Rgb | null = bw > 0 && bc[3] > 0.02 ? mixRgb(next, [bc[0], bc[1], bc[2]], bc[3]) : null
            const now = sampled ? mixRgb(color[0], color[1], colorT) : next
            const nowBorder = sampled && border ? mixRgb(border[0], border[1], colorT) : (nextBorder ?? next)
            const changed = sampled && now.some((v, i) => Math.abs(v - (next[i] ?? 0)) > 0.004)
            color = [now, next]
            border = nextBorder ? [nowBorder, nextBorder] : null
            colorT = changed ? 0 : 1
            sampled = true
            if (changed) engine.wake()
          }
        }

        if (w < 2 || h < 2) return null

        const p = clamp(press.x, -0.12, 1.15)
        const s = Math.max(0.5, scale.x)
        const k = lerp(1, Math.min(PRESS_SCALE, maxScale()), p) / s
        const grow = (h * HOVER_GROW) / s
        const sh = isFrosted ? Math.min(h, 52) : Math.min(h, 48)
        const hy = (h / 2) * k + grow * growY.x
        const px = view.pulled?.sx ?? 1
        const py = view.pulled?.sy ?? 1
        const most = px === 1 && py === 1 ? 0 : Math.max(w, h) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax
        const melt = swell ? Math.ceil(cohesionSoftness(h) / 4) + 3 : 0
        const padX = Math.max(8, Math.ceil(((w / 2) * k + grow * growX.x) * (1 + most) - w / 2 + 2), melt)
        const padTop = Math.max(10, Math.ceil(hy * (1 + most) - h / 2 + 2), melt)
        const padBottom = isFrosted ? padTop + 14 : Math.max(padTop, Math.round(sh * 0.85) + 4)

        const rect = host.getBoundingClientRect()
        const pc = clamp(press.x)
        const unit = sh / DESIGN_HEIGHT
        const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, pc)
        const radius = corner === null ? 999 : corner * (hy / Math.max(h / 2, 1))
        const isDarkSurface = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2] <= 0.45
        const frostCover = opts.tint ?? (isFrosted ? (isDarkSurface ? 0.62 : 0.78) : (isDarkSurface ? 0.24 : 0.32))
        const frostBlur = opts.blur ?? (isFrosted ? 5 : 0)

        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: ((w / 2) * k + grow * growX.x) * px,
          hy: hy * py,
          radius,
          bodyX: 0,
          bevel: corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2),
          band: corner === null ? undefined : bevel * 0.35,
          shadow: isFrosted ? 0.08 : 0.12 * lerp(0.55, 1, pc),
          shadowSoftness: isFrosted ? 26 : 34 * lerp(0.6, 1, pc),
          shadowOffset: isFrosted ? 14 : 22 * lerp(0.5, 1, pc),
          strength: 1,
          color: mixRgb(color[0], color[1], colorT),
          border: border ? mixRgb(border[0], border[1], colorT) : undefined,
          surface,
          edgeClear: 0.2,
          cursorLight: !isFrosted,
          pointerLight: true,
          screenX: rect.left + rect.width / 2,
          screenY: rect.top + rect.height / 2,
          reflection: !isClear || isFrosted
            ? undefined
            : {
                height: sh,
                live: Boolean(opts.live),
                paint: (around, reach) => {
                  const r = host.getBoundingClientRect()
                  const box = {
                    left: r.left + (r.width - w) / 2 - padX,
                    top: r.top + (r.height - h) / 2 - padTop,
                    width: w + 2 * padX,
                    height: h + padTop + padBottom,
                  }
                  const root = (opts.backdrop ? host.closest(opts.backdrop) : null) ?? document.body
                  drawAround(around, root, box, reach, {
                    skip: (el) => el === host || el.hasAttribute('data-glass-skip'),
                    onStale: () => {
                      view.repaint = true
                      engine.wake()
                    },
                  })
                },
              },
          refraction: isClear
            ? {
                paint: (back) => {
                  const r = host.getBoundingClientRect()
                  const lx = r.left + (r.width - w) / 2
                  const ly = r.top + (r.height - h) / 2
                  const themeKey = document.documentElement.dataset.theme ?? ''
                  const key = `${themeKey}:${Math.round(lx)}:${Math.round(ly)}:${w}:${h}`
                  const now = performance.now()
                  if (!opts.live && key === lastPaintKey && now - lastPaintAt < 120) {
                    return false
                  }
                  lastPaintKey = key
                  lastPaintAt = now

                  back.translate(padX, padTop)
                  back.fillStyle = rgbCss(surface)
                  back.fillRect(-padX, -padTop, w + 2 * padX, h + padTop + padBottom)
                  const root = (opts.backdrop ? host.closest(opts.backdrop) : null) ?? document.body
                  drawDom(back, root, {
                    origin: { left: lx, top: ly },
                    region: {
                      left: lx - padX,
                      top: ly - padTop,
                      right: lx + w + padX,
                      bottom: ly + h + padBottom,
                    },
                    skip: (el) => el === host || el.hasAttribute('data-glass-skip'),
                    cacheKey: themeKey,
                    onStale: () => {
                      view.repaint = true
                      engine.wake()
                    },
                  })
                },
                refract: isFrosted ? 24 : 34,
                magnify: isFrosted ? 0 : 0.05,
                dispersion: isFrosted ? 0.04 : 0.12,
                blurCenter: isFrosted ? 1.2 : 0.35,
                blurEdge: isFrosted ? 2.8 : 2.2,
                frost: frostCover,
                blur: frostBlur,
              }
            : undefined,
        }
      },
      drawn() {
        ready = true
        host.dataset.glassReady = ''
      },
      lost() {
        ready = false
        delete host.dataset.glassReady
      },
    }

    const markDirty = () => {
      view.dirty = true
      view.repaint = true
      lastPaintKey = ''
      engine.wake()
    }
    triggerRepaint = markDirty

    const onEnter = () => {
      hovered = true
      engine.wake()
    }
    const onLeave = () => {
      hovered = false
      pressed = false
      engine.wake()
    }
    const onDown = () => {
      pressed = true
      engine.wake()
    }
    const onUp = () => {
      pressed = false
      engine.wake()
    }

    host.addEventListener('pointerenter', onEnter)
    host.addEventListener('pointerleave', onLeave)
    host.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)

    const ro = new ResizeObserver(() => markDirty())
    ro.observe(host)

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        view.visible = entry.isIntersecting
        if (view.visible) markDirty()
      },
      { threshold: 0 },
    )
    io.observe(host)

    const onScroll = () => {
      if (!view.visible) return
      view.repaint = true
      lastPaintKey = ''
      engine.wake()
    }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })

    const mo = new MutationObserver(() => {
      if (isGlassSuppressed()) {
        cleanup?.()
        cleanup = null
        return
      }
      markDirty()
    })
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-force-opaque', 'data-glass', 'data-motion', 'style'],
    })

    engine.add(view)

    cleanup = () => {
      host.removeEventListener('pointerenter', onEnter)
      host.removeEventListener('pointerleave', onLeave)
      host.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('scroll', onScroll, true)
      ro.disconnect()
      io.disconnect()
      mo.disconnect()
      engine.remove(view)
      canvas.remove()
      if (ready) delete host.dataset.glassReady
      delete host.dataset.glassHost
    }
  }

  onMounted(() => {
    mount()
  })

  watch(
    () => [hostRef.value, getOptions().material, getOptions().disabled, getOptions().tint, getOptions().blur] as const,
    () => {
      mount()
    },
  )

  onBeforeUnmount(() => {
    cleanup?.()
    cleanup = null
  })

  return {
    repaint: () => triggerRepaint?.(),
  }
}
