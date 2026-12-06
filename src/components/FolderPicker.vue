<script setup lang="ts">
/**
 * FolderPicker.vue —— 新建或首次保存的文件夹选择弹窗
 *
 * 改造要点：
 * - 彻底移除硬编码 #fff / #121217 导致的暗色主题发白穿帮；
 * - 严格按 Apple HIG Alerts 规范：Frosted 磨砂玻璃 + 34px 同心圆角、
 *   22px 文本内边距、底部 44px 胶囊（Cancel 在左、主动作在右），支持 Esc / ⌘+. 关闭。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { CMD } from '@/ipc/commands'
import { useStore } from '@/store'
import { isTauriRuntime } from '@/store/appearance'
import { shortenPath } from '@/store/format'

const store = useStore()
const picking = ref(false)
const error = ref('')

function choose(folder: string): void {
  error.value = ''
  store.folders.choose(folder)
}

function cancel(): void {
  error.value = ''
  store.folders.choose(null)
}

async function pickOther(): Promise<void> {
  if (!isTauriRuntime()) {
    error.value = '要在安装版里才能选择文件夹'
    return
  }
  picking.value = true
  error.value = ''
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    const picked = await invoke<string | null>(CMD.docPickFolder, { title: '选择保存位置' })
    if (picked !== null && picked !== '') store.folders.choose(picked)
  } catch (caught: unknown) {
    error.value = caught instanceof Error ? caught.message : '无法打开文件夹'
  } finally {
    picking.value = false
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (!store.folders.open) return
  if (event.key === 'Escape' || (event.metaKey && event.key === '.')) {
    event.preventDefault()
    cancel()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div v-if="store.folders.open" class="folder-mask" @mousedown.self="cancel">
    <section
      class="folder-sheet lg-surface lg-surface--frosted"
      role="dialog"
      aria-label="选择保存位置"
      aria-modal="true"
    >
      <header class="folder-sheet__head">
        <p class="folder-sheet__kicker">保存到</p>
        <h2>选一个文件夹</h2>
      </header>

      <p class="folder-sheet__hint">文档会自动保存在这里。最近用过的五个文件夹可以直接选。</p>

      <ul v-if="store.folders.recent.length > 0" class="folder-sheet__list">
        <li v-for="folder in store.folders.recent" :key="folder">
          <button type="button" class="folder-sheet__row" :title="folder" @click="choose(folder)">
            <span class="folder-sheet__name">{{ shortenPath(folder) }}</span>
            <span class="folder-sheet__path">{{ folder }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="folder-sheet__empty">还没有保存过。先选一个文件夹。</p>

      <p v-if="error" class="folder-sheet__error">{{ error }}</p>

      <!-- Apple HIG 底部操作栏：Cancel 在左、主动作 solid 在右，与 34px 外圆角同心 -->
      <footer class="folder-sheet__footer">
        <button type="button" class="folder-sheet__cancel lg-surface lg-surface--clear" @click="cancel">
          取消
        </button>
        <button
          type="button"
          class="folder-sheet__other lg-surface lg-surface--tinted"
          :disabled="picking"
          @click="pickOther"
        >
          {{ picking ? '正在打开…' : '其他文件夹…' }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.folder-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(10 12 18 / 0.42);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.folder-sheet {
  width: min(420px, calc(100vw - 48px));
  max-height: min(560px, calc(100vh - 48px));
  display: flex;
  flex-direction: column;
  padding: 22px 22px 14px;
  border-radius: 34px;
  color: var(--text-primary);
  animation: lg-dialog-rise calc(240ms * var(--motion-scale, 1)) cubic-bezier(0.34, 1.32, 0.64, 1) both;
}

@keyframes lg-dialog-rise {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.folder-sheet__head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.folder-sheet__kicker {
  margin: 0;
  color: var(--accent);
  font-size: 12px;
  font-weight: 650;
}

.folder-sheet h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.015em;
}

.folder-sheet__hint,
.folder-sheet__empty {
  margin: 10px 0 14px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.55;
}

.folder-sheet__list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
}

.folder-sheet__row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-hover);
  color: var(--text-primary);
  text-align: left;
  transition: background var(--dur-fast-eff) var(--ease-out);
}

.folder-sheet__row:hover {
  background: var(--bg-active);
}

.folder-sheet__name {
  font-size: 13px;
  font-weight: 600;
}

.folder-sheet__path {
  max-width: 100%;
  color: var(--text-muted);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-sheet__error {
  margin: 0 0 12px;
  color: var(--danger);
  font-size: 12px;
}

.folder-sheet__footer {
  display: flex;
  gap: 10px;
  margin: 4px -8px 0;
}

.folder-sheet__cancel,
.folder-sheet__other {
  flex: 1;
  height: 44px;
  padding: 0 16px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 650;
}

.folder-sheet__cancel {
  color: var(--text-primary);
}

.folder-sheet__other:disabled {
  opacity: 0.55;
}
</style>
