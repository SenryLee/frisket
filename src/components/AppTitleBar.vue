<script setup lang="ts">
/**
 * AppTitleBar.vue —— macOS 透明标题栏与 Liquid Glass 顶部控制区
 *
 * 改造要点：
 * - 去掉冗余 blur(22px) 双重模糊，仅留轻色纱透出原生材质；
 * - 文档标题居中平衡顶栏，消除空 spacer 带；
 * - 右侧统一 36px 行高：设置+主题合并为共享 GlassButtonGroup，AI 开关为 tinted 主色玻璃，间距 ≥10px；
 * - 主题切换改用 Frosted 浮层色卡 + sweepPage 扭曲波浪转场。
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { CMD } from '@/ipc/commands'
import { GlassSurface, showToast, switchThemeWithSweep } from '@/liquid-glass'
import { EDITOR_HANDLE, useStore } from '@/store'
import { isTauriRuntime } from '@/store/appearance'
import { renameDocument } from '@/store/session'

defineProps<{ glass: boolean }>()

const emit = defineEmits<{ toggleSettings: [] }>()

const store = useStore()
const editorHandleRef = inject(EDITOR_HANDLE, null)
const editing = ref(false)
const draft = ref('')
const nameInput = ref<HTMLInputElement | null>(null)
const menu = ref<{ x: number; y: number } | null>(null)
const themeMenuOpen = ref(false)
const themeTriggerRef = ref<HTMLElement | null>(null)

const THEME_SWATCH: Record<string, string> = {
  ink: '#2f6feb',
  graphite: '#7ab8ff',
  sepia: '#a8542a',
  'neon-glass': '#7df9c7',
}

let startDragging: (() => Promise<void>) | null = null

if (isTauriRuntime()) {
  void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
    const current = getCurrentWindow()
    startDragging = () => current.startDragging()
  })
}

function onTitleMouseDown(event: MouseEvent): void {
  if (event.button !== 0) return
  const target = event.target
  if (!(target instanceof Element)) return
  if (target.closest('button, select, input, textarea, a, option, label, .title-bar__theme-pop')) return
  if (target.closest('[data-tauri-drag-region]')) return
  const drag = startDragging
  if (drag === null) return
  void drag().catch(() => undefined)
}

const title = computed(() => store.docs.fileLabel || '未命名')
const currentThemeLabel = computed(() =>
  store.appearance.followSystem ? '跟随系统' : store.appearance.currentTheme.name,
)
const currentSwatch = computed(() => THEME_SWATCH[store.appearance.prefs.theme] ?? '#2f6feb')

function beginRename(): void {
  menu.value = null
  draft.value = title.value
  editing.value = true
  void nextTick(() => {
    nameInput.value?.focus()
    nameInput.value?.select()
  })
}

function cancelRename(): void {
  editing.value = false
}

async function commitRename(): Promise<void> {
  if (!editing.value) return
  const next = draft.value
  editing.value = false
  await renameDocument(editorHandleRef?.value ?? null, store.docs.activePath, next)
}

function openTitleMenu(event: MouseEvent): void {
  event.preventDefault()
  if (editing.value) return
  const width = 180
  const height = 132
  menu.value = {
    x: Math.min(event.clientX, window.innerWidth - width - 8),
    y: Math.min(event.clientY, window.innerHeight - height - 8),
  }
}

function closeTitleMenu(): void {
  menu.value = null
}

async function revealCurrent(): Promise<void> {
  const path = store.docs.activePath
  closeTitleMenu()
  if (path === null || !isTauriRuntime()) return
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke(CMD.docRevealInFinder, { path }).catch(() => undefined)
}

async function copyCurrentPath(): Promise<void> {
  const path = store.docs.activePath
  closeTitleMenu()
  if (path === null) return
  await navigator.clipboard.writeText(path).catch(() => undefined)
  showToast('已复制文档路径', { tone: 'success' })
}

function toggleSidebar(): void {
  store.sidebarCollapsed = !store.sidebarCollapsed
}

function toggleAiPanel(): void {
  store.ai.toggle()
}

function selectTheme(id: string): void {
  themeMenuOpen.value = false
  const trigger = themeTriggerRef.value
  if (id === 'system') {
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
    switchThemeWithSweep(
      dark ? 'graphite' : 'ink',
      () => store.appearance.setFollowSystem(true),
      trigger,
    )
    return
  }
  if (!store.appearance.followSystem && store.appearance.prefs.theme === id) return
  switchThemeWithSweep(id, () => store.appearance.setTheme(id), trigger)
}

function onDocPointerDown(event: Event): void {
  if (!themeMenuOpen.value) return
  const target = event.target
  if (target instanceof Element && target.closest('.title-bar__theme-wrap')) return
  themeMenuOpen.value = false
}

function onDocKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    themeMenuOpen.value = false
    menu.value = null
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown)
  document.addEventListener('keydown', onDocKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown)
  document.removeEventListener('keydown', onDocKeydown)
})
</script>

<template>
  <header class="title-bar" :class="{ 'is-glass': glass }" @mousedown="onTitleMouseDown">
    <div class="title-bar__drag" data-tauri-drag-region />

    <!-- 左侧：红绿灯安全区 + 36px 玻璃侧栏按钮 -->
    <div class="title-bar__left">
      <GlassSurface
        as="button"
        material="clear"
        :button="true"
        class="title-bar__icon-btn"
        type="button"
        :aria-label="store.sidebarCollapsed ? '展开侧栏' : '收起侧栏'"
        :title="store.sidebarCollapsed ? '展开侧栏 ⌘\\' : '收起侧栏 ⌘\\'"
        @click="toggleSidebar"
      >
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.3" />
          <line
            x1="6"
            y1="2.5"
            x2="6"
            y2="13.5"
            stroke="currentColor"
            stroke-width="1.3"
            :opacity="store.sidebarCollapsed ? 0.3 : 1"
          />
        </svg>
      </GlassSurface>
    </div>

    <!-- 中央：居中文档名胶囊，消除空白带 -->
    <div class="title-bar__center">
      <button
        v-if="!editing"
        class="title-bar__name truncate"
        type="button"
        :title="`${title} · 点击重命名`"
        @click="beginRename"
        @contextmenu="openTitleMenu"
        @mousedown.stop
      >
        <span class="truncate">{{ title }}</span>
        <span v-if="store.editor.dirty" class="title-bar__dot" title="有未保存更改" />
      </button>
      <input
        v-else
        ref="nameInput"
        v-model="draft"
        class="title-bar__name-input"
        aria-label="文件名"
        @mousedown.stop
        @keydown.enter.prevent="commitRename"
        @keydown.esc.prevent="cancelRename"
        @blur="commitRename"
      />
    </div>

    <!-- 右侧：统一 36px 高度玻璃控件组（组间距 10px，防 COHESION 误粘连） -->
    <div class="title-bar__right">
      <div class="title-bar__theme-wrap">
        <GlassSurface
          material="clear"
          :button="true"
          class="title-bar__group"
          role="toolbar"
          aria-label="外观与设置"
        >
          <button
            class="title-bar__group-item"
            type="button"
            title="外观、壁纸与接口设置"
            aria-label="打开设置"
            @click="emit('toggleSettings')"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          <span class="title-bar__sep" aria-hidden="true" />

          <button
            ref="themeTriggerRef"
            class="title-bar__group-item title-bar__group-item--theme"
            type="button"
            :aria-expanded="themeMenuOpen"
            aria-label="切换主题"
            title="切换主题（波浪转场）"
            @click="themeMenuOpen = !themeMenuOpen"
          >
            <span class="title-bar__swatch" :style="{ background: currentSwatch }" aria-hidden="true" />
            <span>{{ currentThemeLabel }}</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M3 4.5L6 7.5L9 4.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </GlassSurface>

        <div v-if="themeMenuOpen" class="title-bar__theme-pop glass-l3" role="menu" aria-label="选择主题">
          <button
            type="button"
            role="menuitemradio"
            class="title-bar__theme-opt"
            :class="{ 'is-on': store.appearance.followSystem }"
            :aria-checked="store.appearance.followSystem"
            @click="selectTheme('system')"
          >
            <span class="title-bar__swatch title-bar__swatch--system" />
            <span>跟随系统</span>
          </button>
          <div class="title-bar__theme-sep" role="separator" />
          <button
            v-for="theme in store.appearance.themes"
            :key="theme.id"
            type="button"
            role="menuitemradio"
            class="title-bar__theme-opt"
            :class="{ 'is-on': !store.appearance.followSystem && store.appearance.prefs.theme === theme.id }"
            :aria-checked="!store.appearance.followSystem && store.appearance.prefs.theme === theme.id"
            @click="selectTheme(theme.id)"
          >
            <span class="title-bar__swatch" :style="{ background: THEME_SWATCH[theme.id] }" />
            <span>{{ theme.name }}</span>
          </button>
        </div>
      </div>

      <GlassSurface
        as="button"
        :material="store.ai.open ? 'tinted' : 'clear'"
        :button="true"
        class="title-bar__ai-btn"
        :class="{ 'is-active': store.ai.open }"
        type="button"
        :aria-pressed="store.ai.open"
        :aria-label="store.ai.open ? '收起 AI 面板' : '展开 AI 面板'"
        :title="store.ai.open ? '收起 AI 面板 ⌘J' : '展开 AI 面板 ⌘J'"
        @click="toggleAiPanel"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 1.5l1.6 4.2 4.4.4-3.3 2.9 1 4.3L8 11.2l-3.7 2.1 1-4.3L2 6.1l4.4-.4z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linejoin="round"
          />
        </svg>
        <span class="title-bar__ai-label">AI</span>
      </GlassSurface>
    </div>
  </header>

  <Teleport to="body">
    <div
      v-if="menu"
      class="sidebar__menu-mask"
      @mousedown="closeTitleMenu"
      @contextmenu.prevent="closeTitleMenu"
    >
      <div
        class="sidebar__menu glass-l3"
        role="menu"
        :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
        @mousedown.stop
      >
        <button type="button" role="menuitem" @click="beginRename">重命名</button>
        <button type="button" role="menuitem" :disabled="store.docs.activePath === null" @click="revealCurrent">
          在 Finder 中显示
        </button>
        <button type="button" role="menuitem" :disabled="store.docs.activePath === null" @click="copyCurrentPath">
          复制路径
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.title-bar {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: var(--titlebar-height);
  padding: 0 var(--space-4) 0 78px;
  background: var(--bg-base);
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
  transition: height var(--dur-base-eff) var(--ease-out);
  user-select: none;
  -webkit-user-select: none;
}

.title-bar.is-glass {
  background: rgb(var(--c-bg-rgb) / var(--titlebar-alpha, 0.88));
}

:global(.has-wallpaper) .title-bar.is-glass {
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
}

.title-bar__drag {
  position: absolute;
  inset: 0;
  z-index: 0;
  -webkit-app-region: drag;
  app-region: drag;
}

.title-bar__left,
.title-bar__center,
.title-bar__right {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  min-width: 0;
}

.title-bar__left {
  justify-content: flex-start;
  gap: var(--lg-group-gap, 10px);
}

.title-bar__center {
  justify-content: center;
  padding: 0 12px;
}

.title-bar__right {
  justify-content: flex-end;
  gap: var(--lg-group-gap, 10px);
}

.title-bar__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-full);
  color: var(--text-primary);
  -webkit-app-region: no-drag;
  app-region: no-drag;
}

.title-bar__name,
.title-bar__name-input {
  max-width: 38vw;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  font-size: var(--text-base);
  font-weight: 550;
  color: var(--text-primary);
  -webkit-app-region: no-drag;
  app-region: no-drag;
}

.title-bar__name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: transparent;
  transition: background var(--dur-fast-eff) var(--ease-out);
}

.title-bar__name:hover {
  background: var(--bg-hover);
}

.title-bar__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}

.title-bar__name-input {
  width: 240px;
  border: 1px solid var(--border-strong);
  background: var(--bg-raised);
  outline: none;
  text-align: center;
}

.title-bar__theme-wrap {
  position: relative;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}

.title-bar__group {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 4px;
  border-radius: var(--radius-full);
  color: var(--text-primary);
}

.title-bar__group-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 9px;
  border-radius: var(--radius-full);
  color: var(--text-primary);
  font-size: var(--text-xs);
  font-weight: 550;
  transition: background var(--dur-fast-eff) var(--ease-out);
}

.title-bar__group-item:hover {
  background: var(--bg-hover);
}

.title-bar__sep {
  width: 1px;
  height: 14px;
  margin: 0 2px;
  background: var(--border);
}

.title-bar__swatch {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1px solid rgb(255 255 255 / 0.45);
  flex-shrink: 0;
}

.title-bar__swatch--system {
  background: linear-gradient(135deg, #fbfaf7 50%, #1c1c1e 50%);
}

.title-bar__theme-pop {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: var(--z-float);
  min-width: 152px;
  padding: 6px;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.title-bar__theme-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  border-radius: 10px;
  font-size: var(--text-sm);
  color: var(--text-primary);
  text-align: left;
  transition: background var(--dur-fast-eff) var(--ease-out);
}

.title-bar__theme-opt:hover {
  background: var(--bg-hover);
}

.title-bar__theme-opt.is-on {
  background: var(--accent-muted);
  color: var(--accent);
  font-weight: 600;
}

.title-bar__theme-sep {
  height: 1px;
  margin: 3px 6px;
  background: var(--border-subtle);
}

.title-bar__ai-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 36px;
  padding: 0 13px;
  border-radius: var(--radius-full);
  color: var(--text-primary);
  font-size: var(--text-xs);
  font-weight: 650;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}

.title-bar__ai-btn.is-active {
  color: var(--accent-contrast);
}
</style>
