<script setup>
import { defineAsyncComponent, computed, ref, nextTick, onMounted, onUnmounted } from 'vue';
import { useElementSize, useMediaQuery } from '@vueuse/core';
import {
  Undo2,
  Redo2,
  Eye,
  LayoutTemplate,
  Type,
  Smile,
  Frame,
  Minus,
  Plus,
  Maximize2,
  Trash2,
  Copy,
  Layers,
  SlidersHorizontal,
  X,
  Check,
  MousePointer2,
  Bold,
  ImagePlus,
  FolderOpen,
  Table2,
  Square,
  Circle,
  Image as ImageIcon,
} from '@lucide/vue';
import logo from '../assets/carnylabels.png';
import { templates, make, icons, borders, shapes } from './labels';
import Art from './Art.vue';
import Arrange from './Arrange.vue';
import Stage from './Stage.vue';
import Border from './Border.vue';
import { profiles } from '../printing/pipeline';
import PrintPanel from '../printing/PrintPanel.vue';
const InsertPanel = defineAsyncComponent(() => import('../assets-editor/InsertPanel.vue'));
import BatchPanel from '../batch/BatchPanel.vue';
import LibraryPanel from '../library/LibraryPanel.vue';
import { loadDraft, saveDraft } from '../library/storage';
import { renderJobs } from './raster';
const modal = ref(''),
  rows = ref([]),
  saved = ref(''),
  shapeIcons = { line: Minus, rect: Square, circle: Circle };
const texts = computed(() => doc.value.items.filter((o) => 'text' in o).map((o) => o.text));
const payload = computed(() => ({ device: device.value, doc: doc.value }));
function openPanel(name) {
  sheet.value = '';
  modal.value = name;
}
function insert(asset) {
  add({ ...asset, size: Math.min(w.value * 0.75, h.value * 0.74 * asset.aspect) });
  modal.value = '';
}
function restore(label) {
  device.value = label.device;
  designs.value[label.device] = label.doc;
  pick(-1);
  mag.value = 1;
  rows.value = [];
  modal.value = '';
  commit();
}
async function persist() {
  try {
    await saveDraft({ ...payload.value, designs: designs.value });
    saved.value = 'Saved locally';
  } catch {
    saved.value = 'Session only';
  }
}
onMounted(async () => {
  try {
    const draft = await loadDraft();
    if (!draft || cursor.value) return;
    device.value = draft.device;
    if (draft.designs) designs.value = draft.designs;
    else designs.value[device.value] = draft.doc;
    stack.value = [snapshot()];
    saved.value = 'Saved locally';
  } catch {
    saved.value = 'Session only';
  }
});
const engines = ['Fabric', 'SVG'],
  engine = ref('SVG'),
  device = ref('P21'),
  portrait = computed(() => device.value === 'PM220'),
  w = computed(() => profiles[device.value].width),
  h = computed(() => profiles[device.value].height);
const library = ['Templates', 'Icons', 'Borders'],
  tabs = [LayoutTemplate, Smile, Frame],
  tab = ref(0),
  sheet = ref(''),
  compact = useMediaQuery('(max-width: 960px)'),
  mobile = useMediaQuery('(max-width: 700px)');
const designs = ref({ P21: make(0, false), PM220: make(1, true) }),
  doc = computed(() => designs.value[device.value]),
  selection = ref([]),
  sel = computed(() => (selection.value.length === 1 ? selection.value[0] : -1)),
  obj = computed(() => doc.value.items[sel.value]),
  textInput = ref(),
  area = ref(),
  mag = ref(1);
const { width: aw, height: ah } = useElementSize(area);
const zoom = computed(
  () =>
    Math.max(
      0.1,
      Math.min((aw.value - (mobile.value ? 36 : 78)) / w.value, (ah.value - 100) / h.value, 3.8),
    ) * mag.value,
);
const snapshot = () => JSON.stringify([device.value, designs.value]);
const stack = ref([snapshot()]),
  cursor = ref(0);
