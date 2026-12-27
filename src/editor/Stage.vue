<script setup>
import { computed, ref, onMounted, onUnmounted, watch } from 'vue';
import { Canvas, FabricImage, FabricText, Rect, Ellipse } from 'fabric';
import { iconSvg, width, height } from './labels';
import { toLocal } from './split';
import { usePointerSelection } from './usePointerSelection';
import Art from './Art.vue';
import Border from './Border.vue';
const p = defineProps(['doc', 'w', 'h', 'zoom', 'engine', 'sel', 'selection', 'turn', 'multi']);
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
const el = ref(),
  root = ref();
let c,
  busy = false,
  drag,
  version = 0;
const gesture = usePointerSelection(p, root, emit, snap);
const { bounds, marquee } = gesture;
const images = new Map();
const overlay = computed(
  () =>
    p.multi ||
    navigator.maxTouchPoints > 0 ||
    p.engine === 'SVG' ||
    p.turn !== 0 ||
    p.selection.length > 1 ||
    p.doc.items.some((o) => o.group),
);
function scale() {
  if (!c) return;
  c.setDimensions({ width: Math.round(p.w * p.zoom), height: Math.round(p.h * p.zoom) });
  c.setZoom(p.zoom);
  c.requestRenderAll();
}
function syncFabricSelection() {
  if (!c || busy) return;
  busy = true;
  const item = c.item(p.sel);
  if (p.sel < 0 || overlay.value) c.discardActiveObject();
  else if (item) c.setActiveObject(item);
  c.requestRenderAll();
  busy = false;
}
async function draw() {
  if (!c) return;
  const id = ++version;
  const alive = new Set(p.doc.items.map((o) => o.src || o.icon));
  for (const key of images.keys()) if (!alive.has(key)) images.delete(key);
  const objects = await Promise.all(
    p.doc.items.map(async (o) => {
      const options = {
        selectable: !o.locked,
        evented: !o.locked,
        left: o.x,
        top: o.y,
        angle: o.angle,
        originX: 'center',
        originY: 'center',
        cornerColor: 'white',
        cornerStrokeColor: '#007e79',
        borderColor: '#007e79',
        cornerStyle: 'circle',
        cornerSize: 12,
        touchCornerSize: 26,
        transparentCorners: false,
        padding: 3,
        lockScalingFlip: true,
      };
      let obj;
      if (o.shape) {
        obj =
          o.shape === 'circle'
            ? new Ellipse({ ...options, rx: o.size / 2, ry: height(o) / 2 })
            : new Rect({ ...options, width: o.size, height: height(o) });
      } else if (o.icon || o.src) {
        const key = o.icon || o.src;
        if (!images.has(key)) {
          const img = new Image();
          img.src =
            o.src || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg(o.icon));
          images.set(
            key,
            img.decode().then(() => img),
          );
        }
        obj = new FabricImage(await images.get(key), options);
        obj.scale(o.size / obj.width);
      } else
        obj = new FabricText(o.text, {
          ...options,
          fontSize: o.size,
          fontFamily: o.font,
          fontWeight: o.bold ? 700 : 400,
        });
      obj.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      return obj;
    }),
  );
  if (!c || id !== version) return;
  busy = true;
  c.clear();
  if (objects.length) c.add(...objects);
  busy = false;
  syncFabricSelection();
}
const guides = ref({});
function snap(n, center) {
  const snapped = Math.abs(n - center) * p.zoom < 5;
  guides.value[center === p.w / 2 ? 'x' : 'y'] = snapped;
  return snapped ? center : n;
}
function index(o) {
  return c.getObjects().indexOf(o);
}
onMounted(() => {
  if (p.engine !== 'Fabric') return;
  c = new Canvas(el.value, { selection: false, preserveObjectStacking: true });
  scale();
  draw();
  const pick = () => {
    if (!busy) emit('select', index(c.getActiveObject()));
  };
  c.on('selection:created', pick);
  c.on('selection:updated', pick);
  c.on('selection:cleared', () => {
    if (!busy) emit('select', -1);
  });
  c.on('mouse:dblclick', (e) => {
    if (e.target) emit('edit', index(e.target));
  });
  c.on('object:moving', ({ target: t }) => {
    t.left = snap(t.left, p.w / 2);
    t.top = snap(t.top, p.h / 2);
  });
  c.on('mouse:up', () => {
    guides.value = {};
  });
  c.on('object:modified', ({ target: t }) => {
    const i = index(t);
    emit('change', i, {
      x: t.left,
      y: t.top,
      size: t.scaleX * (t.fontSize ?? t.width),
      angle: t.angle,
    });
    emit('commit');
  });
});
watch(() => p.zoom, scale);
watch([() => p.sel, overlay], syncFabricSelection);
watch(() => p.doc, draw, { deep: true });
onUnmounted(() => {
  c?.dispose();
  c = null;
});
// Fabric owns single-object handles. Keep multi-select in document coordinates
// rather than converting objects to Fabric ActiveSelection-relative positions.
function background(e) {
  if (!e.isPrimary) {
    gesture.reset();
    return;
  }
  if (!overlay.value && c && e.target === c.upperCanvasEl && !c.findTarget(e).target) {
    e.preventDefault();
    gesture.begin(e, -1);
  }
}
function fabricToggle(e) {
  if (
    !c ||
    e.target !== c.upperCanvasEl ||
    p.selection.length > 1 ||
    !(e.shiftKey || e.ctrlKey || e.metaKey)
  )
    return;
  e.stopPropagation();
  e.preventDefault();
  const i = index(c.findTarget(e).target);
  if (i >= 0) emit('select', i, e);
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
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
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
  e.currentTarget.setPointerCapture(e.pointerId);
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
    @pointerdown.capture="background"
    @contextmenu.prevent
    @mousedown.capture="fabricToggle"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
  >
    <template v-if="engine === 'Fabric'"
      ><svg class="art" :viewBox="`0 0 ${w} ${h}`">
        <Border :w :h :id="doc.border" :split="doc.perHalf ? undefined : doc.split" /></svg
      ><canvas ref="el"
    /></template>
    <Art v-else class="art" :doc :w :h />
    <div v-if="overlay" class="hits" @pointerdown.self="gesture.begin($event, -1)">
      <div
        v-for="(o, i) of doc.items"
        :key="i"
        class="hit"
        :class="{ locked: o.locked, selected: selection.includes(i) }"
        :style="{
          left: o.x * zoom + 'px',
          top: o.y * zoom + 'px',
          width: width(o) * zoom + 6 + 'px',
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
        <template v-if="i === sel && !multi"
          ><span v-for="k in 4" :key="k" @pointerdown.stop="start($event, i, 'scale')" /><span
            class="rot"
            @pointerdown.stop="start($event, i, 'rotate')"
        /></template>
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
