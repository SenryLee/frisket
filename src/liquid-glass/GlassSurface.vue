<script setup lang="ts">
/**
 * GlassSurface.vue —— 通用 Liquid Glass 容器 / 按钮 / 浮层
 * 自动挂载共享 WebGL2 渲染层，未就绪或降级时使用 CSS Fresnel 玻璃兜底。
 */
import { ref } from 'vue'
import { useLiquidGlass, type LiquidMaterial } from './useLiquidGlass'

const props = withDefaults(
  defineProps<{
    as?: string
    material?: LiquidMaterial
    button?: boolean
    pull?: boolean
    tint?: number
    blur?: number
    backdrop?: string
    live?: boolean
    disabled?: boolean
  }>(),
  {
    as: 'div',
    material: 'clear',
    button: undefined,
    pull: undefined,
    tint: undefined,
    blur: undefined,
    backdrop: undefined,
    live: false,
    disabled: false,
  },
)

const el = ref<HTMLElement | null>(null)

const { repaint } = useLiquidGlass(el, () => ({
  material: props.material,
  button: props.button,
  pull: props.pull,
  tint: props.tint,
  blur: props.blur,
  backdrop: props.backdrop,
  live: props.live,
  disabled: props.disabled,
}))

defineExpose({ el, repaint })
</script>

<template>
  <component
    :is="as"
    ref="el"
    class="lg-surface"
    :class="[`lg-surface--${material}`]"
  >
    <slot />
  </component>
</template>