function commit() {
  const data = snapshot();
  if (data === stack.value[cursor.value]) return;
  stack.value.splice(++cursor.value, Infinity, data);
  persist();
  while (
    stack.value.length > 2 &&
    (stack.value.length > 80 || stack.value.reduce((n, entry) => n + entry.length, 0) > 24000000)
  ) {
    stack.value.shift();
    cursor.value--;
  }
}
function step(d) {
  if (!stack.value[cursor.value + d]) return;
  cursor.value += d;
  const [printer, docs] = JSON.parse(stack.value[cursor.value]);
  device.value = printer;
  designs.value = docs;
  pick(-1);
  rows.value = [];
  persist();
}
function toggle(i) {
  selection.value = selection.value.includes(i)
    ? selection.value.filter((n) => n !== i)
    : [...selection.value, i];
}
function selectAll() {
  selection.value = doc.value.items.map((_, i) => i);
}
function pick(i, event) {
  if (i >= 0 && (event?.shiftKey || event?.metaKey || event?.ctrlKey)) {
    toggle(i);
    return;
  }
  selection.value = i < 0 ? [] : [i];
  if (i < 0) sheet.value = '';
}
function setPrinter(e) {
  rows.value = [];
  device.value = e.target.value;
  pick(-1);
  mag.value = 1;
  commit();
}
function apply(i) {
  rows.value = [];
  designs.value[device.value] = i < 0 ? { border: 0, items: [] } : make(i, portrait.value);
  pick(-1);
  commit();
}
const round = (v) => Math.round(v * 10) / 10;
function change(i, patch) {
  const o = doc.value.items[i];
  if (!o) return;
  for (const [key, val] of Object.entries(patch)) {
    const limit = { size: [1, 512], x: [0, w.value], y: [0, h.value], angle: [-359, 359] }[key];
    o[key] = limit ? round(Math.max(limit[0], Math.min(limit[1], Number(val) || 0))) : val;
  }
}
function update(patch) {
  change(sel.value, patch);
  commit();
}
function add(o) {
  pick(doc.value.items.push({ x: w.value / 2, y: h.value / 2, angle: 0, ...o }) - 1);
  sheet.value = '';
  commit();
}
function remove() {
  if (!selection.value.length) return;
  doc.value.items = doc.value.items.filter((_, i) => !selection.value.includes(i));
  pick(-1);
  commit();
}
function reorder(order) {
  doc.value.items = order.map((i) => doc.value.items[i]);
  selection.value = selection.value.map((i) => order.indexOf(i));
  commit();
}
function arrange(axis, positions) {
  selection.value.forEach((i, n) => change(i, { [axis]: positions[n] }));
  commit();
}
function shift(indices, dx, dy) {
  const items = indices.map((i) => doc.value.items[i]);
  const xs = items.map((o) => o.x),
    ys = items.map((o) => o.y);
  dx = Math.max(-Math.min(...xs), Math.min(w.value - Math.max(...xs), dx));
  dy = Math.max(-Math.min(...ys), Math.min(h.value - Math.max(...ys), dy));
  indices.forEach((i) => {
    const o = doc.value.items[i];
    change(i, { x: o.x + dx, y: o.y + dy });
  });
}
function edit(i) {
  if (i < 0) return;
  pick(i);
  sheet.value = compact.value ? 'properties' : '';
  nextTick(() => textInput.value?.select());
}
function resetZoom() {
  mag.value = 1;
  nextTick(() => area.value?.scrollTo(0, 0));
}
function addText() {
  add({ text: 'New text', size: 18, font: 'Arial', bold: true });
  edit(sel.value);
}
function key(e) {
  if (modal.value) return;
  if (e.key === 'Escape') {
    pick(-1);
    return;
  }
  if (/INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    step(e.shiftKey ? 1 : -1);
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    selectAll();
  } else if (selection.value.length) {
    if (['Backspace', 'Delete'].includes(e.key)) remove();
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const n = e.shiftKey ? 5 : 1;
      shift(
        selection.value,
        { ArrowLeft: -n, ArrowRight: n }[e.key] || 0,
        { ArrowUp: -n, ArrowDown: n }[e.key] || 0,
      );
      commit();
    }
  }
}
onMounted(() => window.addEventListener('keydown', key));
onUnmounted(() => window.removeEventListener('keydown', key));
</script>
<template>
  <div class="studio">
    <header>
      <img :src="logo" alt="Carny Labels" />
      <div class="sep" />
      <div class="history">
        <button title="Undo" :disabled="!cursor" @click="step(-1)"><Undo2 /></button
        ><button title="Redo" :disabled="cursor === stack.length - 1" @click="step(1)">
          <Redo2 />
        </button>
      </div>
      <div class="switch" aria-label="Editor engine">
        <button
          v-for="name of engines"
          :key="name"
          :aria-pressed="engine === name"
          :class="{ active: engine === name }"
          @click="engine = name"
        >
          {{ name }}
        </button>
      </div>
      <div class="actions">
        <button v-if="!mobile" @click="openPanel('library')"><FolderOpen />My labels</button
        ><button v-if="!mobile" @click="openPanel('batch')">
          <Table2 />Batch {{ rows.length || '' }}</button
        ><button class="primary" @click="openPanel('print')">
          <Eye />{{ mobile ? 'Preview' : 'Preview & print' }}
        </button>
      </div>
    </header>
    <main>
      <div v-if="compact && sheet" class="fixed inset-0 z-4 bg-black/20" @click="sheet = ''" />
      <aside v-show="!compact || sheet === 'lib'" class="library">
        <div class="row">
          <h2>Library</h2>
          <button v-if="compact" @click="sheet = ''" title="Close"><X /></button>
        </div>
        <div v-if="mobile" class="row">
          <button @click="openPanel('library')"><FolderOpen />My labels</button
          ><button @click="openPanel('batch')"><Table2 />Batch {{ rows.length || '' }}</button>
        </div>
        <nav>
          <button v-for="(name, i) in library" :class="{ chosen: tab === i }" @click="tab = i">
            <component :is="tabs[i]" />{{ name }}
          </button>
        </nav>
        <div v-if="tab === 0" class="cards">
          <button class="blank" @click="apply(-1)"><Plus />Blank label</button
          ><button v-for="(t, i) in templates" :key="i" class="card" @click="apply(i)">
            <div><Art :w="284" :h="96" :doc="make(i, false)" /></div>
            {{ t[0] }}
          </button>
        </div>
        <div v-if="tab === 1" class="icons">
          <button
            v-for="(aspect, shape) of shapes"
            :title="shape"
            @click="add({ shape, aspect, size: 44 })"
          >
            <component :is="shapeIcons[shape]" /></button
          ><button title="Insert image or code" @click="openPanel('insert')"><ImagePlus /></button
          ><button
            v-for="(icon, name) of icons"
            :title="name"
            @click="add({ icon: name, size: 36 })"
          >
            <component :is="icon" />
          </button>
        </div>
        <div v-if="tab === 2" class="borders">
          <button
            v-for="(name, i) in borders"
            :class="{ chosen: i === doc.border }"
            @click="
              doc.border = i;
              commit();
              sheet = '';
            "
          >
            <svg viewBox="0 0 110 48"><Border :w="110" :h="48" :id="i" /></svg>{{ name }}
          </button>
        </div>
      </aside>
      <section class="desk">
        <div class="bar">
          <label
            ><select aria-label="Printer" :value="device" @change="setPrinter">
              <option value="P21">Nelko P21</option>
              <option value="PM220">Nelko PM220</option>
            </select></label
          ><small>{{ portrait ? '30 × 40' : '40 × 14' }} mm</small><span class="grow" /><button
            v-if="mobile"
            title="My labels"
            @click="openPanel('library')"
          >
            <FolderOpen /></button
          ><button title="Images, QR codes and barcodes" @click="openPanel('insert')">
            <ImagePlus /><span v-if="!compact">Insert</span></button
          ><button v-if="!compact" class="add" @click="addText"><Plus />Add text</button>
          <div v-else class="history">
            <button title="Undo" :disabled="!cursor" @click="step(-1)"><Undo2 /></button
            ><button title="Redo" :disabled="cursor === stack.length - 1" @click="step(1)">
              <Redo2 />
            </button>
          </div>
        </div>
        <div class="workspace" ref="area" @pointerdown.self="pick(-1)">
          <div class="paper m-auto">
            <Stage
              :key="engine + device"
              :doc
              :w
              :h
              :zoom
              :engine
              :sel
              :selection
              @shift="shift"
              @select="pick"
              @edit="edit"
              @change="change"
              @commit="commit"
            />
            <div class="size">{{ w }} × {{ h }} dots</div>
          </div>
        </div>
        <div class="foot">
          <small v-show="!compact">{{ saved }}</small>
          <div class="zoomer">
            <button title="Zoom out" @click="mag = Math.max(0.5, mag - 0.25)"><Minus /></button
            ><button title="Fit to screen" @click="resetZoom">
              <Maximize2 />{{ Math.round(mag * 100) }}%</button
            ><button title="Zoom in" @click="mag = Math.min(3, mag + 0.25)"><Plus /></button>
          </div>
          <small v-if="!mobile"
            >{{ engine === 'Fabric' ? 'Fabric.js' : 'Native SVG' }} ·
            {{ doc.items.length }} elements</small
          >
        </div>
        <div v-if="compact" class="dock">
          <button
            v-for="(name, i) of library"
            @click="
              tab = i;
              sheet = 'lib';
            "
          >
            <component :is="tabs[i]" />{{ name }}</button
          ><button @click="addText"><Type />Text</button
          ><button :class="{ chosen: selection.length }" @click="sheet = 'properties'">
            <SlidersHorizontal />{{ selection.length ? 'Edit' : 'Layers' }}
          </button>
        </div>
      </section>
      <aside v-show="!compact || sheet === 'properties'" class="props">
        <div class="row">
          <h2>Properties</h2>
          <button v-if="compact" @click="sheet = ''" title="Done"><Check /></button>
        </div>
        <template v-if="obj"
          ><div class="row">
            <strong>{{ obj.icon || obj.name || obj.shape || 'Text' }}</strong>
            <div>
              <button
                title="Duplicate"
                @click="add({ ...obj, x: Math.min(w, obj.x + 8), y: Math.min(h, obj.y + 8) })"
              >
                <Copy /></button
              ><button title="Delete" @click="remove"><Trash2 /></button>
            </div>
          </div>
          <template v-if="'text' in obj"
            ><input
              aria-label="Text"
              ref="textInput"
              :value="obj.text"
              @input="change(sel, { text: $event.target.value })"
              @change="commit"
              @keydown.enter="
                $event.target.blur();
                sheet = '';
              " />
            <div class="row">
              <select
                aria-label="Font"
                :value="obj.font"
                @change="update({ font: $event.target.value })"
              >
                <option v-for="f in ['Arial', 'Georgia', 'Courier New', 'Verdana']">
                  {{ f }}
                </option></select
              ><button
                title="Bold"
                :class="{ chosen: obj.bold }"
                @click="update({ bold: !obj.bold })"
              >
                <Bold />
              </button></div
          ></template>
          <div class="fields">
            <label
              v-for="(name, k) in { size: 'Size', angle: 'Angle °', x: 'Center X', y: 'Center Y' }"
              >{{ name
              }}<input
                type="number"
                step="any"
                :value="obj[k]"
                @change="update({ [k]: $event.target.value })"
            /></label>
          </div>
        </template>
        <div v-else-if="selection.length" class="row">
          <strong>{{ selection.length }} selected</strong
          ><button title="Delete selection" @click="remove"><Trash2 /></button>
        </div>
        <div class="hint" v-else>
          <MousePointer2 /><strong>Select an element</strong>
          <p>Choose an item on the label or in Layers to edit its properties.</p>
        </div>
        <Arrange
          v-if="selection.length"
          :items="doc.items"
          :selection
          :w
          :h
          @order="reorder"
          @align="arrange"
        />
        <section class="layers">
          <div class="row">
            <h3><Layers />Layers</h3>
            <button
              v-if="doc.items.length"
              @click="selection.length === doc.items.length ? (selection = []) : selectAll()"
            >
              {{ selection.length === doc.items.length ? 'Clear' : 'Select all' }}
            </button>
          </div>
          <small v-if="doc.items.length > 1">{{
            compact ? 'Tick layers to select together.' : 'Shift-click or tick multiple layers.'
          }}</small>
          <div
            class="layer-entry"
            v-for="i of doc.items.map((_, i) => i).reverse()"
            :key="i"
            :class="{ chosen: selection.includes(i) }"
          >
            <input
              type="checkbox"
              :aria-label="'Select layer ' + (i + 1)"
              :checked="selection.includes(i)"
              @change="toggle(i)"
            />
            <button @click="pick(i, $event)">
              <component
                :is="
                  icons[doc.items[i].icon] ||
                  shapeIcons[doc.items[i].shape] ||
                  (doc.items[i].src ? ImageIcon : Type)
                "
              /><span>{{
                doc.items[i].icon ||
                doc.items[i].name ||
                doc.items[i].shape ||
                doc.items[i].text ||
                'Empty text'
              }}</span>
            </button>
          </div>
          <button
            @click="
              tab = 2;
              sheet = 'lib';
            "
          >
            <Frame />{{ borders[doc.border] }} border
          </button>
        </section>
      </aside>
    </main>
  </div>
  <PrintPanel
    v-if="modal === 'print'"
    :device
    :render="() => renderJobs(doc, device, rows)"
    @close="modal = ''"
  />
  <InsertPanel v-if="modal === 'insert'" @insert="insert" @close="modal = ''" />
  <LibraryPanel v-if="modal === 'library'" :payload @load="restore" @close="modal = ''" />
  <BatchPanel
    v-if="modal === 'batch'"
    :texts
    :rows
    @apply="
      rows = $event;
      modal = '';
    "
    @close="modal = ''"
  />
</template>
