<script setup>
import { defineAsyncComponent, computed, ref, nextTick, onMounted, onUnmounted } from 'vue';
import { useElementSize, useMediaQuery } from '@vueuse/core';
import {
  Save,
  ChevronDown,
  Ellipsis,
  Ruler,
  ListChecks,
  AlignStartHorizontal,
  Layers,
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
  Group,
  Ungroup,
  RotateCw,
  SlidersHorizontal,
  X,
  Check,
  MousePointer2,
  Bold,
  ImagePlus,
  FolderOpen,
  Table2,
  Shapes,
  Lock,
  LockOpen,
} from '@lucide/vue';
import logo from '../assets/carnylabels.png';
import { templates, make, iconGroups, borders, shapes, height } from './labels';
import { proportionalWidth } from './shapeDrag';
import CornerPicker from './CornerPicker.vue';
import Primitive from './Primitive.vue';
import Art from './Art.vue';
import LayerList from './Layers.vue';
import { panel, resizePanel, toLocal, viewSplit } from './split';
import { units } from './arrange';
import Arrange from './Arrange.vue';
import Rulers from './Rulers.vue';
import Stage from './Stage.vue';
import Border from './Border.vue';
import { profiles } from '../printing/pipeline';
import PrintPanel from '../printing/PrintPanel.vue';
import { useLiveRelay } from '../printing/live';
import { usePrinter } from '../printing/manager';
import { surfaces } from '../printing/stock';
import PrinterMenu from '../printing/PrinterMenu.vue';
const InsertPanel = defineAsyncComponent(() => import('../assets-editor/InsertPanel.vue'));
import BatchPanel from '../batch/BatchPanel.vue';
import ToolbarMenu from './ToolbarMenu.vue';
import SaveDialog from '../library/SaveDialog.vue';
import { useSavedDesign } from '../library/useSavedDesign';
import LibraryPanel from '../library/LibraryPanel.vue';
import { loadDraft, saveDraft } from '../library/storage';
import { renderJobs } from './raster';
import { retarget, smallTextHint } from '../../packages/core/design';
import { identify, serialize, parseLabel } from '../../packages/core/document';
const props = defineProps(['host']);
const host = props.host;
const printer = usePrinter();
const live = useLiveRelay(host?.live, printer);
const loadedDevice = computed(() => live.selected?.device ?? printer.detected.value);
const color = ref('auto');
const stockSurface = computed(
  () =>
    surfaces[
      color.value === 'auto'
        ? (live.selected?.color ?? printer.status.value?.labelColor)
        : color.value
    ] ?? surfaces.white,
);
const studioRoot = ref();
const modal = ref(''),
  rows = ref([]),
  saved = ref('');
const texts = computed(() => doc.value.items.filter((o) => 'text' in o).map((o) => o.text));
const payload = computed(() => ({ device: device.value, doc: doc.value }));
const { sessions, active, saving, dirty, savedIds, start, reconnect, renamed, removed, save } =
  useSavedDesign(payload, persist);
