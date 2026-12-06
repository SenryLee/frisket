<script setup lang="ts">
/**
 * FollowingBar.vue —— 悬浮在正文上方的 Clear Liquid Glass 选区工具栏
 *
 * 改造要点：
 * - 升级为 WebGL2 Clear GlassButtonGroup（40px 胶囊），边缘实时折射正文与高亮；
 * - 线性 SVG 图标 + 渐变高亮色点 + tinted 强调色「润色」CTA；
 * - 高亮色板移除覆盖 glass-l3 的不透明底色，并带 GOOEY 颈部视觉过渡。
 */
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { retainPointer } from '@/core/reliablePress'
import { useLiquidGlass } from '@/liquid-glass'
import { EDITOR_HANDLE, useStore } from '@/store'
import { sameHex, useSelectionInk } from './inkPreview'
import { BACKGROUND_COLORS } from './types'
import type { ToolbarAction } from './types'

const emit = defineEmits<{
  action: [action: ToolbarAction]
  writing: [action: 'rewrite' | 'fixGrammar']
}>()

const store = useStore()
const editorHandleRef = inject(EDITOR_HANDLE, null)
const { ink, highlightStyle } = useSelectionInk()
const bar = ref<HTMLElement | null>(null)
const visible = ref(false)
const top = ref(0)
const left = ref(0)
const palette = ref<{ top: number; left: number; above: boolean } | null>(null)

const { repaint } = useLiquidGlass(bar, () => ({
  material: 'clear',
  button: true,
  pull: false,
  tint: 0.24,
  backdrop: '.app__main',
  disabled: !visible.value,
}))

function place(): void {
  const handle = editorHandleRef?.value
  const selection = store.editor.selection
  if (!handle || selection.from === selection.to || !store.editor.focused) {
    visible.value = false
    return
  }
  const rect = handle.selectionRect()
  if (rect === null) {
    visible.value = false
    return
  }
  const width = bar.value?.offsetWidth ?? 380
  const nextTop = rect.top - 48
  top.value = nextTop < 54 ? rect.bottom + 10 : nextTop
  left.value = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10))
  visible.value = true
  void nextTick(() => repaint())
}

function fire(action: ToolbarAction): void {
  palette.value = null
  emit('action', action)
}

function openHighlight(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  if (palette.value) {
    palette.value = null
    return
  }
  const rect = button.getBoundingClientRect()
  const width = 216
  const height = 104
  let nextTop = rect.bottom + 8
  let above = false
  if (nextTop + height > window.innerHeight - 10) {
    nextTop = Math.max(10, rect.top - height - 8)
    above = true
  }
  palette.value = {
    top: nextTop,
    left: Math.max(10, Math.min(rect.left - 24, window.innerWidth - width - 10)),
    above,
  }
}

function keepPopover(event: MouseEvent): void {
  retainPointer(event)
}

