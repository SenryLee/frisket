<script setup lang="ts">
/**
 * Toolbar.vue —— 悬浮液态玻璃分组格式栏
 *
 * 改造要点（遵循 liquid-glass-design）：
 * - 拆为 3 组独立 Clear GlassButtonGroup（历史+标题 / 格式+块+插入 / 模式），
 *   整行锁死统一 36px 高度（含右侧「行居中/行号」），组间保留 10px（≥8px 防误粘连）；
 * - 全部操作替换成统一风格线性 SVG 图标 + aria-label，淘汰粗糙单汉字「高/刷/链/图/表/齐」；
 * - 移除 scoped CSS 中覆盖 .glass-l3 的不透明 background: var(--bg-overlay)，恢复真磨砂浮层。
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { retainPointer } from '@/core/reliablePress'
import { GlassSurface } from '@/liquid-glass'
import { EDITOR_HANDLE, useStore } from '@/store'
import { sameHex, useSelectionInk } from './inkPreview'
import { cancelPainter, painterArmed } from './toolbarActions'
import { BACKGROUND_COLORS, TEXT_COLORS } from './types'
import type { ToolbarAction } from './types'
import type { AlignMode } from '@/core/format'

const emit = defineEmits<{
  action: [action: ToolbarAction]
}>()

const store = useStore()
const editorHandleRef = inject(EDITOR_HANDLE, null)
const editorReady = computed(() => editorHandleRef?.value != null)
const { ink, textStyle, highlightStyle } = useSelectionInk()

type PopoverKind = 'heading' | 'link' | 'image' | 'table' | 'textColor' | 'bgColor' | 'align'

const popover = ref<{ kind: PopoverKind; top: number; left: number } | null>(null)
const linkText = ref('')
const linkUrl = ref('https://')
const imageAlt = ref('')
const imageSrc = ref('')
const tableRows = ref(3)
const tableCols = ref(3)

const aligns: readonly { align: AlignMode; label: string }[] = [
  { align: 'left', label: '左对齐' },
  { align: 'center', label: '居中' },
  { align: 'right', label: '右对齐' },
  { align: 'justify', label: '两端对齐' },
]

function fire(action: ToolbarAction): void {
  popover.value = null
  emit('action', action)
}

function openPopover(kind: PopoverKind, event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  if (popover.value?.kind === kind) {
    popover.value = null
    return
  }
  const rect = button.getBoundingClientRect()
  const width = kind === 'link' || kind === 'image' ? 252 : 214
  popover.value = {
    kind,
    top: rect.bottom + 8,
    left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
  }
  if (kind === 'link') {
    const handle = editorHandleRef?.value
    const selection = handle?.getSelection()
    const selected =
      handle && selection && selection.from !== selection.to
        ? handle.getDoc().slice(selection.from, selection.to)
        : ''
    linkText.value = selected
    linkUrl.value = 'https://'
  }
  if (kind === 'image') {
    imageAlt.value = ''
    imageSrc.value = ''
  }
}

function keepSelection(event: MouseEvent): void {
  retainPointer(event)
}

function submitLink(): void {
  fire({ id: 'link', text: linkText.value.trim() || '链接', url: linkUrl.value.trim() })
}

function submitImage(): void {
  fire({ id: 'image', alt: imageAlt.value.trim() || '图片', src: imageSrc.value.trim() })
}

function pickTable(rows: number, cols: number): void {
  fire({ id: 'table', rows, cols })
}

function hoverTable(rows: number, cols: number): void {
  tableRows.value = rows
  tableCols.value = cols
}

function keepPopover(event: MouseEvent): void {
  retainPointer(event)
}

function onCustomColor(event: Event): void {
  const target = event.target
  if (!(target instanceof HTMLInputElement) || popover.value === null) return
  const kind = popover.value.kind === 'bgColor' ? 'background' : 'text'
  if (!/^#[0-9a-fA-F]{6}$/.test(target.value)) return
  fire({ id: 'color', kind, color: target.value })
}

function onDocumentPointer(event: Event): void {
  const target = event.target
  if (!(target instanceof Node)) return
  if (target instanceof Element && target.closest('.toolbar, .popover')) return
  popover.value = null
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') popover.value = null
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointer)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointer)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="toolbar" role="toolbar" aria-label="格式快捷栏" @mousedown="keepSelection">
    <div class="toolbar__scroll">
      <!-- 组 1：撤销 / 重做 + 标题 -->
      <GlassSurface material="clear" :button="true" :pull="false" class="toolbar__island">
        <button
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          title="撤销  ⌘Z"
          aria-label="撤销"
          @click="fire({ id: 'undo' })"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M9 14L4 9l5-5" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M20 20v-7a4 4 0 0 0-4-4H4" stroke-linecap="round" />
          </svg>
        </button>
        <button
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          title="重做  ⇧⌘Z"
          aria-label="重做"
          @click="fire({ id: 'redo' })"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M15 14l5-5-5-5" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M4 20v-7a4 4 0 0 1 4-4h12" stroke-linecap="round" />
          </svg>
        </button>

        <span class="toolbar__sep" aria-hidden="true" />

        <button
          class="toolbar__button toolbar__button--menu"
          type="button"
          :disabled="!editorReady"
          title="标题层级"
          aria-label="标题"
          @click="openPopover('heading', $event)"
        >
          <span class="toolbar__glyph is-bold">H</span>
          <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M3 4.5L6 7.5L9 4.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button
          v-for="level in [1, 2, 3]"
          :key="level"
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          :title="`标题 ${level}  ⌥⌘${level}`"
          :aria-label="`标题 ${level}`"
          @click="fire({ id: 'heading', level })"
        >
          <span class="toolbar__glyph toolbar__glyph--heading">H{{ level }}</span>
        </button>
      </GlassSurface>

      <!-- 组 2：行内样式 + 色彩 + 块级 + 插入 -->
      <GlassSurface material="clear" :button="true" :pull="false" class="toolbar__island">
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="加粗  ⌘B" aria-label="加粗" @click="fire({ id: 'bold' })">
          <span class="toolbar__glyph is-bold">B</span>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="斜体  ⌘I" aria-label="斜体" @click="fire({ id: 'italic' })">
          <span class="toolbar__glyph is-italic">I</span>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="删除线  ⇧⌘X" aria-label="删除线" @click="fire({ id: 'strike' })">
          <span class="toolbar__glyph is-strike">S</span>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="行内代码  ⌘E" aria-label="行内代码" @click="fire({ id: 'code' })">
          <span class="toolbar__glyph is-code">&lt;/&gt;</span>
        </button>
        <button
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          :title="ink.color ? `文字颜色 ${ink.color}` : '文字颜色'"
          aria-label="文字颜色"
          @click="openPopover('textColor', $event)"
        >
          <span class="toolbar__glyph is-color" :style="textStyle">
            A
            <span class="toolbar__ink-bar" />
          </span>
        </button>
        <button
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          :title="ink.background ? `高亮 ${ink.background}` : '高亮'"
          aria-label="高亮"
          @click="openPopover('bgColor', $event)"
        >
          <span class="toolbar__swatch-dot" :style="highlightStyle" />
        </button>
        <button
          class="toolbar__button"
          type="button"
          :disabled="!editorReady"
          :class="{ 'is-on': painterArmed }"
          :title="painterArmed ? '格式刷已拿起，选中目标后再点一次。右键取消' : '格式刷：先选中带格式的文字'"
          aria-label="格式刷"
          @click="fire({ id: 'painter' })"
          @contextmenu.prevent="cancelPainter()"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M18.37 2.63L14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
            <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
          </svg>
        </button>

        <span class="toolbar__sep" aria-hidden="true" />

        <button class="toolbar__button" type="button" :disabled="!editorReady" title="引用  ⇧⌘9" aria-label="引用" @click="fire({ id: 'quote' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
            <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="无序列表  ⇧⌘8" aria-label="无序列表" @click="fire({ id: 'bullet' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" stroke-linecap="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="有序列表  ⇧⌘7" aria-label="有序列表" @click="fire({ id: 'ordered' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="任务列表" aria-label="任务" @click="fire({ id: 'task' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <rect x="3" y="5" width="6" height="6" rx="1.5" />
            <path d="M4.8 8l1.2 1.2L8.2 7M13 8h8M13 16h8M3 16l2 2 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="减少缩进" aria-label="减少缩进" @click="fire({ id: 'outdent' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M7 8l-4 4 4 4M21 12H11M21 6H11M21 18H11" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="增加缩进" aria-label="增加缩进" @click="fire({ id: 'indent' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M3 8l4 4-4 4M21 12H11M21 6H11M21 18H11" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <span class="toolbar__sep" aria-hidden="true" />

        <button class="toolbar__button" type="button" :disabled="!editorReady" title="插入链接" aria-label="链接" @click="openPopover('link', $event)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke-linecap="round" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke-linecap="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="插入图片" aria-label="图片" @click="openPopover('image', $event)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="插入表格" aria-label="表格" @click="openPopover('table', $event)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2.5" />
            <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="对齐方式" aria-label="对齐" @click="openPopover('align', $event)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M3 6h18M3 12h12M3 18h15" stroke-linecap="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="分割线" aria-label="分割线" @click="fire({ id: 'hr' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M4 12h16" stroke-linecap="round" />
          </svg>
        </button>
        <button class="toolbar__button" type="button" :disabled="!editorReady" title="清除格式" aria-label="清除格式" @click="fire({ id: 'clear' })">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z" />
            <path d="M18 9l-6 6M12 9l6 6" stroke-linecap="round" />
          </svg>
        </button>
      </GlassSurface>
    </div>

    <!-- 组 3：写作视图切换（与前两组严格同高 36px，组间距 10px） -->
    <GlassSurface material="clear" :button="true" :pull="false" class="toolbar__island toolbar__island--trailing">
      <button
        class="toolbar__toggle"
        type="button"
        :class="{ 'is-on': store.editor.typewriterMode }"
        :aria-pressed="store.editor.typewriterMode"
        title="打字机模式：正在写的这一行保持在画面正中，文档往下滚。不改动 Markdown。"
        @click="store.editor.setTypewriterMode(!store.editor.typewriterMode)"
      >
        行居中
      </button>
      <button
        class="toolbar__toggle"
        type="button"
        :class="{ 'is-on': store.editor.prefs.showLineNumbers }"
        :aria-pressed="store.editor.prefs.showLineNumbers"
        title="显示行号"
        @click="store.editor.setPref('showLineNumbers', !store.editor.prefs.showLineNumbers)"
      >
        行号
      </button>
    </GlassSurface>

    <Teleport to="body">
      <div
        v-if="popover"
        class="popover glass-l3"
        :style="{ top: `${popover.top}px`, left: `${popover.left}px` }"
        @mousedown="keepPopover"
        @pointerdown.stop
      >
        <div v-if="popover.kind === 'heading'" class="popover__list" role="menu">
          <button
            v-for="level in 6"
            :key="level"
            type="button"
            class="popover__item"
            :style="{ fontSize: `${18 - level}px` }"
            @click="fire({ id: 'heading', level })"
          >
            标题 {{ level }}
          </button>
        </div>

        <form v-else-if="popover.kind === 'link'" class="popover__form" @submit.prevent="submitLink">
          <label class="popover__label">显示文字<input v-model="linkText" class="popover__input" /></label>
          <label class="popover__label">链接<input v-model="linkUrl" class="popover__input" /></label>
          <button class="popover__submit" type="submit">插入链接</button>
        </form>

        <form v-else-if="popover.kind === 'image'" class="popover__form" @submit.prevent="submitImage">
          <label class="popover__label">描述<input v-model="imageAlt" class="popover__input" /></label>
          <label class="popover__label">地址或本地路径<input v-model="imageSrc" class="popover__input" /></label>
          <button class="popover__submit" type="submit">插入图片</button>
        </form>

        <div v-else-if="popover.kind === 'table'" class="popover__table">
          <p class="popover__caption">{{ tableRows }} × {{ tableCols }}</p>
          <div class="popover__grid">
            <button
              v-for="cell in 36"
              :key="cell"
              type="button"
              class="popover__cell"
              :class="{ 'is-hot': Math.ceil(cell / 6) <= tableRows && ((cell - 1) % 6) + 1 <= tableCols }"
              @mouseenter="hoverTable(Math.ceil(cell / 6), ((cell - 1) % 6) + 1)"
              @click="pickTable(Math.ceil(cell / 6), ((cell - 1) % 6) + 1)"
            />
          </div>
        </div>

        <div v-else-if="popover.kind === 'textColor' || popover.kind === 'bgColor'" class="popover__palette">
          <p class="popover__caption">{{ popover.kind === 'textColor' ? '文字颜色' : '高亮' }}</p>
          <div class="popover__colors">
            <button
              v-for="color in popover.kind === 'textColor' ? TEXT_COLORS : BACKGROUND_COLORS"
              :key="color"
              type="button"
              class="popover__swatch"
              :class="{ 'is-current': sameHex(popover.kind === 'textColor' ? ink.color : ink.background, color) }"
              :style="{ background: color }"
              :aria-label="color"
              @click="fire({ id: 'color', kind: popover.kind === 'textColor' ? 'text' : 'background', color })"
            />
          </div>
          <label class="popover__custom">
            自定义
            <input
              :key="popover.kind"
              type="color"
              :value="popover.kind === 'textColor' ? (ink.color ?? '#c0392b') : (ink.background ?? '#f3e2a2')"
              @change="onCustomColor"
            />
          </label>
        </div>

        <div v-else class="popover__list">
          <button
            v-for="item in aligns"
            :key="item.align"
            type="button"
            class="popover__item"
            @click="fire({ id: 'align', align: item.align })"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.toolbar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--lg-group-gap, 10px);
  height: 52px;
  padding: 8px 14px;
  background: rgb(var(--c-bg-rgb) / var(--glass-l2-alpha));
  flex-shrink: 0;
  z-index: var(--z-sticky);
}

.toolbar__scroll {
  display: flex;
  align-items: center;
  gap: var(--lg-group-gap, 10px);
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  overflow-y: visible;
  scrollbar-width: none;
  padding: 8px 6px;
  margin: -8px -6px;
}

.toolbar__scroll::-webkit-scrollbar {
  display: none;
}

.toolbar__island {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 4px;
  gap: 1px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}

.toolbar__island--trailing {
  gap: 2px;
}

.toolbar__sep {
  width: 1px;
  height: 14px;
  margin: 0 3px;
  background: var(--border);
  flex-shrink: 0;
}

.toolbar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 28px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  color: var(--text-secondary);
  transition:
    background var(--dur-fast-eff) var(--ease-out),
    color var(--dur-fast-eff) var(--ease-out);
}

.toolbar__button--menu {
  gap: 2px;
  padding: 0 7px;
}

.toolbar__button:not(:disabled):hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.toolbar__button.is-on {
  background: var(--accent-muted);
  color: var(--accent);
}

.toolbar__button:disabled {
  opacity: 0.35;
}

.toolbar__glyph {
  font-size: var(--text-sm);
  line-height: 1;
}

.toolbar__glyph--heading {
  font-size: 11px;
  font-weight: 650;
}

.toolbar__glyph.is-bold {
  font-weight: 700;
}
.toolbar__glyph.is-italic {
  font-style: italic;
  font-family: Georgia, serif;
}
.toolbar__glyph.is-strike {
  text-decoration: line-through;
}
.toolbar__glyph.is-code {
  font-family: var(--font-mono);
  font-size: 11px;
}
.toolbar__glyph.is-color {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  color: var(--accent);
  font-weight: 700;
  line-height: 1;
}
.toolbar__ink-bar {
  width: 11px;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
}
.toolbar__swatch-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: linear-gradient(135deg, #fde047, #f59e0b);
  border: 1px solid rgb(255 255 255 / 0.55);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.16);
}

.toolbar__toggle {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 550;
  color: var(--text-secondary);
  background: transparent;
  flex-shrink: 0;
  transition:
    background var(--dur-fast-eff) var(--ease-out),
    color var(--dur-fast-eff) var(--ease-out);
}

.toolbar__toggle:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.toolbar__toggle.is-on {
  background: var(--accent-muted);
  color: var(--accent);
}

/* ★ 修复原 Bug：不再用不透明 background: var(--bg-overlay) 覆盖 .glass-l3 ★ */
.popover {
  position: fixed;
  z-index: var(--z-float);
  min-width: 172px;
  padding: 10px;
  border-radius: 18px;
}

.popover__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.popover__item,
.popover__submit {
  text-align: left;
  padding: 6px 10px;
  border-radius: 10px;
  color: var(--text-primary);
}

.popover__item:hover {
  background: var(--bg-hover);
}

.popover__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 224px;
}

.popover__label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.popover__input {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-raised);
  color: var(--text-primary);
  user-select: text;
  -webkit-user-select: text;
}

.popover__submit {
  height: 34px;
  border-radius: var(--radius-full);
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 600;
  text-align: center;
}

.popover__caption {
  margin: 0 0 6px;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.popover__grid {
  display: grid;
  grid-template-columns: repeat(6, 18px);
  gap: 3px;
}

.popover__cell {
  width: 18px;
  height: 18px;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  background: var(--bg-sunken);
}

.popover__cell.is-hot {
  background: var(--accent);
  border-color: var(--accent);
}

.popover__palette {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 192px;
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
