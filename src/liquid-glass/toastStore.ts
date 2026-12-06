/**
 * toastStore.ts —— 全局 Arrive (GlassToaster) 状态源
 * 支持堆叠队列、语义色、定时自动退场，以及可撤销动作（Undo）。
 */
import { reactive } from 'vue'

export type ToastTone = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  actionLabel?: string
  onAction?: () => void
}

export interface ToastOptions {
  tone?: ToastTone
  duration?: number
  actionLabel?: string
  onAction?: () => void
}

const state = reactive<{ items: ToastItem[]; expanded: boolean }>({
  items: [],
  expanded: false,
})

let nextId = 1
const timers = new Map<number, number>()

export function dismissToast(id: number): void {
  const timer = timers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timers.delete(id)
  }
  const index = state.items.findIndex((item) => item.id === id)
  if (index >= 0) state.items.splice(index, 1)
  if (state.items.length <= 1) state.expanded = false
}

export function clearToasts(): void {
  for (const timer of timers.values()) window.clearTimeout(timer)
  timers.clear()
  state.items.splice(0, state.items.length)
  state.expanded = false
}

export function showToast(message: string, options: ToastOptions = {}): number {
  const id = nextId++
  const item: ToastItem = {
    id,
    message,
    tone: options.tone ?? 'info',
    actionLabel: options.actionLabel,
    onAction: options.onAction,
  }
  // 最新消息置顶
  state.items.unshift(item)
  if (state.items.length > 6) {
    const dropped = state.items.pop()
    if (dropped) dismissToast(dropped.id)
  }

  const duration = options.duration ?? (options.actionLabel ? 4200 : 2600)
  if (duration > 0 && typeof window !== 'undefined') {
    const timer = window.setTimeout(() => dismissToast(id), duration)
    timers.set(id, timer)
  }
  return id
}

export function useToastStore() {
  return state
}
