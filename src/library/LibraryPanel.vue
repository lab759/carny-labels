<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Download, Upload, Trash2, X } from '@lucide/vue';
import { importLabel, exportLabel, type Payload } from './format';
import { listLabels, loadLabel, saveLabel, deleteLabel } from './storage';

const props = defineProps<{ payload: Payload }>();
const emit = defineEmits<{ load: [payload: Payload]; close: [] }>();
const dialog = ref<HTMLDialogElement>();
const picker = ref<HTMLInputElement>();
const labels = ref<Awaited<ReturnType<typeof listLabels>>>([]);
const title = props.payload.doc.items.find((item) => 'text' in item && item.text.trim());
const name = ref(title && 'text' in title ? title.text.trim().slice(0, 80) : '');
const busy = ref(false);
const error = ref('');

async function local(action?: () => Promise<unknown>) {
  busy.value = true;
  error.value = '';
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
function remove(id: number, title: string) {
  if (confirm(`Delete “${title}” from this browser?`)) local(() => deleteLabel(id));
}
async function openFile() {
  const file = picker.value?.files?.[0];
  if (!file) return;
  picker.value!.value = '';
  busy.value = true;
  error.value = '';
  try {
    emit('load', await importLabel(file));
  } catch (e) {
    error.value =
      e instanceof Error && e.constructor === Error ? e.message : 'Could not read this label file.';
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
      @cancel.prevent="emit('close')"
      @click.self="emit('close')"
    >
      <div class="panel">
        <div class="line">
          <h2 id="library-title">My labels</h2>
          <button aria-label="Close" @click="emit('close')"><X /></button>
        </div>
        <form class="line" @submit.prevent="local(() => saveLabel(name.trim(), payload))">
          <input
            v-model="name"
            autofocus
            maxlength="80"
            aria-label="Label name"
            placeholder="Label name"
          />
          <button class="save" :disabled="busy || !name.trim()">Save a copy</button>
        </form>
        <div class="line">
          <input
            ref="picker"
            hidden
            type="file"
            accept=".json,application/json"
            @change="openFile"
          />
          <button class="file" :disabled="busy" @click="picker?.click()">
            <Upload />Import JSON
          </button>
          <button class="file" @click="exportLabel(payload, name.trim())">
            <Download />Export JSON
          </button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <h3>Saved in this browser</h3>
        <p v-if="!labels.length && !busy && !error">No saved labels yet.</p>
        <ul v-if="labels.length">
          <li v-for="entry in labels" :key="entry.id" class="line">
            <button
              class="open"
              :disabled="busy"
              @click="local(async () => emit('load', await loadLabel(entry.id)))"
            >
              <span>{{ entry.name }}</span
              ><small>{{ entry.device }}</small>
            </button>
            <button
              :disabled="busy"
              :aria-label="`Delete ${entry.name}`"
              @click="remove(entry.id, entry.name)"
            >
              <Trash2 />
            </button>
          </li>
        </ul>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog {
  margin: auto;
  padding: 0;
  width: min(440px, 94vw);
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
  padding: 20px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.line,
button {
  display: flex;
  align-items: center;
  gap: 8px;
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
  font-size: 19px;
  font-weight: 700;
}
h3 {
  font-size: 14px;
  margin-top: 8px;
  font-weight: 600;
}
input,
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
input:not([hidden]),
.file,
.open {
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
  opacity: 0.5;
  cursor: default;
}
button:hover:not(:disabled),
.file {
  color: #007e79;
  background: #e8f6f5;
}
.file:hover:not(:disabled) {
  background: #d6efed;
}
.save,
.save:hover:not(:disabled) {
  color: white;
  background: #007e79;
}
svg {
  width: 16px;
  height: 16px;
}
li {
  border-top: 1px solid #e6edec;
  padding: 4px 0;
}
.open {
  justify-content: space-between;
  text-align: left;
}
span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
p,
small {
  font-size: 13px;
  color: #607375;
}
[role='alert'] {
  color: #a53626;
}
</style>
