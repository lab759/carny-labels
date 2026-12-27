<script setup lang="ts">
import type { LiveClient } from './live';
import StationPicker from './StationPicker.vue';
import { ref, watch } from 'vue';
import { Printer, X } from '@lucide/vue';
import { surfaces, type Surface } from './stock';
import type { Device } from './pipeline';
import { usePrinter } from './manager';
const props = defineProps<{
  live: LiveClient;
  device: Device;
  compact: boolean;
  shared: boolean;
  personal?: boolean;
}>();
const emit = defineEmits<{ adapt: [device: Device] }>();
const color = defineModel<Surface | 'auto'>({ required: true });
const printer = usePrinter();
const { detected, status, connected, config, working, isSupported, rawStatus, rawConfig } = printer;
const dialog = ref<HTMLDialogElement>();
const error = ref('');
function show() {
  dialog.value?.showModal();
  if (props.live.enabled) void run(props.live.discover);
}
watch(
  () => props.live.incoming,
  (job) => {
    if (job && !dialog.value?.open) dialog.value?.showModal();
  },
);
async function run(action: () => Promise<void>) {
  error.value = '';
  try {
    await action();
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError'))
      error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>
<template>
  <button
    class="printer-launch"
    aria-label="Printer settings"
    :title="connected ? 'Printer connected' : 'Printer settings'"
    @click="show"
  >
    <Printer :size="18" /><span v-if="!compact">{{
      live.incoming
        ? 'Print request'
        : (live.selected?.name ??
          (connected
            ? `${detected ?? 'Printer'} · ${status?.labelColor ?? '…'}${live.sharing ? ' · Shared' : ''}`
            : 'Printer'))
    }}</span
    ><span v-if="connected && detected !== device">⚠</span><i v-if="connected" />
  </button>
  <dialog ref="dialog" aria-label="Printer settings" @keydown.stop>
    <div class="printer-box">
      <div class="menu-heading">
        <strong>Printer & stock</strong
        ><button aria-label="Close settings" @click="dialog?.close()"><X :size="18" /></button>
      </div>
      <section v-if="live.incoming" class="request">
        <strong>Remote print request · {{ live.incoming.ticket.device }}</strong>
        <p>
          {{ live.incoming.ticket.bitmaps.length }} designs ×
          {{ live.incoming.ticket.copies }} copies · {{ live.incoming.ticket.color }} · Density
          {{ live.incoming.ticket.density }}
        </p>
        <img :src="live.preview" alt="Requested dots" />
        <label v-if="live.incoming.ticket.bitmaps.length > 1"
          >Review design
          <select v-model="live.page">
            <option v-for="(_, i) in live.incoming.ticket.bitmaps" :key="i" :value="i">
              {{ i + 1 }}
            </option>
          </select></label
        >
        <div>
          <button
            class="connect"
            :disabled="working || live.sending || status?.printerStatus !== 'ready'"
            @click="live.decide(true)"
          >
            Approve & print</button
          ><button :disabled="live.sending" @click="live.decide(false)">Reject</button>
        </div>
      </section>
      <p v-if="live.message">{{ live.message }}</p>
      <p v-if="live.error" role="alert">{{ live.error }}</p>
      <p v-if="!isSupported">
        Local printing requires desktop Chrome or Edge on HTTPS or localhost.
      </p>
      <template v-else-if="connected">
        <strong>{{ status?.printerStatus.replace('_', ' ') ?? 'Checking…' }}</strong>
        <p v-if="status">
          {{ status.labelColor }} · {{ status.paperType }} · {{ status.labelLength }} ×
          {{ status.labelWidth }} mm
        </p>
        <div>
          <button :disabled="working" @click="run(printer.refresh)">Refresh stock</button
          ><button :disabled="working" @click="run(printer.close)">Disconnect</button>
        </div>
        <p v-if="!detected && config" role="alert">
          Unsupported stock. Use gapped 40 × 14 or 30 × 40 mm labels.
        </p>
        <div v-if="detected && detected !== device">
          <p role="alert">Loaded stock fits {{ detected }}, not this {{ device }} design.</p>
          <button
            @click="
              emit('adapt', detected);
              dialog?.close();
            "
          >
            {{ shared ? 'Adapt design to' : 'Switch draft to' }} {{ detected }}
          </button>
        </div>
        <details v-if="config">
          <summary>Diagnostics</summary>
          <p>
            {{ config.dpi }} dpi · Hardware {{ config.hardware }} · Firmware {{ config.firmware }} ·
            Timeout {{ config.timeout }} · Beep {{ config.beep }}
          </p>
          <code>Status: {{ rawStatus }}<br />Config: {{ rawConfig }}</code>
        </details>
      </template>
      <template v-else
        ><p>Select the printer’s outgoing Bluetooth serial port. Only choose a known printer.</p>
        <button class="connect" :disabled="working" @click="run(() => printer.connect())">
          Connect printer
        </button></template
      >
      <section v-if="live.enabled && connected && detected" class="sharing">
        <strong>Pi Roam sharing</strong>
        <template v-if="live.sharing"
          ><p>Sharing {{ live.name }} · Approval required</p>
          <button :disabled="live.sending" @click="live.stop">Stop sharing</button>
        </template>
        <template v-else-if="!printer.sharing.value">
          <input
            aria-label="Station name"
            placeholder="Station name"
            maxlength="48"
            v-model="live.name"
          />
          <select v-if="!personal" aria-label="Sharing mode" v-model="live.mode">
            <option value="review">My devices + label editors</option>
            <option value="mine">Only my devices</option>
          </select>
          <small
            >{{
              live.mode === 'mine'
                ? 'Only your signed-in devices can request a print. Review it here.'
                : 'Your devices and editors of this label can request a print. Review it here.'
            }}
            Keep this editor open.</small
          >
          <button
            :disabled="working || live.starting || status?.printerStatus !== 'ready'"
            @click="live.start"
          >
            Start sharing
          </button>
        </template>
        <small v-else-if="!live.starting">Sharing from another open editor on this page.</small>
      </section>
      <StationPicker :live />
      <button
        v-if="live.selected && live.selected.device !== device"
        @click="
          emit('adapt', live.selected.device as Device);
          dialog?.close();
        "
      >
        Adapt to remote {{ live.selected.device }}
      </button>
      <label
        >Stock preview
        <select v-model="color" aria-label="Stock preview">
          <option value="auto">Automatic</option>
          <option v-for="(_, key) in surfaces" :key="key" :value="key">{{ key }}</option>
        </select></label
      >
      <small>Preview only. The printer receives black dots, never the stock colour.</small>
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
  </dialog>
</template>
<style scoped>
.sharing,
.request {
  display: grid;
  gap: 7px;
  padding: 12px;
  border-radius: 10px;
  background: #edf5f5;
  min-width: 0;
}
.request img {
  width: 100%;
  max-height: 180px;
  object-fit: contain;
  image-rendering: pixelated;
}
.printer-box select,
.printer-box input {
  background: white;
  border: 1px solid #cad9d9;
  border-radius: 8px;
  padding: 7px;
  min-width: 0;
}

.printer-launch {
  min-width: 40px;
  min-height: 40px;
  justify-content: center;
  position: relative;
  padding-inline: 6px !important;
  span:first-of-type {
    max-width: 145px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
i {
  position: absolute;
  background: #009573;
  border: 1px solid white;
  width: 10px;
  height: 10px;
  right: 1px;
  top: 3px;
  border-radius: 50%;
}
dialog {
  margin: auto;
  max-height: 90dvh;
  border: 0;
  border-radius: 16px;
  background: white;
  color: #203638;
  width: min(380px, 94vw);
}
dialog::backdrop {
  background: #10262570;
}
.printer-box {
  padding: 18px;
  display: grid;
  gap: 14px;
  font-size: 14px;
}
.menu-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 18px;
  height: auto;
  padding: 0;
}
.printer-box .connect {
  background: #007972;
  color: white;
}
.printer-box button {
  border: 1px solid #d5e0df;
  padding: 8px;
  border-radius: 8px;
  margin-right: 5px;
}
summary {
  cursor: pointer;
  color: #007972;
  font-weight: 600;
}
code {
  font-size: 12px;
  overflow-wrap: anywhere;
}
[role='alert'] {
  color: #a12727;
}
</style>
