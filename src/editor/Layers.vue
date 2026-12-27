<script setup>
import { computed, ref } from 'vue';
import {
  Layers,
  GripVertical,
  Lock,
  LockOpen,
  Group,
  Type,
  Image as ImageIcon,
  Frame,
  Minus,
  Square,
  Circle,
  Triangle,
  Diamond,
} from '@lucide/vue';
import { units } from './arrange';
import { icons, borders } from './labels';
const shapes = { line: Minus, rect: Square, circle: Circle, triangle: Triangle, diamond: Diamond };
const props = defineProps(['doc', 'selection', 'compact']);
const emit = defineEmits(['select', 'toggle', 'order', 'lock', 'all', 'clear', 'border']);
const rows = computed(() =>
  units(props.doc.items)
    .reverse()
    .map((indices) => {
      const i = indices[0],
        o = props.doc.items[i];
      return {
        i,
        indices,
        locked: o.locked,
        name: o.group
          ? `Group · ${indices.length} items`
          : o.icon || o.name || o.shape || o.text || 'Empty text',
        icon: o.group ? Group : icons[o.icon] || shapes[o.shape] || (o.src ? ImageIcon : Type),
      };
    }),
);
const unlocked = computed(() => props.doc.items.filter((o) => !o.locked).length);
const drag = ref(null);
function start(e, index) {
  if (e.button !== 0 || !e.isPrimary) return;
  drag.value = { index };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function move(e) {
  if (!drag.value) return;
  const row = e.currentTarget
    .getRootNode()
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest('[data-layer]');
  drag.value.to = row ? Number(row.dataset.layer) : undefined;
}
function drop() {
  if (!drag.value) return;
  const { index, to } = drag.value;
  drag.value = null;
  if (to == null || to === index) return;
  const list = [...rows.value];
  list.splice(to, 0, list.splice(index, 1)[0]);
  emit(
    'order',
    list.reverse().flatMap((row) => row.indices),
  );
}
</script>
<template>
  <section class="layers">
    <div class="row">
      <h3><Layers />Layers</h3>
      <button v-if="unlocked" @click="selection.length === unlocked ? emit('clear') : emit('all')">
        {{ selection.length === unlocked ? 'Clear' : 'Select all' }}
      </button>
    </div>
    <small v-if="rows.length > 1">{{
      compact
        ? 'Tick to select. Drag grips to reorder.'
        : 'Shift-click to select. Drag grips to reorder.'
    }}</small>
    <div
      v-for="(row, index) in rows"
      :key="row.i"
      :data-layer="index"
      class="layer-entry"
      :class="{
        chosen: selection.includes(row.i),
        below: drag?.to === index && index > drag.index,
        above: drag?.to === index && index < drag.index,
      }"
    >
      <button
        class="grip"
        title="Drag to reorder"
        :disabled="row.locked"
        @pointerdown="start($event, index)"
        @pointermove="move"
        @pointerup="drop"
        @pointercancel="drag = null"
      >
        <GripVertical />
      </button>
      <input
        type="checkbox"
        :disabled="row.locked"
        :aria-label="'Select layer ' + (row.i + 1)"
        :checked="selection.includes(row.i)"
        @change="emit('toggle', row.i)"
      />
      <button :disabled="row.locked" :title="row.name" @click="emit('select', row.i, $event)">
        <component :is="row.icon" /><span>{{ row.name }}</span>
      </button>
      <button
        class="lock"
        :aria-label="(row.locked ? 'Unlock ' : 'Lock ') + row.name"
        :title="row.locked ? 'Unlock' : 'Lock'"
        @click="emit('lock', row.indices)"
      >
        <component :is="row.locked ? Lock : LockOpen" />
      </button>
    </div>
    <button @click="emit('border')"><Frame />{{ borders[doc.border] }} border</button>
  </section>
</template>
