<script setup lang="ts">
import { computed } from 'vue';
import type { Split } from './split';
const props = defineProps<{
  width: number;
  height: number;
  mmWidth: number;
  mmHeight: number;
  split?: Split;
}>();
// Use separate scales: the printable dot counts and nominal stock dimensions
// are not necessarily in the same ratio. Text stays at screen size on zoom.
function ticks(length: number, mm: number, fold: boolean) {
  const pitch = length / mm;
  const step = pitch >= 8 ? 5 : 10;
  return Array.from({ length: mm + 1 }, (_, n) => {
    const atFold = fold && n === mm / 2;
    const end = n === 0 || n === mm;
    const distances = [n, mm - n];
    if (fold) distances.push(Math.abs(mm / 2 - n));
    const label = atFold || end || (n % step === 0 && Math.min(...distances) * pitch >= 24);
    return { n, pos: n * pitch, label, atFold, size: label ? 10 : n % 5 === 0 ? 7 : 4 };
  });
}
const horizontal = computed(() => ticks(props.width, props.mmWidth, props.split === 'vertical'));
const vertical = computed(() => ticks(props.height, props.mmHeight, props.split === 'horizontal'));
</script>
<template>
  <svg
    class="rulers"
    :width="width"
    :height="height"
    role="img"
    :aria-label="`Millimeter rulers: ${mmWidth} × ${mmHeight} mm`"
  >
    <text x="-25" y="-22" class="unit">mm</text>
    <g
      v-for="t in horizontal"
      :key="`x${t.n}`"
      :transform="`translate(${t.pos} 0)`"
      :class="{ marker: t.atFold }"
    >
      <line y1="-6" :y2="-6 - t.size" />
      <text v-if="t.label" y="-23">{{ t.n }}</text>
    </g>
    <g
      v-for="t in vertical"
      :key="`y${t.n}`"
      :transform="`translate(0 ${t.pos})`"
      :class="{ marker: t.atFold }"
    >
      <line x1="-6" :x2="-6 - t.size" />
      <text v-if="t.label" x="-26">{{ t.n }}</text>
    </g>
  </svg>
</template>
<style scoped>
.rulers {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
  user-select: none;
  color: #516c6f;
  font:
    11px system-ui,
    sans-serif;
  font-variant-numeric: tabular-nums;
}
text {
  fill: currentColor;
  text-anchor: middle;
  dominant-baseline: central;
  paint-order: stroke;
  stroke: #f0f5f5;
  stroke-width: 3px;
  stroke-linejoin: round;
}
line {
  stroke: currentColor;
  stroke-width: 1.2px;
}
.unit,
.marker {
  color: var(--teal);
  font-weight: 700;
}
.marker line {
  stroke-width: 2.5px;
}
</style>
