import { expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createPrinter } from '../manager';
import { encodeJob, packBitmap, unpackBitmap, profiles } from '../pipeline';
// Synthetic replies, based on the observed P21 ready/pink/gapped 14×40 mm and CONFIG fields.
function simulated() {
  let input: ReadableStreamDefaultController<Uint8Array>;
  const printed = vi.fn();
  const stock = Uint8Array.of(0, 0, 0, 0, 4, 0, 0, 1, 0, 0, 0, 40, 14, 14, 0);
  const config = Uint8Array.of(
    ...new TextEncoder().encode('CONFIG'),
    0,
    0,
    203,
    0,
    0,
    1,
    0,
    0,
    1,
    0,
    1,
  );
  const port = Object.assign(new EventTarget(), {
    open: vi.fn(),
    close: vi.fn(),
    readable: new ReadableStream<Uint8Array>({
      start(controller) {
        input = controller;
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(bytes) {
        if (bytes.length > 10) {
          printed(bytes);
          return;
        }
        const reply = bytes[0] === 27 ? stock : config;
        input.enqueue(reply.slice(0, 5));
        input.enqueue(reply.slice(5));
      },
    }),
  });
  return { port, stock, config, printed };
}
function setup() {
  const mock = simulated();
  vi.stubGlobal('navigator', { serial: { requestPort: () => mock.port } });
  const scope = effectScope();
  const printer = scope.run(createPrinter)!;
  return {
    ...mock,
    printer,
    dispose: () => {
      scope.stop();
      vi.unstubAllGlobals();
    },
  };
}
it('probes once, assembles fragmented replies, serializes jobs and survives a print', async () => {
  const { printer, printed, dispose } = setup();
  try {
    await printer.connect();
    expect(printer.status.value).toMatchObject({
      labelColor: 'pink',
      labelWidth: 14,
      labelLength: 40,
      paperType: 'gapped',
    });
    expect(printer.config.value).toMatchObject({
      dpi: 203,
      hardware: '0.0.1',
      firmware: '0.0.1',
      timeout: 0,
      beep: 1,
    });
    const job = encodeJob('P21', {
      width: 284,
      height: 96,
      data: new Uint8ClampedArray(284 * 96 * 4),
    });
    const sending = printer.print([job], 1, new AbortController().signal, vi.fn());
    await expect(printer.refresh()).rejects.toThrow('in use');
    await sending;
    expect(printed).toHaveBeenCalledOnce();
    expect(printer.connected.value).toBe(true);
    await printer.close();
    expect(printer.status.value).toBeNull();
  } finally {
    dispose();
  }
});
it('closes a serial device that does not return a printer signature', async () => {
  const { printer, config, dispose } = setup();
  try {
    config.fill(0);
    await expect(printer.connect()).rejects.toThrow('Unrecognized');
    expect(printer.connected.value).toBe(false);
  } finally {
    dispose();
  }
});
it('selects the pink stock profile and refuses to write after a roll change', async () => {
  const { printer, printed, stock, dispose } = setup();
  try {
    await printer.connect();
    expect(printer.detected.value).toBe('P21');
    stock[11] = 30;
    stock[13] = 40;
    const job = encodeJob('P21', {
      width: 284,
      height: 96,
      data: new Uint8ClampedArray(284 * 96 * 4),
    });
    await expect(printer.print([job], 1, new AbortController().signal, vi.fn())).rejects.toThrow(
      'Stock changed',
    );
    expect(printer.detected.value).toBe('PM220');
    expect(printed).not.toHaveBeenCalled();
  } finally {
    dispose();
  }
});

it.each(['P21', 'PM220'] as const)('round trips %s dots without serial commands', (device) => {
  const { width, height } = profiles[device];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  data.fill(0, 0, 124);
  const job = encodeJob(device, { width, height, data }, { density: 7 });
  const bits = packBitmap(job);
  expect(atob(bits).length).toBe((width * height) / 8);
  expect(unpackBitmap(device, 7, bits)).toEqual(job);
});
