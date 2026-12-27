<script setup>
import { computed } from 'vue';
const props = defineProps(['name', 'width', 'height', 'split']);
// Keep corner artwork proportional without stretching it along the long side.
// The minimum viewport is 110 × 48 in the picker, 284 × 48 on a P21 half.
const scale = computed(() => Math.min(2, props.width / 80, props.height / 48));
const w = computed(() => props.width / scale.value);
const h = computed(() => props.height / scale.value);
const corners = computed(() => [
  '',
  `translate(${w.value} 0) scale(-1 1)`,
  `translate(0 ${h.value}) scale(1 -1)`,
  `translate(${w.value} ${h.value}) scale(-1 -1)`,
]);
// The print pipeline rotates the source half. Keep the note's two details
// on that half, rather than losing the pencil or fold when clipping.
const noteTransform = computed(() =>
  props.split === 'vertical'
    ? `translate(${w.value} 0) scale(-1 1)`
    : props.split === 'horizontal'
      ? `translate(0 ${h.value}) scale(1 -1)`
      : undefined,
);
</script>
<template>
  <g
    :transform="`scale(${scale})`"
    fill="none"
    stroke="black"
    stroke-width="1.7"
    stroke-linejoin="round"
    stroke-linecap="round"
  >
    <g v-if="name === 'Memo'" :transform="noteTransform">
      <path
        v-if="!split"
        :d="`M${w - 3} ${h - 19} V10 L${w - 10} 3 H3 V${h - 3} H${w - 19} M${w - 10} 3 V10 H${w - 3}`"
      />
      <path
        v-else-if="split === 'vertical'"
        :d="`M${w - 3} ${h - 19} V10 L${w - 10} 3 H0 M0 ${h - 3} H${w - 19} M${w - 10} 3 V10 H${w - 3}`"
      />
      <path
        v-else
        :d="`M3 0 V${h - 10} L10 ${h - 3} H${w - 19} M3 ${h - 10} H10 V${h - 3} M${w - 3} 0 V${h - 19}`"
      />
      <g :transform="`translate(${w - 16} ${h - 16})`"
        ><path d="M0 13 L1 8 L10 -1 L14 3 L5 12 Z M8 1 L12 5 M1 8 L5 12" /><path d="M-20 10 H-4"
      /></g>
    </g>
    <g v-else-if="name === 'Focus'" stroke-width="2.2">
      <path
        :d="`M17 4 H${w - 17} M17 ${h - 4} H${w - 17} M4 17 V${h - 17} M${w - 4} 17 V${h - 17}`"
      />
      <g v-for="(transform, i) in corners" :key="i" :transform
        ><path d="M11 4 H4 V11" /><circle cx="9" cy="9" r="1.15" fill="black" stroke="none"
      /></g>
    </g>
    <g v-else-if="name === 'Clasp'">
      <rect x="9" y="3" :width="w - (split ? 18 : 12)" :height="h - 6" rx="3" stroke-width="2.1" />
      <rect x="13" y="7" :width="w - (split ? 26 : 20)" :height="h - 14" rx="1" />
      <g :transform="`translate(0 ${h / 2})`"
        ><circle cx="5" cy="0" r="3" /><rect
          x="7"
          y="-6"
          width="9"
          height="12"
          rx="1"
          fill="white" /><path d="M11.5 -2 V2"
      /></g>
    </g>
    <g v-else-if="name === 'Ticket'">
      <path
        :d="`M3 3 H${w - 3} V${h / 2 - 5} a5 5 0 0 0 0 10 V${h - 3} H3 V${h / 2 + 5} a5 5 0 0 0 0 -10 Z`"
      />
      <path stroke-dasharray="2 4" :d="`M13 6 V${h - 6} M${w - 13} 6 V${h - 6}`" />
    </g>
    <g v-else-if="name === 'Deco'">
      <path
        :d="`M3 12 L12 3 H${w - 12} L${w - 3} 12 V${h - 12} L${w - 12} ${h - 3} H12 L3 ${h - 12} Z`"
      />
      <g v-for="(transform, i) in corners" :key="i" :transform
        ><path d="M7 18 V14 L14 7 H23" /><path d="M3 3 H8 L3 8 Z" fill="black" stroke="none"
      /></g>
    </g>
    <g v-else-if="name === 'Botanical'">
      <g v-for="angle in [0, 180]" :key="angle" :transform="`rotate(${angle} ${w / 2} ${h / 2})`">
        <path :d="`M24 4 H${w - 10} Q${w - 4} 4 ${w - 4} 10 V${h - 24}`" />
        <path
          d="M4 20 Q5 6 20 4 M7 11 Q2 9 3 2 Q11 3 7 11 M10 9 Q15 5 21 11 Q14 15 10 9 M6 16 Q10 12 14 17 Q10 22 6 16"
          fill="black"
          stroke-width="1"
        />
      </g>
    </g>
  </g>
</template>