const saveError = ref('');
const suggestedName = computed(() =>
  active.value
    ? active.value.name.slice(0, 73) + ' (copy)'
    : doc.value.items.find((item) => item.text?.trim())?.text.trim() || '',
);
function requestSave(asCopy = false) {
  if (saving.value || modal.value || host) return;
  saveError.value = '';
  commit();
  if (asCopy || !active.value) openPanel('save');
  else writeLabel();
}
async function writeLabel(name) {
  saveError.value = '';
  try {
    await save(name);
    if (modal.value === 'save') modal.value = '';
  } catch {
    saveError.value = name
      ? 'Could not save. Check browser storage or export JSON.'
      : 'Could not update this label. It may have changed or been deleted. Save a copy instead.';
    openPanel('save');
  }
}
function openPanel(name) {
  sheet.value = '';
  modal.value = name;
}
function insert(asset) {
  const [width, height] = turn.value % 2 ? [h.value, w.value] : [w.value, h.value];
  add({ ...asset, size: Math.min(width * 0.75, height * 0.74 * asset.aspect) });
  modal.value = '';
}
function savedCopy(id, name) {
  if (host) return;
  start(payload.value, id, name);
  commit();
}
function restore(label, id, name) {
  if (!host) start(label, id, name);
  device.value = label.device;
  designs.value[label.device] = label.doc;
  pick(-1);
  mag.value = 1;
  rows.value = [];
  modal.value = '';
  commit();
}
function applyRemote(source) {
  const p = parseLabel(JSON.parse(source));
  const selected = new Set(selection.value.map((i) => doc.value.items[i]?.id));
  device.value = p.device;
  designs.value[p.device] = p.doc;
  rows.value = p.rows ?? [];
  selection.value = p.doc.items.flatMap((o, i) => (selected.has(o.id) ? [i] : []));
  stack.value = [snapshot()];
  cursor.value = 0;
  modal.value = '';
  sheet.value = '';
}
defineExpose({
  applyRemote,
  dirty: () => !!modal.value || snapshot() !== stack.value[cursor.value],
});
async function persist() {
  if (host) {
    try {
      host.save(serialize({ ...payload.value, rows: rows.value }));
    } catch (e) {
      host.fail(e.message);
    }
    return;
  }
  try {
    await saveDraft({ ...payload.value, designs: designs.value, savedIds: savedIds.value });
    saved.value = 'Saved locally';
  } catch {
    saved.value = 'Session only';
  }
}
onMounted(async () => {
  try {
    if (host) {
      applyRemote(host.source);
      return;
    }
    const draft = await loadDraft();
    if (!draft || cursor.value) return;
    device.value = draft.device;
    if (draft.designs) designs.value = draft.designs;
    else designs.value[device.value] = draft.doc;
    stack.value = [snapshot()];
    await reconnect(draft.savedIds);
    saved.value = 'Saved locally';
  } catch {
    saved.value = 'Session only';
  }
});
const device = ref('P21'),
  portrait = computed(() => device.value === 'PM220'),
  full = computed(() => profiles[device.value]),
  side = computed(() => panel(full.value.width, full.value.height, doc.value.split)),
  w = computed(() => side.value.width),
  h = computed(() => side.value.height);
const library = ['Templates', 'Icons', 'Borders', 'Shapes'],
  tabs = [LayoutTemplate, Smile, Frame, Shapes],
  tab = ref(0),
  sheet = ref(''),
  hostSize = useElementSize(studioRoot),
  compact = host
    ? computed(() => hostSize.width.value <= 960)
    : useMediaQuery('(max-width: 960px)'),
  mobile = host ? computed(() => hostSize.width.value <= 700) : useMediaQuery('(max-width: 700px)');
const designs = ref({ P21: make(0, false), PM220: make(1, true) }),
  doc = computed(() => designs.value[device.value]),
  multi = ref(false),
  selection = ref([]),
  sel = computed(() => (selection.value.length === 1 ? selection.value[0] : -1)),
  obj = computed(() => doc.value.items[sel.value]),
  textInput = ref(),
  area = ref(),
  mag = ref(1);
