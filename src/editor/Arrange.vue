<script setup>
import { ref, computed } from 'vue';
import {
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  ArrowUpToLine,
  ArrowDownToLine,
  ArrowUp,
  ArrowDown,
} from '@lucide/vue';
import { align, layerOrder, rotatedBox, distribute, units, enclosingBox } from './arrange';
import { toLocal } from './split';
import { width, height } from './labels';
const props = defineProps(['items', 'selection', 'w', 'h', 'turn', 'mode']);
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
const layers = computed(() => units(props.items));
const selected = computed(() => layers.value.filter((group) => props.selection.includes(group[0])));
const orders = computed(() =>
  [
    [ArrowUpToLine, 'Bring to front', 1, true],
    [ArrowUp, 'Move up', 1, false],
    [ArrowDown, 'Move down', -1, false],
    [ArrowDownToLine, 'Send to back', -1, true],
  ].map(([icon, title, d, extreme]) => {
    const indices = layers.value
      .map((group, i) => (selected.value.includes(group) ? i : -1))
      .filter((i) => i >= 0);
    const order = layerOrder(layers.value.length, indices, d, extreme).flatMap(
      (i) => layers.value[i],
    );
    return { icon, title, order, disabled: order.every((index, i) => index === i) };
  }),
);
function arrange(screenAxis, edge) {
  const [dx, dy] = toLocal(screenAxis === 'x' ? 1 : 0, screenAxis === 'y' ? 1 : 0, props.turn);
  const axis = dx ? 'x' : 'y';
  if (edge !== null) edge *= dx || dy;
  const boxes = selected.value.map((group) =>
    enclosingBox(
      group.map((i) => {
        const o = props.items[i];
        return rotatedBox({ x: o.x, y: o.y, width: width(o), height: height(o) }, o.angle);
      }),
    ),
  );
  const label =
    boxes.length === 1 || target.value === 'label'
      ? { x: props.w / 2, y: props.h / 2, width: props.w, height: props.h }
      : undefined;
  const positions = edge === null ? distribute(boxes, axis) : align(boxes, axis, edge, label);
  const offsets = new Map();
  selected.value.forEach((group, n) =>
    group.forEach((i) => offsets.set(i, positions[n] - boxes[n][axis])),
  );
  emit(
    'align',
    axis,
    props.selection.map((i) => props.items[i][axis] + offsets.get(i)),
  );
}
</script>
<template>
  <section class="arrange">
    <template v-if="mode !== 'order'"
      ><div class="row">
        <strong>Align</strong
        ><select v-if="selected.length > 1" v-model="target" aria-label="Align to">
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
      <div v-if="selected.length >= 3" class="row">
        <strong>Distribute</strong>
        <div>
          <button title="Distribute horizontally" @click="arrange('x', null)">
            <AlignHorizontalSpaceBetween /></button
          ><button title="Distribute vertically" @click="arrange('y', null)">
            <AlignVerticalSpaceBetween />
          </button>
        </div>
      </div> </template
    ><template v-if="mode !== 'align'"
      ><strong>Layer order</strong>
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
            title === 'Bring to front'
              ? 'Front'
              : title === 'Send to back'
                ? 'Back'
                : title.slice(5)
          }}
        </button>
      </div>
    </template>
  </section>
</template>
