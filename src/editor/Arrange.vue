<script setup>
import { ref, computed } from 'vue';
import {
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowUp,
  ArrowDown,
} from '@lucide/vue';
import { align, layerOrder, rotatedBox } from './arrange';
import { width, height } from './labels';
const props = defineProps(['items', 'selection', 'w', 'h']);
const emit = defineEmits(['align', 'order']);
const target = ref('selection');
const axes = [
  [
    'x',
    [
      [AlignStartVertical, 'Align left'],
      [AlignCenterVertical, 'Center horizontally'],
      [AlignEndVertical, 'Align right'],
    ],
  ],
  [
    'y',
    [
      [AlignStartHorizontal, 'Align top'],
      [AlignCenterHorizontal, 'Center vertically'],
      [AlignEndHorizontal, 'Align bottom'],
    ],
  ],
];
const orders = computed(() =>
  [
    [ArrowUpToLine, 'Bring to front', 1, true],
    [ArrowUp, 'Move up', 1, false],
    [ArrowDown, 'Move down', -1, false],
    [ArrowDownToLine, 'Send to back', -1, true],
  ].map(([icon, title, d, extreme]) => {
    const order = layerOrder(props.items.length, props.selection, d, extreme);
    return { icon, title, order, disabled: order.every((index, i) => index === i) };
  }),
);
function arrange(axis, edge) {
  const boxes = props.selection.map((i) => {
    const o = props.items[i];
    return rotatedBox({ x: o.x, y: o.y, width: width(o), height: height(o) }, o.angle);
  });
  const label =
    boxes.length === 1 || target.value === 'label'
      ? { x: props.w / 2, y: props.h / 2, width: props.w, height: props.h }
      : undefined;
  emit('align', axis, align(boxes, axis, edge, label));
}
</script>
<template>
  <section class="arrange">
    <div class="row">
      <strong>Align</strong
      ><select v-if="selection.length > 1" v-model="target" aria-label="Align to">
        <option value="selection">Selection</option>
        <option value="label">Group to label</option></select
      ><small v-else>To label</small>
    </div>
    <div class="align-grid">
      <div v-for="[axis, controls] in axes" :key="axis">
        <button
          v-for="([icon, title], i) of controls"
          :key="title"
          :title
          :aria-label="title"
          @click="arrange(axis, i - 1)"
        >
          <component :is="icon" />
        </button>
      </div>
    </div>
    <strong>Layer order</strong>
    <div class="order-grid">
      <button
        v-for="{ icon, title, order, disabled } of orders"
        :key="title"
        :title
        :aria-label="title"
        :disabled
        @click="emit('order', order)"
      >
        <component :is="icon" />{{
          title === 'Bring to front' ? 'Front' : title === 'Send to back' ? 'Back' : title.slice(5)
        }}
      </button>
    </div>
  </section>
</template>
