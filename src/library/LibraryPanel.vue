<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { Copy, Download, Pencil, Trash2, Upload, X } from '@lucide/vue';
import Art from '../editor/Art.vue';
import { profiles } from '../../packages/core/profiles';
import { panel } from '../editor/split';
import { backup, readBackup, importLabel, exportLabel, type Payload } from './format';
import { listLabels, addLabels, updateLabel, deleteLabel } from './storage';

const props = defineProps<{ payload: Payload }>();
const emit = defineEmits<{
  load: [payload: Payload, id?: number, name?: string];
  created: [id: number, name: string];
  renamed: [id: number, name: string];
  removed: [id: number];
  close: [];
}>();
const dialog = ref<HTMLDialogElement>();
const picker = ref<HTMLInputElement>();
const labels = shallowRef<Awaited<ReturnType<typeof listLabels>>>([]);
const title = props.payload.doc.items.find((item) => 'text' in item && item.text.trim());
const name = ref(title && 'text' in title ? title.text.trim().slice(0, 80) : '');
const busy = ref(false),
  error = ref(''),
  notice = ref('');
const search = ref(''),
  printer = ref('');
const visible = computed(() =>
  labels.value
    .filter(
      ({ name, payload }) =>
        (!printer.value || payload.device === printer.value) &&
        name.toLowerCase().includes(search.value.trim().toLowerCase()),
    )
    .map((entry) => {
      const { width, height } = profiles[entry.payload.device];
      return { ...entry, ...panel(width, height, entry.payload.doc.split) };
    }),
);
async function local(action?: () => Promise<void>) {
  busy.value = true;
  error.value = notice.value = '';
  try {
    await action?.();
    labels.value = await listLabels();
  } catch {
    error.value =
      'Cannot access saved labels. Check browser storage or export a JSON file instead.';
  } finally {
    busy.value = false;
  }
}
function add(title: string, payload: Payload) {
  void navigator.storage?.persist?.().catch(() => false);
  local(async () => {
    const id = await addLabels([{ name: title, payload }]);
    if (id && payload === props.payload) emit('created', id, title);
    search.value = printer.value = '';
    notice.value = `Saved “${title}”.`;
  });
}
function rename(id: number, title: string) {
  const next = prompt('Rename label', title)?.trim();
  if (!next || next === title) return;
  if (next.length > 80) {
    error.value = 'Use up to 80 characters.';
    return;
  }
  local(async () => {
    await updateLabel(id, { name: next });
    emit('renamed', id, next);
  });
}
function remove(id: number, title: string) {
  if (confirm(`Delete “${title}” from this browser?`))
    local(async () => {
      await deleteLabel(id);
      emit('removed', id);
    });
}
let restoring = false;
function choose(library: boolean) {
  restoring = library;
  picker.value?.click();
}
function report(e: unknown) {
  error.value =
    e instanceof Error && e.constructor === Error ? e.message : 'Could not process this file.';
}
function download(library: boolean) {
  error.value = notice.value = '';
  try {
    if (library) backup(labels.value);
    else exportLabel(props.payload, name.value.trim());
  } catch (e) {
    report(e);
  }
}
async function openFile() {
  const file = picker.value?.files?.[0];
  if (!file) return;
  picker.value!.value = '';
  busy.value = true;
  error.value = notice.value = '';
  try {
    if (!restoring) return emit('load', await importLabel(file));
    const copies = await readBackup(file);
    if (
      !confirm(`Add ${copies.length} saved label(s) as new copies? Existing labels will be kept.`)
    )
      return;
    await local(async () => {
      await addLabels(copies);
      printer.value = search.value = '';
      notice.value = `Restored ${copies.length} saved label(s).`;
    });
  } catch (e) {
    report(e);
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  dialog.value?.showModal();
  local();
});
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      aria-labelledby="library-title"
      @keydown.stop
      @cancel.self.prevent="emit('close')"
      @click.self="emit('close')"
    >
      <div class="panel">
        <header>
          <h2 id="library-title">My labels</h2>
          <button aria-label="Close" @click="emit('close')"><X /></button>
        </header>
        <form @submit.prevent="add(name.trim(), payload)">
          <input
            v-model="name"
            autofocus
            maxlength="80"
            aria-label="Label name"
            placeholder="Label name"
          />
          <button class="save" :disabled="busy || !name.trim()">Save a copy</button>
        </form>
        <div class="row">
          <input
            ref="picker"
            hidden
            type="file"
            accept=".json,application/json"
            @change="openFile"
          />
          <button :disabled="busy" @click="choose(false)"><Upload />Import JSON</button>
          <button @click="download(false)"><Download />Export JSON</button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="notice" role="status">{{ notice }}</p>
        <h3>Saved in this browser · {{ labels.length }}</h3>
        <div class="row" v-if="labels.length">
          <input
            type="search"
            v-model="search"
            aria-label="Search labels"
            placeholder="Search labels"
          />
          <select v-model="printer" aria-label="Filter by printer">
            <option value="">All printers</option>
            <option v-for="(_, device) in profiles" :key="device">{{ device }}</option>
          </select>
        </div>
        <p v-if="!visible.length && !busy && !error">
          {{ labels.length ? 'No matching labels.' : 'No saved labels yet.' }}
        </p>
        <ul v-else>
          <li v-for="entry in visible" :key="entry.id">
            <button
              class="open"
              :disabled="busy"
              @click="emit('load', entry.payload, entry.id, entry.name)"
            >
              <span class="proof" aria-hidden="true"
                ><Art
                  :doc="entry.payload.doc"
                  :w="entry.width"
                  :h="entry.height"
                  :style="{ aspectRatio: `${entry.width}/${entry.height}` }"
              /></span>
              <span class="caption"
                ><strong :title="entry.name">{{ entry.name }}</strong
                ><small>{{ entry.payload.device }}</small></span
              >
            </button>
            <div class="tools">
              <button
                :disabled="busy"
                :aria-label="`Rename ${entry.name}`"
                title="Rename"
                @click="rename(entry.id, entry.name)"
              >
                <Pencil />
              </button>
              <button
                :disabled="busy"
                :aria-label="`Duplicate ${entry.name}`"
                title="Duplicate"
                @click="add(entry.name.slice(0, 73) + ' (copy)', entry.payload)"
              >
                <Copy />
              </button>
              <button
                :disabled="busy"
                :aria-label="`Delete ${entry.name}`"
                title="Delete"
                @click="remove(entry.id, entry.name)"
              >
                <Trash2 />
              </button>
            </div>
          </li>
        </ul>
        <footer>
          <p>Back up saved labels before clearing browser data.</p>
          <div class="row">
            <button :disabled="busy || !labels.length" @click="download(true)">Back up all</button>
            <button :disabled="busy" @click="choose(true)">Restore backup</button>
          </div>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
