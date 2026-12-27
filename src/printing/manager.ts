import { computed, effectScope, onScopeDispose, ref, watch } from 'vue';
import { useWebSerial, type WebSerialConfig } from '../composables/useWebSerial';
import { parsePrinterStatus, parseConfig, PrinterReadyStatus } from '../core/PrinterStatus';
import { profileFor } from './stock';
import { statusQuery, configQuery, decodeJob } from './pipeline';
import { sendBatch } from './batch';
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
export function createPrinter() {
  const rawStatus = ref(''),
    rawConfig = ref(''),
    working = ref(false);
  const status = ref<ReturnType<typeof parsePrinterStatus>>(null);
  const config = ref<ReturnType<typeof parseConfig>>(null);
  const detected = computed(() => (config.value ? profileFor(status.value) : undefined));
  let receive: ((data: Uint8Array | null) => void) | undefined;
  const { open, close, write, connected, isSupported } = useWebSerial((data) => receive?.(data));
  watch(
    connected,
    (value) => {
      if (!value) {
        status.value = null;
        config.value = null;
        receive?.(null);
        rawStatus.value = rawConfig.value = '';
      }
    },
    { flush: 'sync' },
  );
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
      if (command === statusQuery) {
        rawStatus.value = hex(data);
        status.value = parsePrinterStatus(data);
      } else rawConfig.value = hex(data);
      return data;
    } finally {
      cancelResponse();
    }
  }

  async function exclusive(action: () => Promise<void>) {
    if (working.value) throw Error('Printer in use.');
    working.value = true;
    try {
      await action();
    } finally {
      working.value = false;
    }
  }
  async function identify() {
    await query(statusQuery, 15);
    config.value = parseConfig(await query(configQuery, 17));
    if (
      !config.value ||
      config.value.dpi !== 203 ||
      !status.value ||
      status.value.printerStatus === PrinterReadyStatus.UNKNOWN
    )
      throw Error('Unrecognized response. Select the Nelko serial port.');
  }
  function refresh() {
    return exclusive(async () => {
      try {
        await identify();
      } catch (e) {
        await close();
        throw e;
      }
    });
  }
  function connect(port?: WebSerialConfig) {
    return exclusive(async () => {
      if (!(await open(port))) throw Error('Web Serial unavailable');
      try {
        await identify();
      } catch (e) {
        await close();
        throw e;
      }
    });
  }
  function print(
    jobs: Uint8Array[],
    copies: number,
    signal: AbortSignal,
    progress: (n: number) => void,
  ) {
    return exclusive(async () => {
      if (!connected.value || !config.value) throw Error('Connect and verify the printer first.');
      const device = decodeJob(jobs[0]!).device;
      const color = status.value?.labelColor;
      const checkedWrite = async (data: Uint8Array) => {
        if (detected.value !== device || status.value?.labelColor !== color)
          throw Error('Stock changed or unsupported. Refresh stock and review before printing.');
        await write(data);
      };
      await sendBatch({ query, write: checkedWrite }, jobs, copies, signal, progress);
    });
  }
  return {
    connected,
    sharing: ref(false),
    detected,
    isSupported,
    working,
    connect,
    refresh,
    close,
    print,
    status,
    config,
    rawConfig,
    rawStatus,
  };
}
// All editors in a page share one reader and an exclusive writer. Keep the port
// across view transitions, not across page exits or the last editor closing.
let shared: ReturnType<typeof createPrinter> | undefined;
let owners = 0;
let scope: ReturnType<typeof effectScope>;
export function usePrinter() {
  if (!shared) {
    scope = effectScope(true);
    shared = scope.run(createPrinter)!;
    const printer = shared;
    const disconnect = () => void printer.close().catch(() => {});
    window.addEventListener('pagehide', disconnect);
    scope.run(() => onScopeDispose(() => window.removeEventListener('pagehide', disconnect)));
  }
  owners++;
  onScopeDispose(() => {
    owners--;
    setTimeout(() => {
      if (!owners && shared) {
        scope.stop();
        shared = undefined;
      }
    }, 500);
  });
  return shared;
}
