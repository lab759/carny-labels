<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { X } from '@lucide/vue';
import {
  fields,
  fill,
  MAX_FILE,
  MAX_ROWS,
  MAX_VALUE,
  parseCSV,
  sequence,
  toCSV,
  validate,
  type Row,
} from './fields';

const props = defineProps<{ texts: string[]; rows: Row[] }>();
const emit = defineEmits<{ apply: [rows: Row[]]; close: [] }>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
const names = fields(props.texts);
const modes = ['Values', 'CSV', 'Sequence'] as const;
const mode = ref<(typeof modes)[number]>(props.rows.length > 1 ? 'CSV' : 'Values');
const csv = ref(toCSV(props.rows, names));
const first = props.rows[0] ?? {};
const inputs = ref(names.map((k) => (Object.hasOwn(first, k) ? first[k]! : '')));
const target = ref(names[0] ?? '');
const start = ref(1),
  step = ref(1),
  count = ref(10),
  digits = ref(3);
const fileError = ref('');
const reading = ref(false);
async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';
  reading.value = true;
  try {
    if (file.size > MAX_FILE) {
      fileError.value = 'CSV exceeds 1 MB.';
      return;
    }
    csv.value = await file.text();
    fileError.value = '';
  } catch {
    fileError.value = 'Could not read the file.';
  } finally {
    reading.value = false;
  }
}
const result = computed(() => {
  try {
    const values: Row = Object.fromEntries(names.map((k, i) => [k, inputs.value[i]]));
    let rows = [values];
    if (mode.value === 'CSV') {
      if (reading.value || fileError.value) return { error: fileError.value, rows: [] };
      rows = parseCSV(csv.value, names);
    } else if (mode.value === 'Sequence') {
      rows = sequence(target.value, values, start.value, step.value, count.value, digits.value);
    }
    return { rows: validate(rows, names), error: '' };
  } catch (e) {
    return { rows: [], error: (e as Error).message };
  }
});
</script>

<template>
  <dialog ref="dialog" aria-labelledby="batch-title" @cancel.prevent="emit('close')" @keydown.stop>
    <header>
      <h2 id="batch-title">Batch labels</h2>
      <button aria-label="Close" @click="emit('close')"><X :size="18" /></button>
    </header>
    <p v-if="!names.length">
      Add a placeholder like <code v-pre>{{ name }}</code> to a text object, then open Batch labels
      to enter or import values.
    </p>
    <p v-else-if="names.length > 100">Use at most 100 fields per template.</p>
    <template v-else>
      <nav aria-label="Data source">
        <button v-for="m in modes" :key="m" :aria-pressed="mode === m" @click="mode = m">
          {{ m }}
        </button>
      </nav>
      <template v-if="mode === 'CSV'">
        <p>
          Use a header row with these columns: <strong>{{ names.join(', ') }}</strong>. Up to
          {{ MAX_ROWS }} labels, 1 MB.
        </p>
        <input
          aria-label="Import CSV"
          type="file"
          accept=".csv,text/csv"
          :disabled="reading"
          @change="upload"
        />
        <textarea
          v-model="csv"
          aria-label="CSV data"
          rows="6"
          :disabled="reading"
          @input="fileError = ''"
        />
      </template>
      <template v-else>
        <template v-if="mode === 'Sequence'">
          <label
            >Numbered field<select v-model="target">
              <option v-for="k in names" :key="k">{{ k }}</option>
            </select></label
          >
          <section>
            <label>Start<input v-model.number="start" type="number" /></label>
            <label>Step<input v-model.number="step" type="number" /></label>
            <label
              >Count<input v-model.number="count" type="number" min="1" :max="MAX_ROWS"
            /></label>
            <label
              >Min. digits<input v-model.number="digits" type="number" min="1" max="16"
            /></label>
          </section>
        </template>
        <template v-for="(k, i) in names" :key="k">
          <label v-if="mode === 'Values' || target !== k"
            >{{ k }}<input v-model="inputs[i]" :maxlength="MAX_VALUE"
          /></label>
        </template>
      </template>
      <p v-if="result.error" role="alert">{{ result.error }}</p>
      <aside v-else-if="result.rows.length">
        <strong>Preview · {{ Math.min(3, result.rows.length) }} of {{ result.rows.length }}</strong>
        <div v-for="(row, i) in result.rows.slice(0, 3)" :key="i">
          {{ texts.map((t) => fill(t, row)).join(' · ') }}
        </div>
      </aside>
    </template>
    <footer>
      <button v-if="rows.length" class="clear" @click="emit('apply', [])">Clear data</button>
      <button @click="emit('close')">Cancel</button>
      <button
        v-if="names.length && names.length <= 100"
        class="apply"
        :disabled="!result.rows.length"
        @click="emit('apply', result.rows)"
      >
        Apply{{
          result.rows.length
            ? ` ${result.rows.length} label${result.rows.length === 1 ? '' : 's'}`
            : ''
        }}
      </button>
    </footer>
  </dialog>
</template>

<style scoped>
dialog {
  margin: auto;
  width: min(480px, 94vw);
  max-height: 90dvh;
  padding: 22px;
  border: 0;
  border-radius: 16px;
  background: white;
  color: #203638;
  box-shadow: 0 12px 60px #102e3033;
  line-height: 1.5;
  font-size: 14px;
  overflow-wrap: anywhere;
}
dialog::backdrop {
  background: #102e3066;
}
header,
footer,
nav,
section {
  display: flex;
  gap: 8px;
  align-items: center;
}
header {
  justify-content: space-between;
}
h2 {
  font-size: 19px;
  font-weight: 650;
}
nav,
aside {
  background: #f1f6f6;
  border-radius: 10px;
  padding: 4px;
}
nav button {
  flex: 1;
}
button {
  font-weight: 600;
  padding: 8px 12px;
  border-radius: 7px;
}
button:hover {
  background: #e2eeee;
}
button[aria-pressed='true'] {
  background: white;
  color: #007e79;
  box-shadow: 0 1px 5px #163c391a;
}
nav,
p,
label,
section,
textarea,
input[type='file'],
aside,
footer {
  margin-top: 14px;
}
label {
  display: block;
  font-weight: 600;
  font-size: 13px;
  min-width: 0;
}
section label {
  margin: 0;
  flex: 1;
}
input,
textarea,
select {
  display: block;
  width: 100%;
  margin-top: 4px;
  padding: 8px;
  border: 1px solid #ccd8d9;
  border-radius: 7px;
  font-weight: 400;
  outline-color: #007e79;
}
input::file-selector-button {
  color: #007e79;
  font-weight: 600;
  margin-right: 10px;
  cursor: pointer;
}
textarea {
  font-family: monospace;
}
aside {
  padding: 12px;
  font-size: 13px;
}
aside div {
  border-top: 1px solid #dae4e4;
  padding-top: 6px;
  margin-top: 6px;
  white-space: pre-wrap;
}
[role='alert'],
.clear {
  color: #a63626;
}
.clear {
  margin-right: auto;
  padding-inline: 0;
}
footer {
  justify-content: flex-end;
  flex-wrap: wrap;
}
.apply {
  background: #007e79;
  color: white;
}
.apply:disabled {
  opacity: 0.45;
}
</style>