const editTitle = computed(() => {
  const item = obj.value;
  if (!item) return 'Properties';
  if ('text' in item) return 'Edit text';
  if (item.icon) return 'Edit icon';
  if (item.shape) return item.shape === 'rect' ? 'Edit rectangle' : `Edit ${item.shape}`;
  if (item.name === 'QR code') return 'Edit QR code';
  if (item.name === 'Barcode') return 'Edit barcode';
  return 'Edit image';
});
function selectLayer(i, event) {
  pick(i, event);
  if (compact.value && sheet.value === 'layers' && obj.value) sheet.value = 'properties';
}
const turn = ref(0);
const shortPane = computed(() => host && hostSize.height.value < 500);
const rulerPreference = ref();
const rulers = computed({
  get: () => rulerPreference.value ?? !shortPane.value,
  set: (visible) => (rulerPreference.value = visible),
});
const view = computed(() =>
  turn.value % 2 ? { width: full.value.height, height: full.value.width } : full.value,
);
const stock = computed(() => {
  const { stockWidth, stockLength } = full.value;
  return turn.value % 2
    ? { width: stockWidth, height: stockLength }
    : { width: stockLength, height: stockWidth };
});
const halfMm = computed(() =>
  panel(stock.value.width, stock.value.height, viewSplit(doc.value.split, turn.value)),
);
const editableSide = computed(
  () =>
    (doc.value.split === 'horizontal'
      ? ['top', 'right', 'bottom', 'left']
      : ['left', 'top', 'right', 'bottom'])[turn.value],
);
function rotateView() {
  turn.value = (turn.value + 1) % 4;
  resetZoom();
}
const { width: aw, height: ah } = useElementSize(area);
// ResizeObserver reports the content box: ruler and caption padding is already excluded.
const zoom = computed(
  () =>
    Math.max(
      0.1,
      Math.min(
        (aw.value - (rulers.value ? (mobile.value ? 4 : 40) : mobile.value ? 36 : 78)) /
          view.value.width,
        (ah.value - (host ? 2 : 100)) / view.value.height,
        3.8,
      ),
    ) * mag.value,
);
const snapshot = () =>
  JSON.stringify([device.value, designs.value, host ? rows.value : [], sessions.value]);
const stack = ref([snapshot()]),
  cursor = ref(0);
