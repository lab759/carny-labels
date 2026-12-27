<script setup>
import { computed } from 'vue';
import { height } from './labels';
const props = defineProps(['item']);
// Inset the stroke so the outer edge stays inside the selection and print bounds.
const geometry = computed(() => {
  const o = props.item;
  const h = height(o);
  const stroke =
    o.filled === false && o.shape !== 'line' ? Math.min(o.stroke ?? 2, o.size / 2, h / 2) : 0;
  const x = (o.size - stroke) / 2,
    y = (h - stroke) / 2;
  const radius = Math.min(x, y) * (o.shape === 'line' ? 1 : 0.4);
  const cut = o.shape === 'line' ? radius * 0.6 : radius;
  return {
    stroke,
    x,
    y,
    radius,
    bevel: `M ${-x + cut} ${-y} H ${x - cut} L ${x} ${-y + cut} V ${y - cut} L ${x - cut} ${y} H ${-x + cut} L ${-x} ${y - cut} V ${-y + cut} Z`,
  };
});
</script>
<template>
  <g
    :fill="geometry.stroke ? 'none' : 'black'"
    :stroke="geometry.stroke ? 'black' : 'none'"
    :stroke-width="geometry.stroke"
    :stroke-linejoin="item.shape === 'rect' ? 'miter' : 'round'"
  >
    <ellipse v-if="item.shape === 'circle'" :rx="geometry.x" :ry="geometry.y" />
    <polygon
      v-else-if="item.shape === 'triangle'"
      :points="`0,${-geometry.y} ${geometry.x},${geometry.y} ${-geometry.x},${geometry.y}`"
    />
    <polygon
      v-else-if="item.shape === 'diamond'"
      :points="`0,${-geometry.y} ${geometry.x},0 0,${geometry.y} ${-geometry.x},0`"
    />
    <path v-else-if="item.corner === 'bevel'" :d="geometry.bevel" />
    <rect
      v-else
      :rx="item.corner === 'round' ? geometry.radius : 0"
      :x="-geometry.x"
      :y="-geometry.y"
      :width="geometry.x * 2"
      :height="geometry.y * 2"
    />
  </g>
</template>
