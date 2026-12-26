import { onScopeDispose, ref } from 'vue';

export type WebSerialConfig = { port: SerialPort };
export function useWebSerial(callback: (data: Uint8Array) => void) {
  const connected = ref(false);
  const isSupported = ref(
    (typeof window === 'undefined' || window.self === window.top) &&
      typeof navigator !== 'undefined' &&
      !!navigator.serial,
  );
  let active: SerialPort | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let writing: Promise<void> | undefined;
  let closing: Promise<void> | undefined;
  let opening = false;
  let generation = 0;
  const disconnected = () => {
    void close().catch(() => {});
  };
  onScopeDispose(disconnected);

  async function open(config?: WebSerialConfig) {
    if (!isSupported.value) return false;
    if (connected.value) return true;
    if (opening || closing) throw new Error('Connection is busy');
    opening = true;
    const version = ++generation;
    try {
      const port = config?.port ?? (await navigator.serial.requestPort());
      if (version !== generation) return false;
      await port.open({ baudRate: 115200 });
      try {
        if (version !== generation || !port.writable || !port.readable)
          throw new Error('Serial port unavailable');
        reader = port.readable.getReader();
      } catch (error) {
        await port.close();
        throw error;
      }
      active = port;
      port.addEventListener('disconnect', disconnected);
      connected.value = true;
      void readLoop(reader);
      return true;
    } finally {
      opening = false;
    }
  }
  async function readLoop(stream: ReadableStreamDefaultReader<Uint8Array>) {
    try {
      while (connected.value) {
        const { done, value } = await stream.read();
        if (done) break;
        if (connected.value) callback(value);
      }
    } catch {
      /* cancellation or device removal */
    } finally {
      stream.releaseLock();
      if (stream === reader) disconnected();
    }
  }
  function close() {
    generation++;
    if (closing) return closing;
    const port = active;
    if (!port) return Promise.resolve();
    port.removeEventListener('disconnect', disconnected);
    const stream = reader;
    reader = undefined;
    active = null;
    connected.value = false;
    closing = (async () => {
      await stream?.cancel().catch(() => {});
      await writing?.catch(() => {});
      await port.close();
    })().finally(() => {
      closing = undefined;
    });
    return closing;
  }
  async function write(data: Uint8Array) {
    if (!active?.writable) throw new Error('Printer disconnected');
    if (writing) throw new Error('Write in progress');
    const writer = active.writable.getWriter();
    try {
      writing = writer.write(data);
      await writing;
    } catch (error) {
      disconnected();
      throw error;
    } finally {
      writer.releaseLock();
      writing = undefined;
    }
    if (!connected.value) throw new Error('Printer disconnected');
  }
  return {
    open,
    close,
    write,
    connected,
    isSupported,
    getPorts: async () => (isSupported.value ? navigator.serial.getPorts() : []),
    writeToStream: (...lines: string[]) => write(new TextEncoder().encode(lines.join(''))),
  };
}
