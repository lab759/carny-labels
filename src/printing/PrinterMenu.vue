<script setup lang="ts">
import { ref } from 'vue';
import { Printer, X } from '@lucide/vue';
import { usePrinter } from './manager';
const printer = usePrinter();
const { status, connected, config, working, isSupported, rawStatus, rawConfig } = printer;
const dialog = ref<HTMLDialogElement>();
const error = ref('');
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
    @click="dialog?.showModal()"
  >
    <Printer :size="18" /><i v-if="connected" />
  </button>
  <dialog ref="dialog" aria-label="Printer settings" @keydown.stop>
    <div class="printer-box">
      <header>
        <strong>Printer & stock</strong
        ><button aria-label="Close settings" @click="dialog?.close()"><X :size="18" /></button>
      </header>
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
      <p v-if="error" role="alert">{{ error }}</p>
    </div>
  </dialog>
</template>
<style scoped>
.printer-launch {
  position: relative;
  padding-inline: 6px !important;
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
.printer-box header {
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
