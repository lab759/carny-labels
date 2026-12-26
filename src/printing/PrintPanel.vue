<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { ChevronLeft, ChevronRight, Download, Printer, X } from '@lucide/vue';
import { useWebSerial } from '../composables/useWebSerial';
import { parseConfig, parsePrinterStatus } from '../core/PrinterStatus';
import { configQuery, decodeJob, encodeJob, profiles, statusQuery, type Device } from './pipeline';
import { sendBatch, MAX_LABELS } from './batch';

const props = defineProps<{
  device: Device;
  split?: import('../editor/split').Split;
  render: () => Promise<HTMLCanvasElement[]>;
}>();
const emit = defineEmits<{ close: [] }>();
const modal = ref<HTMLDialogElement>();
const profile = profiles[props.device];
const originals = shallowRef<ImageData[]>([]);
const page = ref(0),
  copies = ref(1),
  density = ref(10),
  dither = ref(false);
const error = ref(''),
  notice = ref(''),
  busy = ref(true),
  sending = ref(false);
const total = computed(() => originals.value.length * copies.value);
const valid = computed(
  () => Number.isInteger(copies.value) && copies.value > 0 && total.value <= MAX_LABELS,
);
const options = () => ({
  split: props.split,
  density: density.value,
  dither: dither.value,
  threshold: dither.value ? 128 : 200,
});
const png = computed(() => {
  const raw = originals.value[page.value];
  if (!raw) return '';
  const { data, width, height } = decodeJob(encodeJob(props.device, raw, options()));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas.toDataURL();
});
const status = ref<ReturnType<typeof parsePrinterStatus>>(null);
const config = ref<ReturnType<typeof parseConfig>>(null);
let receive: ((data: Uint8Array | null) => void) | undefined;
const { open, close, write, connected, isSupported } = useWebSerial((data) => receive?.(data));
let controller: AbortController | undefined;
watch(connected, (value) => {
  if (!value) {
    status.value = null;
    config.value = null;
    receive?.(null);
  }
});
onUnmounted(() => {
  controller?.abort();
  receive?.(null);
});

