import { expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useWebSerial } from '../../composables/useWebSerial';

it('opens at 115200, releases stream locks on disconnect and rejects later writes', async () => {
  const output = vi.fn();
  const port = Object.assign(new EventTarget(), {
    readable: new ReadableStream<Uint8Array>(),
    writable: new WritableStream<Uint8Array>({ write: output }),
    open: vi.fn(),
    close: vi.fn(),
  });
  vi.stubGlobal('navigator', { serial: { requestPort: () => port } });
  const scope = effectScope();
  try {
    const serial = scope.run(() => useWebSerial(vi.fn()))!;
    await serial.open();
    expect(port.open).toHaveBeenCalledWith({ baudRate: 115200 });
    await serial.write(new Uint8Array([5]));
    expect(output).toHaveBeenCalledOnce();
    expect(port.writable.locked).toBe(false);
    port.dispatchEvent(new Event('disconnect'));
    await serial.close();
    expect(port.close).toHaveBeenCalledOnce();
    expect(port.readable.locked).toBe(false);
    expect(serial.connected.value).toBe(false);
    await expect(serial.write(new Uint8Array())).rejects.toThrow('disconnected');
  } finally {
    scope.stop();
    vi.unstubAllGlobals();
  }
});
