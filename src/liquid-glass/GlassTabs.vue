<script setup lang="ts">
/**
 * GlassTabs.vue —— Travel 动词原语
 * 选中态以清透液态玻璃透镜在轨道上弹簧滑行（SPRINGS.slide 等效阻尼曲线）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLiquidGlass } from './useLiquidGlass'

export interface GlassTabOption {
  value: string
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: readonly GlassTabOption[]
    label?: string
    size?: 'sm' | 'md'
  }>(),
  {
    label: '选项卡',
    size: 'sm',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const trackRef = ref<HTMLElement | null>(null)
const lensRef = ref<HTMLElement | null>(null)
const itemRefs = ref<Array<HTMLButtonElement | null>>([])

const lensStyle = ref<{ transform: string; width: string; opacity: string }>({
  transform: 'translateX(0px)',
  width: '0px',
  opacity: '0',
})

const { repaint } = useLiquidGlass(lensRef, () => ({
  material: 'clear',
  button: false,
  pull: false,
  tint: 0.42,
}))

const activeIndex = computed(() =>
  Math.max(
    0,
    props.options.findIndex((o) => o.value === props.modelValue),
  ),
)

function measure(): void {
  const track = trackRef.value
  const btn = itemRefs.value[activeIndex.value]
  if (!track || !btn) return
  const left = btn.offsetLeft - 3
  const width = btn.offsetWidth
  if (width <= 0) return
  lensStyle.value = {
    transform: `translateX(${left}px)`,
    width: `${width}px`,
    opacity: '1',
  }
  repaint()
}

let ro: ResizeObserver | null = null

onMounted(() => {
  void nextTick(measure)
  if (trackRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => measure())
    ro.observe(trackRef.value)
  }
})

onBeforeUnmount(() => {
  ro?.disconnect()
})

watch(
  () => [props.modelValue, props.options.length] as const,
  () => {
    void nextTick(measure)
  },
)

function setItemRef(index: number, node: unknown): void {
  itemRefs.value[index] = node instanceof HTMLButtonElement ? node : null
}

function select(value: string): void {
  if (value === props.modelValue) return
  emit('update:modelValue', value)
}
</script>

<template>
  <div
    ref="trackRef"
    class="lg-tabs"
    :class="[`lg-tabs--${size}`]"
    role="tablist"
    :aria-label="label"
  >
    <div ref="lensRef" class="lg-tabs__lens lg-surface lg-surface--clear" :style="lensStyle" aria-hidden="true" />
    <button
      v-for="(option, index) in options"
      :key="option.value"
      :ref="(node) => setItemRef(index, node)"
      type="button"
      role="tab"
      class="lg-tabs__item"
      :class="{ 'is-active': option.value === modelValue }"
      :aria-selected="option.value === modelValue"
      @click="select(option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.lg-tabs {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: var(--radius-full);
  background: var(--bg-sunken);
  border: 1px solid var(--border-subtle);
  flex-shrink: 0;
  user-select: none;
  -webkit-user-select: none;
}

.lg-tabs--sm {
  height: 32px;
}

.lg-tabs--md {
  height: 36px;
}

.lg-tabs__lens {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: var(--radius-full);
  pointer-events: none;
  transition:
    transform calc(300ms * var(--motion-scale, 1)) cubic-bezier(0.34, 1.38, 0.64, 1),
    width calc(300ms * var(--motion-scale, 1)) cubic-bezier(0.34, 1.38, 0.64, 1),
    opacity calc(150ms * var(--motion-scale, 1)) ease;
}

.lg-tabs__item {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  height: 100%;
  padding: 0 11px;
  border-radius: var(--radius-full);
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  white-space: nowrap;
  transition: color var(--dur-fast-eff) var(--ease-out);
}

.lg-tabs__item:hover {
  color: var(--text-secondary);
}

.lg-tabs__item.is-active {
  color: var(--text-primary);
}
</style>