// A Web Serial read may be only a fragment of a status/config response.
function cancelResponse() {
  receive?.(null);
}
async function query(command: Uint8Array, size: number) {
  if (receive) throw new Error('Already waiting for a response');
  const data = new Uint8Array(size);
  let offset = 0;
  const response = new Promise<Uint8Array>((resolve, reject) => {
    const timeout = setTimeout(() => {
      receive = undefined;
      void close().catch(() => {});
      reject(new Error('Printer did not respond. Check the connection and reconnect.'));
    }, 4000);
    receive = (chunk) => {
      if (chunk) {
        if (!offset && chunk.length <= 2 && chunk.every((n) => n === 10 || n === 13)) return;
        const part = chunk.subarray(0, size - offset);
        data.set(part, offset);
        offset += part.length;
        if (offset < size) return;
      }
      clearTimeout(timeout);
      receive = undefined;
      if (chunk) resolve(data);
      else reject(new Error('Printer disconnected'));
    };
  });
  try {
    await Promise.all([write(command), response]);
    if (command === statusQuery) status.value = parsePrinterStatus(data);
    return data;
  } finally {
    cancelResponse();
  }
}
async function run(action: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    await action();
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError'))
      error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  modal.value?.showModal();
  busy.value = false;
  void run(async () => {
    const canvases = await props.render();
    if (!canvases.length || canvases.length > MAX_LABELS)
      throw new Error(`Select 1–${MAX_LABELS} labels.`);
    originals.value = canvases.map((canvas) => {
      if (canvas.width !== profile.width || canvas.height !== profile.height)
        throw new Error('Label dimensions do not match printer.');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to render label');
      return ctx.getImageData(0, 0, canvas.width, canvas.height);
    });
  });
});
function dismiss() {
  if (!sending.value) emit('close');
}
async function readConfig() {
  config.value = parseConfig(await query(configQuery, 17));
  if (!config.value) throw new Error('Unrecognized device configuration');
}
async function send() {
  if (!valid.value || !connected.value || !total.value) return;
  controller = new AbortController();
  sending.value = true;
  let sent = 0;
  try {
    const jobs = originals.value.map((image) => encodeJob(props.device, image, options()));
    notice.value = 'Checking printer…';
    await sendBatch({ query, write }, jobs, copies.value, controller.signal, (count) => {
      sent = count;
      notice.value = `Sent ${count} of ${total.value}`;
    });
  } catch (e) {
    notice.value = `Stopped · ${sent} of ${total.value} sent. Check output before retrying.`;
    if (!controller.signal.aborted) throw e;
  } finally {
    sending.value = false;
    controller = undefined;
  }
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="modal"
      aria-labelledby="print-title"
      @cancel.prevent="dismiss"
      @click.self="dismiss"
    >
      <section>
        <header>
          <h2 id="print-title">Print labels</h2>
          <button aria-label="Close" :disabled="sending" @click="dismiss"><X :size="18" /></button>
        </header>
        <div class="row">
          <strong>Nelko {{ device }}</strong
          ><span
            >{{ profile.stockLength }} × {{ profile.stockWidth }} mm · {{ profile.width }} ×
            {{ profile.height }} px</span
          >
        </div>
        <div class="preview">
          <img v-if="png" :src="png" alt="Decoded monochrome print preview" /><span v-else>{{
            busy ? 'Preparing preview…' : 'Preview unavailable'
          }}</span>
        </div>
        <div class="row">
          <template v-if="originals.length > 1"
            ><button aria-label="Previous label" :disabled="page === 0" @click="page--">
              <ChevronLeft :size="16" /></button
            >{{ page + 1 }} / {{ originals.length
            }}<button
              aria-label="Next label"
              :disabled="page + 1 === originals.length"
              @click="page++"
            >
              <ChevronRight :size="16" /></button></template
          ><span v-else>Print preview</span>
          <a v-if="png" :href="png" :download="`${device}-label-${page + 1}.png`"
            ><Download :size="15" />Save PNG</a
          >
        </div>
        <fieldset :disabled="busy">
          <label
            >Copies per label
            <input
              type="number"
              min="1"
              :max="Math.floor(MAX_LABELS / (originals.length || 1))"
              v-model.number="copies"
          /></label>
          <label
            >Density <input type="range" min="0" max="15" v-model.number="density" /><output>{{
              density
            }}</output></label
          >
          <label><input type="checkbox" v-model="dither" /> Atkinson dithering</label>
        </fieldset>
        <p v-if="!valid" role="alert">Use whole copies, up to {{ MAX_LABELS }} labels total.</p>
        <div v-if="isSupported" class="row">
          <strong>{{ connected ? 'Connected' : 'Not connected' }}</strong>
          <template v-if="connected"
            ><button :disabled="busy" @click="run(() => query(statusQuery, 15))">Status</button
            ><button :disabled="busy" @click="run(readConfig)">Config</button
            ><button :disabled="busy" @click="run(close)">Disconnect</button></template
          >
          <button v-else :disabled="busy" class="primary" @click="run(() => open())">
            Connect printer
          </button>
        </div>
        <p v-else>
          Web Serial is unavailable. Use desktop Chrome or Edge over HTTPS or localhost to connect a
          printer.
        </p>
        <p v-if="status">
          Status: {{ status.printerStatus.replace('_', ' ') }} · {{ status.labelColor }} ·
          {{ status.paperType.replace('_', ' ') }} · {{ status.labelWidth }} ×
          {{ status.labelLength }} mm
        </p>
        <p v-if="config">
          {{ config.dpi }} dpi · Hardware {{ config.hardware }} · Firmware {{ config.firmware }} ·
          Timeout {{ config.timeout }} · Beep {{ config.beep }}
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <button v-if="sending" @click="controller?.abort()">Stop after current label</button>
        <button
          v-else
          class="primary"
          :disabled="busy || !connected || !valid || !total"
          @click="run(send)"
        >
          <Printer :size="17" />Print {{ valid && total ? total : '' }}
          {{ total === 1 ? 'label' : 'labels' }}
        </button>
      </section>
    </dialog>
  </Teleport>
</template>
<style scoped>
dialog {
  margin: auto;
  padding: 0;
  border: 0;
  border-radius: 18px;
  width: min(460px, 94vw);
  max-height: 92dvh;
  background: white;
  color: #243636;
  box-shadow: 0 20px 70px #152b2a38;
  line-height: 1.45;
  font-size: 14px;
}
dialog::backdrop {
  background: #10262570;
}
section {
  display: grid;
  gap: 14px;
  padding: 22px;
}
header,
.row,
label,
fieldset,
button,
a {
  display: flex;
  align-items: center;
  gap: 8px;
}
header,
.row {
  justify-content: space-between;
  flex-wrap: wrap;
}
h2 {
  font-size: 21px;
  font-weight: 650;
}
span,
p {
  color: #516565;
}
button,
a {
  justify-content: center;
  cursor: pointer;
  font-weight: 600;
  color: #007e79;
}
button {
  border: 1px solid #d5e0df;
  padding: 8px 11px;
  border-radius: 9px;
  background: white;
}
button:hover {
  background: #eef8f7;
}
button.primary {
  background: #007e79;
  color: white;
  border: 0;
  padding: 11px 16px;
}
button.primary:hover {
  background: #00645f;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
a {
  margin-left: auto;
}
.preview {
  display: grid;
  place-items: center;
  background: #edf3f2;
  border-radius: 12px;
  padding: 18px;
  min-height: 110px;
}
.preview img {
  width: 100%;
  max-height: 28dvh;
  object-fit: contain;
  filter: drop-shadow(0 2px 3px #233c3c1a);
  image-rendering: pixelated;
}
fieldset {
  border-block: 1px solid #dfe8e7;
  padding: 15px 0;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 14px;
}
input {
  accent-color: #007e79;
}
input[type='number'] {
  border: 1px solid #cddbd9;
  padding: 5px;
  border-radius: 6px;
  width: 62px;
}
input[type='range'] {
  width: 90px;
}
output {
  min-width: 2ch;
}
p[role='alert'] {
  color: #a12727;
}
p {
  font-size: 13px;
}
</style>
