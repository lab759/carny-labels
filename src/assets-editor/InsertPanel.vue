<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Barcode, ImagePlus, QrCode, X } from '@lucide/vue';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

type Asset = {
  code?: { format: string; value: string };
  src: string;
  aspect: number;
  name: string;
};
const emit = defineEmits<{ close: []; insert: [payload: Asset] }>();
const tabs = [
  { name: 'Image', icon: ImagePlus },
  { name: 'QR code', icon: QrCode },
  { name: 'Barcode', icon: Barcode },
] as const;
const dialog = ref<HTMLDialogElement>();
const tab = ref<(typeof tabs)[number]['name']>('Image');
const file = ref<File>();
const qr = ref('');
const value = ref('');
const format = ref<'CODE128' | 'EAN13' | 'UPC'>('CODE128');
const preview = ref<Asset>();
const error = ref('');
const pending = ref(false);

onMounted(() => dialog.value?.showModal());

async function rasterize(input: File, canvas: HTMLCanvasElement) {
  if (input.size > 10 * 1024 ** 2) throw Error('Choose an image under 10 MB.');
  const ext = input.name.split('.').pop()?.toLowerCase();
  let blob: Blob = input;
  if (ext === 'svg') {
    const xml = await input.text();
    if (/<!ENTITY/i.test(xml)) throw Error('SVG entities are not supported.');
    const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
    if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg')
      throw Error('Invalid SVG file.');
    if (root.querySelector('script, foreignObject, animate, animateTransform, set'))
      throw Error('Choose a static SVG without embedded scripts or HTML.');
    // Never mount SVG markup. Browser image mode disables scripts and external resources.
    blob = new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' });
  } else {
    const bytes = new Uint8Array(await input.slice(0, 4).arrayBuffer());
    const png = ext === 'png' && bytes.join() === '137,80,78,71';
    const jpeg = (ext === 'jpg' || ext === 'jpeg') && bytes[0] === 255 && bytes[1] === 216;
    if (!png && !jpeg) throw Error('Choose a PNG, JPG or SVG file.');
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth,
      h = img.naturalHeight;
    if (!w || !h || w * h > 64e6) throw Error('Invalid size');
    const scale = Math.min(ext === 'svg' ? Infinity : 1, 2048 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  } catch {
    throw Error('Cannot read this image. Try a valid image up to 64 megapixels.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

watch([tab, file, qr, value, format], async (_, __, cleanup) => {
  let current = true;
  cleanup(() => {
    current = false;
  });
  preview.value = undefined;
  error.value = '';
  pending.value = true;
  const canvas = document.createElement('canvas');
  let name: string = tab.value;
  try {
    if (tab.value === 'Image') {
      if (!file.value) return;
      name = file.value.name;
      await rasterize(file.value, canvas);
    } else if (tab.value === 'QR code') {
      if (!qr.value.trim()) return;
      try {
        await QRCode.toCanvas(canvas, qr.value, { scale: 8, margin: 4 });
      } catch {
        throw Error('Could not encode this QR code. Try shorter text.');
      }
    } else {
      if (!value.value.trim()) return;
      const digits = format.value === 'EAN13' ? 13 : 12;
      if (format.value === 'CODE128') {
        if (!/^[ -~]{1,80}$/.test(value.value))
          throw Error('Use up to 80 printable ASCII characters.');
      } else if (!/^\d+$/.test(value.value) || ![digits - 1, digits].includes(value.value.length)) {
        throw Error(`Enter ${digits - 1} digits, or ${digits} including the check digit.`);
      }
      try {
        JsBarcode(canvas, value.value, {
          format: format.value,
          width: 4,
          height: 180,
          margin: 48,
          fontSize: 36,
        });
      } catch {
        throw Error('Invalid barcode. Check the value and check digit.');
      }
    }
    if (current)
      preview.value = {
        src: canvas.toDataURL('image/png'),
        code:
          tab.value === 'Image'
            ? undefined
            : tab.value === 'QR code'
              ? { format: 'QR', value: qr.value }
              : { format: format.value, value: value.value },
        aspect: canvas.width / canvas.height,
        name,
      };
  } catch (e) {
    if (current) error.value = e instanceof Error ? e.message : 'Unable to create preview.';
  } finally {
    if (current) pending.value = false;
  }
});
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-label="Insert asset" @cancel.prevent="emit('close')" @keydown.stop>
      <header>
        <h2>Insert asset</h2>
        <button aria-label="Close" @click="emit('close')"><X :size="19" /></button>
      </header>
      <nav>
        <button
          v-for="item in tabs"
          :key="item.name"
          :aria-pressed="tab === item.name"
          @click="tab = item.name"
        >
          <component :is="item.icon" :size="17" />{{ item.name }}
        </button>
      </nav>
      <label v-show="tab === 'Image'"
        >PNG, JPG or SVG · Up to 10 MB
        <input
          type="file"
          accept=".png,.jpg,.jpeg,.svg"
          @change="file = ($event.target as HTMLInputElement).files?.[0]"
        />
      </label>
      <label v-if="tab === 'QR code'"
        >Text or URL<textarea v-model="qr" rows="3" placeholder="https://example.com" />
      </label>
      <template v-if="tab === 'Barcode'">
        <label
          >Format<select v-model="format">
            <option value="CODE128">Code 128</option>
            <option value="EAN13">EAN-13</option>
            <option value="UPC">UPC-A</option>
          </select></label
        >
        <label
          >Barcode value<input
            v-model="value"
            :inputmode="format === 'CODE128' ? 'text' : 'numeric'"
            placeholder="Enter a value"
        /></label>
      </template>
      <div class="preview" aria-live="polite">
        <img v-if="preview" :src="preview.src" :alt="preview.name" />
        <span v-else-if="error" role="alert">{{ error }}</span>
        <span v-else>{{ pending ? 'Preparing preview…' : 'Preview' }}</span>
      </div>
      <footer>
        <button @click="emit('close')">Cancel</button
        ><button class="primary" :disabled="!preview" @click="preview && emit('insert', preview)">
          Insert
        </button>
      </footer>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog {
  margin: auto;
  width: min(460px, 94vw);
  max-height: 92dvh;
  padding: 22px;
  border: none;
  border-radius: 16px;
  background: white;
  color: #203333;
  font:
    14px/1.45 system-ui,
    sans-serif;
  box-shadow: 0 20px 70px #122b3033;
}
dialog::backdrop {
  background: #10252966;
}
header,
nav,
footer,
button {
  display: flex;
  align-items: center;
  gap: 6px;
}
header {
  justify-content: space-between;
}
h2 {
  font-size: 19px;
  font-weight: 650;
  margin: 0;
}
button {
  justify-content: center;
  padding: 9px 12px;
  font-weight: 600;
  border-radius: 8px;
  cursor: pointer;
  background: transparent;
  border: none;
}
button:hover {
  background: #eff5f5;
}
nav {
  margin: 16px 0;
  background: #f2f6f6;
  padding: 4px;
  border-radius: 10px;
}
nav button {
  flex: 1;
  white-space: nowrap;
  padding: 8px 2px;
  font-size: 13px;
}
[aria-pressed='true'] {
  color: #007e79;
  background: white;
  box-shadow: 0 1px 4px #16302f20;
}
label {
  display: grid;
  gap: 6px;
  margin-top: 12px;
  font-weight: 550;
  font-size: 13px;
}
input,
textarea,
select {
  width: 100%;
  min-width: 0;
  border: 1px solid #ccd9d9;
  border-radius: 8px;
  padding: 10px;
  font: 400 14px system-ui;
  outline-color: #007e79;
  resize: vertical;
}
input::file-selector-button {
  color: #007e79;
  cursor: pointer;
  font-weight: 600;
  margin-right: 12px;
}
.preview {
  display: grid;
  place-items: center;
  height: 170px;
  padding: 14px;
  margin: 18px 0;
  background: #f7fafa;
  color: #627474;
  text-align: center;
  border: 1px dashed #cbd9d8;
  border-radius: 10px;
}
img {
  max-width: 100%;
  max-height: 140px;
  object-fit: contain;
}
[role='alert'] {
  color: #ad3232;
}
footer {
  justify-content: flex-end;
}
.primary {
  color: white;
  background: #007e79;
  padding-inline: 22px;
}
.primary:hover {
  background: #006863;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
