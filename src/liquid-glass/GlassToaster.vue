<script setup lang="ts">
/**
 * GlassToaster.vue —— Arrive 动词原语
 * 右下角磨砂堆叠通知：多条折叠为卡片栈，点击展开为带玻璃按钮顶栏的列表；
 * 新通知到来时在允许动效下触发轻柔 gatherPage 吸聚涟漪。
 */
import { computed, watch } from 'vue'
import { gatherPage } from './vendor/glass-gather'
import { clearToasts, dismissToast, useToastStore, type ToastItem } from './toastStore'

const state = useToastStore()
const visibleItems = computed(() => (state.expanded ? state.items : state.items.slice(0, 3)))

watch(
  () => state.items[0]?.id,
  (latestId, prevId) => {
    if (latestId === undefined || latestId === prevId) return
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (root.dataset.motion === 'off' || root.dataset.forceOpaque === 'true') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    try {
      gatherPage({
        x: Math.max(40, window.innerWidth - 150),
        y: Math.max(40, window.innerHeight - 62),
      })
    } catch {
      // 无 WebGL2 时静默跳过页面涟漪
    }
  },
)

function triggerAction(item: ToastItem): void {
  item.onAction?.()
  dismissToast(item.id)
}

function toggleExpand(): void {
  if (state.items.length > 1) state.expanded = !state.expanded
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="state.items.length > 0"
      class="lg-toaster"
      :class="{ 'is-expanded': state.expanded }"
      role="region"
      aria-label="通知"
      aria-live="polite"
      data-glass-skip
    >
      <div v-if="state.expanded && state.items.length > 1" class="lg-toaster__bar">
        <button type="button" class="lg-toaster__ctrl lg-surface lg-surface--clear" @click="state.expanded = false">
          收起
        </button>
        <button type="button" class="lg-toaster__ctrl lg-surface lg-surface--clear" @click="clearToasts">
          全部清除
        </button>
      </div>

      <TransitionGroup name="lg-toast" tag="div" class="lg-toaster__stack">
        <div
          v-for="(item, index) in visibleItems"
          :key="item.id"
          class="lg-toast lg-surface lg-surface--frosted"
          :class="[`is-${item.tone}`, { 'is-stacked': !state.expanded && index > 0 }]"
          :style="
            !state.expanded
              ? {
                  '--stack-i': index,
                  zIndex: 10 - index,
                }
              : undefined
          "
          @click="!state.expanded && index === 0 ? toggleExpand() : undefined"
        >
          <span class="lg-toast__dot" aria-hidden="true" />
          <span class="lg-toast__text">{{ item.message }}</span>
          <button
            v-if="item.actionLabel"
            type="button"
            class="lg-toast__action"
            @click.stop="triggerAction(item)"
          >
            {{ item.actionLabel }}
          </button>
          <button
            type="button"
            class="lg-toast__close"
            aria-label="关闭通知"
            @click.stop="dismissToast(item.id)"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.lg-toaster {
  position: fixed;
  right: 16px;
  bottom: 38px;
  z-index: var(--z-toast);
  width: min(320px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.lg-toaster__bar {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: auto;
}

.lg-toaster__ctrl {
  height: 28px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--text-primary);
}

.lg-toaster__stack {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lg-toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 8px 10px 8px 14px;
  border-radius: 18px;
  color: var(--text-primary);
  font-size: var(--text-sm);
  line-height: 1.4;
  transition:
    transform calc(260ms * var(--motion-scale, 1)) cubic-bezier(0.34, 1.32, 0.64, 1),
    opacity calc(200ms * var(--motion-scale, 1)) var(--ease-out);
}

.lg-toaster:not(.is-expanded) .lg-toast.is-stacked {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  transform: translateY(calc(var(--stack-i, 1) * -7px)) scale(calc(1 - var(--stack-i, 1) * 0.05));
  opacity: calc(1 - var(--stack-i, 1) * 0.28);
  pointer-events: none;
}

.lg-toast__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}

.lg-toast.is-success .lg-toast__dot {
  background: var(--success);
}

.lg-toast.is-warning .lg-toast__dot {
  background: var(--warning);
}

.lg-toast.is-error .lg-toast__dot {
  background: var(--danger);
}

.lg-toast__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lg-toast__action {
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-full);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: var(--text-xs);
  font-weight: 600;
  flex-shrink: 0;
}

.lg-toast__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  color: var(--text-muted);
  flex-shrink: 0;
}

.lg-toast__close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.lg-toast-enter-from,
.lg-toast-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}
</style>