function commit() {
  identify(doc.value.items);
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
  const [printer, docs, batchRows, keys] = JSON.parse(stack.value[cursor.value]);
  device.value = printer;
  designs.value = docs;
  sessions.value = keys;
  pick(-1);
  rows.value = batchRows;
  persist();
}
const groups = computed(() => units(doc.value.items));
const members = (i) => groups.value.find((group) => group.includes(i)) ?? [];
const selectedGroups = computed(() =>
  groups.value.filter((group) => selection.value.includes(group[0])),
);
function hold(i) {
  multi.value = true;
  if (!selection.value.includes(i)) toggle(i);
}
function marquee(hits, additive) {
  const picked = new Set(hits);
  const indices = groups.value.filter((group) => group.some((i) => picked.has(i))).flat();
  selection.value = additive ? [...new Set([...selection.value, ...indices])] : indices;
}
function duplicate() {
  const items = doc.value.items;
  let nextId = Math.max(0, ...items.map((o) => o.group ?? 0));
  const remap = new Map();
  const copies = [...selection.value]
    .sort((a, b) => a - b)
    .map((i) => {
      const copy = { ...items[i] };
      delete copy.id;
      delete copy.role;
      if (copy.group) {
        if (!remap.has(copy.group)) remap.set(copy.group, ++nextId);
        copy.group = remap.get(copy.group);
      }
      return copy;
    });
  selection.value = copies.map((o) => items.push(o) - 1);
  shift(selection.value, 8, 8);
  commit();
}
function toggle(i) {
  if (doc.value.items[i]?.locked) return;
  const unit = members(i);
  selection.value = selection.value.includes(i)
    ? selection.value.filter((n) => !unit.includes(n))
    : [...selection.value, ...unit];
}
function selectAll() {
  selection.value = doc.value.items.flatMap((o, i) => (o.locked ? [] : [i]));
}
function pick(i, event) {
  if (doc.value.items[i]?.locked) return;
  if (i >= 0 && (event?.shiftKey || event?.metaKey || event?.ctrlKey)) {
    toggle(i);
    return;
  }
  selection.value = members(i);
  if (i < 0) {
    sheet.value = '';
    multi.value = false;
  }
}
function lock(indices) {
  const locked = !doc.value.items[indices[0]].locked;
  for (const i of indices) doc.value.items[i].locked = locked;
  selection.value = selection.value.filter((i) => !indices.includes(i));
  commit();
}
function groupSelection() {
  const items = doc.value.items;
  if (selectedGroups.value.length === 1) {
    for (const i of selection.value) delete items[i].group;
    commit();
    return;
  }
  const id = 1 + Math.max(0, ...items.map((o) => o.group ?? 0));
  const chosen = [...selection.value].sort((a, b) => a - b);
  chosen.forEach((i) => (items[i].group = id));
  const order = items.map((_, i) => i).filter((i) => !chosen.includes(i));
  order.splice(chosen.at(-1) + 1 - chosen.length, 0, ...chosen);
  reorder(order);
}
function split(mode) {
  resizePanel(doc.value.items, full.value.width, full.value.height, doc.value.split, mode);
  doc.value.split = mode;
  pick(-1);
  commit();
}
function setPrinter(e) {
  switchDraft(e.target.value);
}
function switchDraft(target) {
  if (host) designs.value[target] = retarget({ ...payload.value, rows: rows.value }, target).doc;
  else rows.value = [];
  device.value = target;
  pick(-1);
  mag.value = 1;
  commit();
}
function apply(i) {
  const target = loadedDevice.value;
  if (i < 0 && target && target !== device.value) {
    if (
      !host &&
      designs.value[target].items.length &&
      !confirm(
        `Start a blank ${target} label on the loaded stock? This replaces the ${target} draft. You can undo it.`,
      )
    )
      return;
    device.value = target;
  }
  rows.value = [];
  if (!host) start(payload.value);
  const { split: mode, perHalf } = doc.value;
  designs.value[device.value] = i < 0 ? { border: 0, items: [] } : make(i, portrait.value);
  if (perHalf) doc.value.perHalf = true;
  split(mode);
}
const round = (v) => Math.round(v * 10) / 10;
function change(i, patch) {
  const o = doc.value.items[i];
  if (!o || o.locked) return;
  for (const [key, val] of Object.entries(patch)) {
    const limit = { size: [1, 512], x: [0, w.value], y: [0, h.value], angle: [-359, 359] }[key];
    o[key] = limit ? round(Math.max(limit[0], Math.min(limit[1], Number(val) || 0))) : val;
  }
}
function update(patch) {
  change(sel.value, patch);
  commit();
}
function resizeShape(axis, value) {
  const dimension = round(Math.min(512, Math.max(1, Number(value) || 1)));
  if (obj.value.lockAspect) {
    const aspect = obj.value.aspect;
    update({ size: proportionalWidth(axis === 'width' ? dimension : dimension * aspect, aspect) });
    return;
  }
  const size = axis === 'width' ? dimension : obj.value.size;
  const h = axis === 'height' ? dimension : height(obj.value);
  update({ size, aspect: size / h });
}
function add(o) {
  multi.value = false;
  pick(
    doc.value.items.push({
      x: w.value / 2,
      y: h.value / 2,
      angle: (360 - turn.value * 90) % 360,
      ...o,
      id: undefined,
      role: undefined,
    }) - 1,
  );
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
  sheet.value = compact.value ? (obj.value ? 'properties' : 'layers') : '';
  nextTick(() => textInput.value?.select());
}
function resetZoom() {
  mag.value = 1;
  nextTick(() => area.value?.scrollTo(0, 0));
}
function addText() {
  add({
    text: 'New text',
    size: Math.min(18, Math.floor((turn.value % 2 ? h.value : w.value) / 5)),
    font: 'Arial',
    bold: true,
  });
  edit(sel.value);
}
function key(e) {
  if (!host && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (!e.repeat) requestSave(e.shiftKey);
    return;
  }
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
        ...toLocal(
          { ArrowLeft: -n, ArrowRight: n }[e.key] || 0,
          { ArrowUp: -n, ArrowDown: n }[e.key] || 0,
          turn.value,
        ),
      );
      commit();
    }
  }
}
onMounted(() => {
  if (!host) window.addEventListener('keydown', key);
});
onUnmounted(() => window.removeEventListener('keydown', key));
</script>
<template>
  <div
    ref="studioRoot"
    class="studio"
    :class="{ short: shortPane, standalone: !host }"
    :tabindex="host ? -1 : undefined"
    @keydown="host && key($event)"
  >
    <header>
      <img :src="logo" alt="Carny Labels" />
      <div class="sep" />
      <div class="history">
        <button title="Undo" :disabled="!cursor" @click="step(-1)"><Undo2 /></button
        ><button title="Redo" :disabled="cursor === stack.length - 1" @click="step(1)">
          <Redo2 />
        </button>
      </div>
      <div v-if="!host" class="design-title" aria-live="polite">
        <strong :title="active?.name || 'Untitled'">{{ active?.name || 'Untitled' }}</strong>
        <small :class="{ modified: dirty }">{{
          saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'
        }}</small>
      </div>
      <div class="actions">
        <PrinterMenu
          :live
          :device
          :compact="mobile"
          :shared="!!host"
          :personal="host?.personal"
          v-model="color"
          @adapt="switchDraft"
        />
        <div v-if="!host" class="save-tools">
          <button
            aria-label="Save"
            :disabled="saving"
            title="Save (Ctrl/⌘ S)"
            @click="requestSave()"
          >
            <Save /><span>Save</span>
          </button>
          <ToolbarMenu label="Save options" :disabled="saving">
            <template #icon><ChevronDown /></template>
            <button @click="requestSave(true)" title="Ctrl/⌘ Shift S">Save as…</button>
          </ToolbarMenu>
        </div>
        <ToolbarMenu v-if="mobile" label="More actions">
          <template #icon><Ellipsis /></template>
          <button @click="openPanel('library')">
            <FolderOpen />{{ host ? 'Local copies' : 'My labels' }}
          </button>
          <button @click="openPanel('batch')"><Table2 />Batch {{ rows.length || '' }}</button>
        </ToolbarMenu>
        <template v-else>
          <button :class="{ 'labels-launch': !host }" @click="openPanel('library')">
            <FolderOpen />{{ host ? 'Local copies' : 'My labels' }}
          </button>
          <button @click="openPanel('batch')"><Table2 />Batch {{ rows.length || '' }}</button>
        </template>
        <button class="primary" @click="openPanel('print')">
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
        <div v-if="tab === 3" class="icons primitives">
          <template v-for="filled in [true, false]" :key="String(filled)">
            <h4 class="col-span-full text-sm font-semibold">{{ filled ? 'Filled' : 'Outline' }}</h4>
            <button
              v-for="{ name, shape, aspect } in shapes"
              :key="name"
              :title="`${filled ? 'Filled' : 'Outline'} ${name.toLowerCase()}`"
              @click="add({ shape, aspect, size: 44, filled })"
            >
              <svg viewBox="-13 -13 26 26" aria-hidden="true">
                <Primitive :item="{ shape, aspect, size: 22, filled }" />
              </svg>
            </button>
          </template>
          <button class="col-span-full" @click="add({ shape: 'line', aspect: 22, size: 44 })">
            <Minus />Line
          </button>
        </div>
        <div v-if="tab === 1" class="icons">
          <button class="col-span-full" title="Insert image or code" @click="openPanel('insert')">
            <ImagePlus />Insert image or code
          </button>
          <template v-for="(group, category) in iconGroups" :key="category">
            <h4 class="col-span-full mt-2 text-sm font-semibold">{{ category }}</h4>
            <button
              v-for="(icon, name) in group"
              :key="name"
              :title="name"
              :aria-label="name"
              @click="add({ icon: name, size: 36 })"
            >
              <component :is="icon" />
            </button>
          </template>
        </div>
        <label v-if="tab === 2 && doc.split" class="block mb-4 text-sm font-medium"
          >Border placement
          <select
            class="border-placement"
            :value="doc.perHalf ? 'each' : 'whole'"
            @change="
              doc.perHalf = $event.target.value === 'each';
              commit();
            "
          >
            <option value="whole">Whole sticker</option>
            <option value="each">Each half</option>
          </select></label
        >
        <div v-if="tab === 2" class="borders">
          <button
            v-for="(name, i) in borders"
            :key="name"
            :aria-pressed="i === doc.border"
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
        <div v-if="multi" class="bar multi-bar">
          <button
            @click="
              multi = false;
              sheet = '';
            "
          >
            <Check />Done</button
          ><strong aria-live="polite">{{ selection.length }} selected</strong
          ><button @click="selectAll">Select all</button>
        </div>
        <div v-else class="bar">
          <label
            ><select aria-label="Printer" :value="device" @change="setPrinter">
              <option value="P21">{{ mobile ? 'P21' : 'Nelko P21' }}</option>
              <option value="PM220">{{ mobile ? 'PM220' : 'Nelko PM220' }}</option>
            </select></label
          ><small class="stock">{{ stock.width }} × {{ stock.height }} mm</small
          ><select
            class="split-select"
            aria-label="Split mode"
            :value="viewSplit(doc.split, turn) || ''"
            @change="split(viewSplit($event.target.value || undefined, turn))"
          >
            <option value="">Split: off</option>
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option></select
          ><span class="grow" /><button
            title="Images, QR codes and barcodes"
            @click="openPanel('insert')"
          >
            <ImagePlus /><span v-if="!compact">Insert</span></button
          ><button v-if="!compact" class="add" @click="addText"><Plus />Add text</button>
          <div v-else class="history">
            <button title="Undo" :disabled="!cursor" @click="step(-1)"><Undo2 /></button
            ><button title="Redo" :disabled="cursor === stack.length - 1" @click="step(1)">
              <Redo2 />
            </button>
          </div>
        </div>
        <div class="workspace" :class="{ ruled: rulers }" ref="area" @pointerdown.self="pick(-1)">
          <div
            class="paper m-auto"
            :style="{ width: view.width * zoom + 'px', height: view.height * zoom + 'px' }"
          >
            <div
              class="sheet-view"
              :class="doc.split"
              :style="{
                background: stockSurface,
                width: full.width * zoom + 'px',
                height: full.height * zoom + 'px',
                transform: `translate(-50%,-50%) rotate(${turn * 90}deg)`,
              }"
            >
              <Stage
                :key="device + doc.split + turn"
                :turn
                :doc
                :w
                :h
                :zoom
                :sel
                :selection
                :multi
                @toggle="toggle"
                @hold="hold"
                @marquee="marquee"
                @pan="(x, y) => area.scrollBy(x, y)"
                @shift="shift"
                @select="pick"
                @edit="edit"
                @change="change"
                @commit="commit"
              />
              <Art
                v-if="doc.split"
                class="linked"
                :doc
                :w
                :h
                :style="{ width: w * zoom + 'px', height: h * zoom + 'px' }"
              />
              <div v-if="doc.split" class="fold" />
            </div>
            <Rulers
              v-if="rulers"
              :width="view.width * zoom"
              :height="view.height * zoom"
              :mm-width="stock.width"
              :mm-height="stock.height"
              :split="viewSplit(doc.split, turn)"
            />
            <div class="size">
              <template v-if="doc.split"
                >One sticker · {{ stock.width }} × {{ stock.height }} mm<br />Edit
                {{ editableSide }} · {{ halfMm.width }} × {{ halfMm.height }} mm · 180°
                copy</template
              >
              <template v-else>{{ view.width }} × {{ view.height }} dots</template>
            </div>
          </div>
        </div>
        <div class="foot">
          <button
            title="Multi-select"
            class="select-tool"
            :aria-pressed="multi"
            :class="{ chosen: multi }"
            @click="multi = !multi"
          >
            <ListChecks />Select
          </button>
          <small v-show="!compact">{{ saved ? `Draft: ${saved}` : '' }}</small>
          <div class="zoomer">
            <button title="Rotate view" aria-label="Rotate view" @click="rotateView">
              <RotateCw />{{ turn * 90 }}°
            </button>
            <button
              title="Millimeter rulers"
              aria-label="Millimeter rulers"
              :aria-pressed="rulers"
              :class="{ chosen: rulers }"
              @click="rulers = !rulers"
            >
              <Ruler />
            </button>
            <button title="Zoom out" @click="mag = Math.max(0.5, mag - 0.25)"><Minus /></button
            ><button title="Fit to screen" @click="resetZoom">
              <Maximize2 />{{ Math.round(mag * 100) }}%</button
            ><button title="Zoom in" @click="mag = Math.min(3, mag + 0.25)"><Plus /></button>
          </div>
          <small v-if="!mobile">SVG · {{ doc.items.length }} elements</small>
        </div>
        <div v-if="compact && (multi || selection.length)" class="dock selection-dock">
          <button v-if="obj" @click="edit(sel)"><SlidersHorizontal />Edit</button>
          <button v-else :disabled="selection.length < 2" @click="groupSelection">
            <component
              :is="selectedGroups.length === 1 && selection.length > 1 ? Ungroup : Group"
            />{{ selectedGroups.length === 1 && selection.length > 1 ? 'Ungroup' : 'Group' }}
          </button>
          <button :disabled="!selection.length" @click="sheet = 'align'">
            <AlignStartHorizontal />Align
          </button>
          <button :disabled="!selection.length" @click="sheet = 'order'"><Layers />Order</button>
          <button :disabled="!selection.length" @click="duplicate"><Copy />Copy</button>
          <button :disabled="!selection.length" @click="remove"><Trash2 />Delete</button>
        </div>
        <div v-else-if="compact" class="dock">
          <button
            v-for="(name, i) of library"
            @click="
              tab = i;
              sheet = 'lib';
            "
          >
            <component :is="tabs[i]" />{{ name }}</button
          ><button @click="addText"><Type />Text</button
          ><button @click="sheet = 'layers'"><Layers />Layers</button>
        </div>
      </section>
      <aside
        v-show="!compact || ['properties', 'layers', 'align', 'order'].includes(sheet)"
        class="props"
        :class="{ 'multi-sheet': compact && ['align', 'order'].includes(sheet) }"
      >
        <div class="row">
          <h2>
            {{
              !compact
                ? 'Properties'
                : sheet === 'layers'
                  ? 'Layers'
                  : sheet === 'properties'
                    ? editTitle
                    : `${selection.length} selected`
            }}
          </h2>
          <button v-if="compact" @click="sheet = ''" title="Done"><Check />Done</button>
        </div>
        <template v-if="obj && (!compact || sheet === 'properties')">
          <div v-if="!compact" class="row">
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
          <p v-if="smallTextHint(device, obj)" class="text-sm text-amber-800">
            {{ smallTextHint(device, obj) }}
          </p>
          <div v-if="obj.shape && obj.shape !== 'line'" class="row">
            <button
              v-for="filled in [true, false]"
              :aria-pressed="(obj.filled !== false) === filled"
              :class="{ chosen: (obj.filled !== false) === filled }"
              @click="update({ filled })"
            >
              {{ filled ? 'Filled' : 'Outline' }}
            </button>
          </div>
          <CornerPicker
            v-if="obj.shape === 'rect' || obj.shape === 'line'"
            :line="obj.shape === 'line'"
            :value="obj.corner ?? 'sharp'"
            @change="update({ corner: $event })"
          />
          <button
            v-if="obj.shape && obj.shape !== 'line'"
            class="w-full mb-2"
            :aria-pressed="!!obj.lockAspect"
            :class="{ chosen: obj.lockAspect }"
            title="Hold Shift while dragging to temporarily lock proportions"
            @click="update({ lockAspect: !obj.lockAspect })"
          >
            <component :is="obj.lockAspect ? Lock : LockOpen" />Lock aspect ratio
          </button>
          <div class="fields">
            <template v-if="obj.shape">
              <label
                >{{ obj.shape === 'line' ? 'Length' : 'Width'
                }}<input
                  type="number"
                  min="1"
                  max="512"
                  step="any"
                  :value="round(obj.size)"
                  @change="resizeShape('width', $event.target.value)"
              /></label>
              <label
                >{{ obj.shape === 'line' ? 'Line width' : 'Height'
                }}<input
                  type="number"
                  min="1"
                  max="512"
                  step="any"
                  :value="round(height(obj))"
                  @change="resizeShape('height', $event.target.value)"
              /></label>
              <label v-if="obj.filled === false && obj.shape !== 'line'"
                >Stroke width<input
                  type="number"
                  min="1"
                  max="64"
                  :value="obj.stroke ?? 2"
                  @change="
                    update({ stroke: Math.min(64, Math.max(1, Number($event.target.value))) })
                  "
              /></label>
            </template>
            <label v-else
              >Size<input
                type="number"
                step="any"
                :value="obj.size"
                @change="update({ size: $event.target.value })"
            /></label>
            <label v-for="(name, k) in { angle: 'Angle °', x: 'Center X', y: 'Center Y' }"
              >{{ name
              }}<input
                type="number"
                step="any"
                :value="obj[k]"
                @change="update({ [k]: $event.target.value })"
            /></label>
          </div>
        </template>
        <div v-else-if="selection.length > 1 && (!compact || sheet === 'layers')" class="row">
          <button class="group-tool" @click="groupSelection">
            <component :is="selectedGroups.length === 1 ? Ungroup : Group" />{{
              selectedGroups.length === 1 ? 'Ungroup' : 'Group'
            }}
            ({{ selection.length }})</button
          ><button v-if="!compact" title="Duplicate selection" @click="duplicate"><Copy /></button
          ><button v-if="!compact" title="Delete selection" @click="remove"><Trash2 /></button>
        </div>
        <div class="hint" v-else-if="!compact">
          <MousePointer2 /><strong>Select an element</strong>
          <p>Choose an item on the label or in Layers to edit its properties.</p>
        </div>
        <Arrange
          v-if="selection.length && (!compact || sheet === 'align' || sheet === 'order')"
          :mode="compact ? sheet : undefined"
          :items="doc.items"
          :turn
          :selection
          :w
          :h
          @order="reorder"
          @align="arrange"
        />
        <LayerList
          v-show="!compact || sheet === 'layers' || sheet === 'order'"
          :doc
          :selection
          :compact
          @select="selectLayer"
          @toggle="toggle"
          @all="selectAll"
          @clear="selection = []"
          @lock="lock"
          @order="reorder"
          @border="
            tab = 2;
            sheet = 'lib';
          "
        />
      </aside>
    </main>
  </div>
  <PrintPanel
    :live
    v-if="modal === 'print'"
    :device
    :split="doc.split"
    :key="device"
    :hints="[...new Set(doc.items.map((o) => smallTextHint(device, o)).filter(Boolean))]"
    :render="() => renderJobs(doc, device, rows)"
    @close="modal = ''"
  />
  <InsertPanel v-if="modal === 'insert'" @insert="insert" @close="modal = ''" />
  <SaveDialog
    v-if="modal === 'save'"
    :initial="suggestedName"
    :copy="!!active"
    :saving
    :error="saveError"
    @save="writeLabel"
    @close="modal = ''"
  />
  <LibraryPanel
    v-if="modal === 'library'"
    :payload
    @created="savedCopy"
    @renamed="renamed"
    @removed="removed"
    @load="restore"
    @close="modal = ''"
  />
  <BatchPanel
    v-if="modal === 'batch'"
    :texts
    :rows
    @apply="
      rows = $event;
      if (host) commit();
      modal = '';
    "
    @close="modal = ''"
  />
</template>
