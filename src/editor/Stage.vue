<script setup>
import { ref } from 'vue';
import { width, height } from './labels';
import { toLocal } from './split';
import { usePointerSelection } from './usePointerSelection';
import { dragShape } from './shapeDrag';
import Art from './Art.vue';
const p = defineProps(['doc', 'w', 'h', 'zoom', 'sel', 'selection', 'turn', 'multi']);
const emit = defineEmits([
  'select',
  'change',
  'edit',
  'commit',
  'shift',
  'toggle',
  'hold',
  'marquee',
  'pan',
]);
const root = ref();
const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const horizontal = [
  [-1, 0],
  [1, 0],
];
const vertical = [
  [0, -1],
  [0, 1],
];
function handleCursor(o, [x, y]) {
  if (o.shape === 'line') return 'crosshair';
  const angle = (Math.atan2(y, x) * 180) / Math.PI + o.angle + p.turn * 90;
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][
    (Math.round(angle / 45) + 16) % 4
  ];
}
function handles(o) {
  if (o.shape === 'line') return horizontal;
  if (!o.shape) return corners;
  return [
    ...corners,
    ...(height(o) * p.zoom >= 52 ? horizontal : []),
    ...(o.size * p.zoom >= 52 ? vertical : []),
  ];
}
let drag;
const gesture = usePointerSelection(p, root, emit, snap);
const { bounds, marquee } = gesture;
const guides = ref({});
function snap(n, center) {
  const snapped = Math.abs(n - center) * p.zoom < 5;
  guides.value[center === p.w / 2 ? 'x' : 'y'] = snapped;
  return snapped ? center : n;
}
function vector(e, r, o) {
  const [x, y] = toLocal(
    e.clientX - r.left - r.width / 2,
    e.clientY - r.top - r.height / 2,
    p.turn,
  );
  return [x + (p.w / 2 - o.x) * p.zoom, y + (p.h / 2 - o.y) * p.zoom];
}
function start(e, i, action) {
  if (e.button !== 0 || !e.isPrimary) return;
  if ((e.shiftKey && !Array.isArray(action)) || e.ctrlKey || e.metaKey) {
    emit('select', i, e);
    return;
  }
  if (action === 'move' && (p.multi || e.pointerType !== 'mouse')) {
    gesture.begin(e, i);
    return;
  }
  if (p.doc.items[i].group && !p.selection.includes(i)) {
    emit('select', i);
    drag = {
      group: p.doc.items.flatMap((o, n) => (o.group === p.doc.items[i].group ? [n] : [])),
      x: e.clientX,
      y: e.clientY,
    };
    root.value.setPointerCapture(e.pointerId);
    return;
  }
  if (p.selection.length > 1 && p.selection.includes(i)) {
    drag = { group: [...p.selection], x: e.clientX, y: e.clientY };
    root.value.setPointerCapture(e.pointerId);
    return;
  }
  emit('select', i);
  const o = p.doc.items[i];
  const r = root.value.getBoundingClientRect();
  const [dx, dy] = vector(e, r, o);
  drag = { i, action, o: { ...o }, dx, dy, r };
  const target = Array.isArray(action) ? root.value : e.currentTarget;
  target.setPointerCapture(e.pointerId);
}
function move(e) {
  if (gesture.move(e)) return;
  if (!drag || !e.isPrimary) return;
  if (drag.group) {
    emit(
      'shift',
      drag.group,
      ...toLocal((e.clientX - drag.x) / p.zoom, (e.clientY - drag.y) / p.zoom, p.turn),
    );
    drag.x = e.clientX;
    drag.y = e.clientY;
    return;
  }
  const { i, action, o, dx, dy, r } = drag,
    z = p.zoom;
  const [x, y] = vector(e, r, o);
  if (Array.isArray(action)) {
    emit('change', i, dragShape(o, action, (x - dx) / z, (y - dy) / z, e.shiftKey));
    return;
  }
  emit(
    'change',
    i,
    action === 'move'
      ? { x: snap(o.x + (x - dx) / z, p.w / 2), y: snap(o.y + (y - dy) / z, p.h / 2) }
      : action === 'rotate'
        ? { angle: (o.angle + ((Math.atan2(y, x) - Math.atan2(dy, dx)) * 180) / Math.PI) % 360 }
        : { size: (o.size * Math.hypot(x, y)) / Math.max(1, Math.hypot(dx, dy)) },
  );
}
function end(e) {
  gesture.end(e);
  if (!e.isPrimary) return;
  guides.value = {};
  if (drag) {
    drag = null;
    emit('commit');
  }
}
</script>
<template>
  <div
    ref="root"
    class="stage"
    :style="{ width: w * zoom + 'px', height: h * zoom + 'px' }"
    @pointerdown.capture="!$event.isPrimary && gesture.reset()"
    @contextmenu.prevent
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
  >
    <Art class="art" :doc :w :h />
    <div class="hits" @pointerdown.self="gesture.begin($event, -1)">
      <div
        v-for="(o, i) of doc.items"
        :key="i"
        class="hit"
        :class="{ locked: o.locked, selected: selection.includes(i), line: o.shape === 'line' }"
        :style="{
          left: o.x * zoom + 'px',
          top: o.y * zoom + 'px',
          width: width(o) * zoom + (o.shape === 'line' ? 0 : 6) + 'px',
          height: height(o) * zoom + 6 + 'px',
          transform: `translate(-50%,-50%) rotate(${o.angle}deg)`,
        }"
        @pointerdown.stop="start($event, i, 'move')"
        @dblclick="!multi && emit('edit', i)"
      >
        <b
          v-if="selection.includes(i) && (multi || selection.length > 1)"
          class="tick"
          :style="{ transform: `rotate(${-o.angle - turn * 90}deg)` }"
          >✓</b
        >
        <template v-if="i === sel && !multi">
          <span
            v-for="dir in handles(o)"
            :key="dir.join(',')"
            :class="{ endpoint: o.shape === 'line', edge: o.shape !== 'line' && dir.includes(0) }"
            :style="{
              left: (dir[0] + 1) * 50 + '%',
              top: (dir[1] + 1) * 50 + '%',
              cursor: handleCursor(o, dir),
            }"
            @pointerdown.stop="start($event, i, o.shape ? dir : 'scale')"
          />
          <span
            v-if="o.shape !== 'line'"
            class="rot"
            @pointerdown.stop="start($event, i, 'rotate')"
          />
        </template>
      </div>
    </div>
    <div v-if="bounds" class="selection-bounds" :style="gesture.style(bounds)" />
    <div v-if="marquee" class="selection-box" :style="gesture.style(marquee)" />
    <div
      v-if="guides.x"
      class="absolute pointer-events-none inset-y-0 left-1/2 border-l border-dashed border-teal-500"
    />
    <div
      v-if="guides.y"
      class="absolute pointer-events-none inset-x-0 top-1/2 border-t border-dashed border-teal-500"
    />
  </div>
</template>