function onCustomColor(event: Event): void {
  const target = event.target
  if (!(target instanceof HTMLInputElement)) return
  if (!/^#[0-9a-fA-F]{6}$/.test(target.value)) return
  fire({ id: 'color', kind: 'background', color: target.value })
}

function onDocumentPointer(event: Event): void {
  const target = event.target
  if (!(target instanceof Node)) return
  if (target instanceof Element && target.closest('.following, .popover')) return
  palette.value = null
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') palette.value = null
}

watch(() => [store.editor.selection.from, store.editor.selection.to, store.editor.focused], place)

watch(visible, (shown) => {
  if (!shown) palette.value = null
})

function onScroll(): void {
  palette.value = null
  place()
}

onMounted(() => {
  document.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', place)
  document.addEventListener('pointerdown', onDocumentPointer)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', place)
  document.removeEventListener('pointerdown', onDocumentPointer)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div
    v-show="visible"
    ref="bar"
    class="following lg-surface lg-surface--clear"
    role="toolbar"
    aria-label="选区格式"
    :style="{ top: `${top}px`, left: `${left}px` }"
    @mousedown="retainPointer"
  >
    <button type="button" class="following__button" title="加粗" aria-label="加粗" @click="fire({ id: 'bold' })">
      <span class="is-bold">B</span>
    </button>
    <button type="button" class="following__button" title="斜体" aria-label="斜体" @click="fire({ id: 'italic' })">
      <span class="is-italic">I</span>
    </button>
    <button type="button" class="following__button" title="删除线" aria-label="删除线" @click="fire({ id: 'strike' })">
      <span class="is-strike">S</span>
    </button>
    <button type="button" class="following__button" title="行内代码" aria-label="代码" @click="fire({ id: 'code' })">
      <span class="is-code">&lt;/&gt;</span>
    </button>
    <button
      type="button"
      class="following__button"
      :title="ink.background ? `高亮 ${ink.background}` : '高亮'"
      aria-label="高亮"
      @click="openHighlight"
    >
      <span class="following__swatch" :style="highlightStyle" />
    </button>

    <span class="following__sep" aria-hidden="true" />

    <button
      type="button"
      class="following__button"
      title="链接"
      aria-label="链接"
      @click="fire({ id: 'link', text: '', url: 'https://' })"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke-linecap="round" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke-linecap="round" />
      </svg>
    </button>
    <button type="button" class="following__button" title="引用" aria-label="引用" @click="fire({ id: 'quote' })">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
        <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
      </svg>
    </button>
    <button type="button" class="following__button" title="清除格式" aria-label="清除" @click="fire({ id: 'clear' })">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
        <path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z" />
        <path d="M18 9l-6 6M12 9l6 6" stroke-linecap="round" />
      </svg>
    </button>

    <span class="following__sep" aria-hidden="true" />

    <button
      type="button"
      class="following__cta lg-surface--tinted"
      title="AI 润色"
      aria-label="润色"
      @click="emit('writing', 'rewrite')"
    >
      润色
    </button>
    <button
      type="button"
      class="following__button following__button--word"
      title="AI 纠错"
      aria-label="纠错"
      @click="emit('writing', 'fixGrammar')"
    >
      纠错
    </button>
  </div>

  <Teleport to="body">
    <div
      v-if="palette"
      class="popover glass-l3"
      :class="{ 'is-above': palette.above }"
      :style="{ top: `${palette.top}px`, left: `${palette.left}px` }"
      @mousedown="keepPopover"
      @pointerdown.stop
    >
      <p class="popover__caption">高亮</p>
      <div class="popover__colors">
        <button
          v-for="color in BACKGROUND_COLORS"
          :key="color"
          type="button"
          class="popover__swatch"
          :class="{ 'is-current': sameHex(ink.background, color) }"
          :style="{ background: color }"
          :aria-label="color"
          @click="fire({ id: 'color', kind: 'background', color })"
        />
      </div>
      <label class="popover__custom">
        自定义
        <input type="color" :value="ink.background ?? '#f3e2a2'" @change="onCustomColor" />
      </label>
    </div>
  </Teleport>
</template>

<style scoped>
.following {
  position: fixed;
  z-index: var(--z-float);
  display: inline-flex;
  align-items: center;
  height: 40px;
  gap: 2px;
  padding: 0 5px;
  border-radius: var(--radius-full);
}

.following__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 30px;
  padding: 0 6px;
  border-radius: var(--radius-full);
  color: var(--text-primary);
  font-size: var(--text-sm);
  transition: background var(--dur-fast-eff) var(--ease-out);
}

.following__button--word {
  padding: 0 10px;
  font-size: var(--text-xs);
  font-weight: 550;
}

.following__button:hover {
  background: var(--bg-hover);
}

.following__cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 650;
}

.following__sep {
  width: 1px;
  height: 15px;
  margin: 0 3px;
  background: var(--border);
}

.following__swatch {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: linear-gradient(135deg, #fde047, #f59e0b);
  border: 1px solid rgb(255 255 255 / 0.55);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.16);
}

.is-bold {
  font-weight: 700;
}
.is-italic {
  font-style: italic;
  font-family: Georgia, serif;
}
.is-strike {
  text-decoration: line-through;
}
.is-code {
  font-family: var(--font-mono);
  font-size: 11px;
}

/* ★ 修复原 Bug：不再覆写 .glass-l3 的磨砂背景 ★ */
.popover {
  position: fixed;
  z-index: var(--z-float);
  min-width: 196px;
  padding: 10px 12px;
  border-radius: 18px;
  animation: lg-pop-in calc(220ms * var(--motion-scale, 1)) cubic-bezier(0.34, 1.38, 0.64, 1) both;
}

@keyframes lg-pop-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.popover__caption {
  margin: 0 0 7px;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.popover__colors {
  display: flex;
  gap: 7px;
}

.popover__swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--border-strong);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.35);
  transition: transform 140ms ease;
}

.popover__swatch:hover {
  transform: scale(1.12);
}

.popover__swatch.is-current {
  outline: 2px solid var(--text-primary);
  outline-offset: 2px;
}

.popover__custom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.popover__custom input[type='color'] {
  width: 32px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
}
</style>