dialog {
  margin: auto;
  padding: 0;
  width: min(760px, 94vw);
  max-height: 90dvh;
  border: 0;
  border-radius: 16px;
  background: white;
  color: #1a3132;
  box-shadow: 0 12px 64px #10232733;
  font-size: 14px;
}
dialog::backdrop {
  background: #10232766;
}
.panel {
  padding: clamp(14px, 3vw, 24px);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
header,
form,
.row,
button,
.tools,
.caption,
footer {
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: space-between;
}
h2,
h3,
p,
ul {
  margin: 0;
  padding: 0;
}
h2 {
  font-size: 20px;
  font-weight: 700;
}
h3 {
  font-weight: 600;
  margin-top: 8px;
}
input,
select,
button {
  font: inherit;
  border: 1px solid #d5e0df;
  background: white;
  color: inherit;
  border-radius: 9px;
  padding: 8px 10px;
  min-height: 38px;
  min-width: 0;
}
input {
  flex: 1;
}
button {
  border-color: transparent;
  cursor: pointer;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button:hover:not(:disabled),
.row button {
  color: #007972;
  background: #e8f6f5;
}
.row button {
  flex: 1;
  white-space: nowrap;
}
.row button:hover:not(:disabled) {
  background: #d6efed;
}
.save,
.save:hover:not(:disabled) {
  color: white;
  background: #007972;
}
button > svg {
  width: 16px;
  height: 16px;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(204px, 100%), 1fr));
  gap: 12px;
  list-style: none;
}
li {
  min-width: 0;
  border: 1px solid #dce4e4;
  border-radius: 12px;
  padding: 4px;
  content-visibility: auto;
  contain-intrinsic-size: auto 194px;
}
.open {
  display: block;
  width: 100%;
  padding: 5px;
}
.proof {
  display: grid;
  place-items: center;
  height: 108px;
  padding: 10px;
  background:
    radial-gradient(#dce5e4 1px, transparent 1px) 0 0/10px 10px,
    #f3f7f7;
  border-radius: 7px;
}
.proof svg {
  display: block;
  width: auto;
  height: auto;
  max-height: 88px;
  max-width: 100%;
  background: white;
  box-shadow: 0 2px 6px #20363820;
  border-radius: 3px;
  overflow: hidden;
}
.caption {
  padding: 10px 3px 4px;
}
strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tools {
  border-top: 1px solid #edf2f2;
  gap: 0;
}
.tools button {
  flex: 1;
  color: #50686a;
}
.tools button:last-child:hover {
  color: #ae3f34;
  background: #fff2ee;
}
footer {
  flex-wrap: wrap;
  border-top: 1px solid #dce4e4;
  margin-top: 6px;
  padding-top: 12px;
}
p,
small {
  font-size: 12px;
  color: #607375;
}
p[role='status'] {
  color: #007972;
  overflow-wrap: anywhere;
}
[role='alert'] {
  color: #a53626;
}
</style>
