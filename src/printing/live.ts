import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue';
import {
  type Roll,
  type Relay,
  type Ticket,
  type Station,
  type Request,
  validTicket,
} from '../../packages/core/live';
import { proofPng, unpackBitmap, type Device } from './pipeline';
import type { createPrinter } from './manager';

// A lease belongs to the one editor that offered it, not to the document on disk.
export function useLiveRelay(relay: Relay | undefined, printer: ReturnType<typeof createPrinter>) {
  const name = ref('Desk printer'),
    mode = ref('mine');
  const stations = ref<Station[]>([]),
    target = ref('');
  const selected = computed(() => stations.value.find((s) => s.id === target.value));
  const message = ref(''),
    error = ref(''),
    sending = ref(false),
    starting = ref(false);
  const lease = shallowRef<{ id: string; secret: string; station: Station }>();
  const incoming = shallowRef<{ job: string; ticket: Ticket }>();
  const page = ref(0);
  let timer: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  let controller: AbortController | undefined;
  const jobBytes = (ticket: Ticket, bits: string) =>
    unpackBitmap(ticket.device as Device, ticket.density, bits);
  const preview = computed(() => {
    const t = incoming.value?.ticket;
    if (!t) return '';
    return proofPng(jobBytes(t, t.bitmaps[page.value]!));
  });
  async function call(args: Request) {
    if (!relay) throw Error('Sharing requires Pi Roam');
    const r = await relay(args);
    if (r.error) throw Error(r.error);
    return r;
  }
  async function discover() {
    if (!relay) return;
    try {
      stations.value =
        (await call({ op: 'list' })).stations?.filter((s) => s.id !== lease.value?.id) ?? [];
      if (!selected.value) target.value = '';
    } catch (e) {
      stations.value = [];
      target.value = '';
      throw e;
    }
  }
  function stop() {
    const current = lease.value;
    lease.value = undefined;
    incoming.value = undefined;
    controller?.abort();
    clearInterval(timer);
    if (current) {
      printer.sharing.value = false;
      void call({ ...current, op: 'stop' }).catch(() => {});
    }
  }
  function matches(station: Roll) {
    return (
      printer.connected.value &&
      printer.detected.value === station.device &&
      printer.status.value?.labelColor === station.color
    );
  }
  const ready = () => !printer.working.value && printer.status.value?.printerStatus === 'ready';
  async function start() {
    if (printer.sharing.value || !printer.detected.value || !ready() || starting.value) return;
    starting.value = true;
    printer.sharing.value = true;
    error.value = '';
    message.value = '';
    const secret = crypto.randomUUID();
    const station = {
      name: name.value.trim() || 'Desk printer',
      device: printer.detected.value,
      color: printer.status.value!.labelColor,
      mode: mode.value,
      ready: true,
      id: '',
    };
    try {
      const response = await call({ op: 'start', station, secret });
      const id = response.stations?.[0]?.id;
      if (!id) throw Error('Cannot start sharing');
      lease.value = { id, secret, station };
      if (disposed || !matches(station)) {
        stop();
        return;
      }
      timer = setInterval(() => void pulse(), 4000);
    } catch (e) {
      printer.sharing.value = false;
      error.value = String(e);
    } finally {
      starting.value = false;
    }
  }
  let polling = false;
  async function pulse() {
    const current = lease.value;
    if (!current || polling) return;
    polling = true;
    try {
      const seen = incoming.value;
      const r = await call({
        ...current,
        op: 'pulse',
        station: { ...current.station, ready: ready() },
        job: incoming.value?.job,
      });
      if (current !== lease.value || sending.value || seen !== incoming.value) return;
      if (!r.job) {
        if (incoming.value) message.value = 'Request cancelled or expired.';
        incoming.value = undefined;
        return;
      }
      if (r.ticket && validTicket(r.ticket) && matches(r.ticket)) {
        page.value = 0;
        message.value = '';
        incoming.value = { job: r.job, ticket: r.ticket };
      }
    } catch (e) {
      if (current === lease.value) {
        stop();
        error.value = 'Sharing stopped: ' + String(e);
      }
    } finally {
      polling = false;
    }
  }
  async function decide(approve: boolean) {
    const current = lease.value;
    const pending = incoming.value;
    if (!current || !pending || sending.value) return;
    const { job, ticket } = pending;
    if (approve && !ready()) return;
    sending.value = true;
    error.value = '';
    const request = { ...current, job };
    try {
      if (!approve) {
        await call({ ...request, op: 'reject' });
        message.value = 'Request rejected.';
        return;
      }
      const jobs = ticket.bitmaps.map((bits) => jobBytes(ticket, bits));
      if (
        (await call({ ...request, op: 'claim' })).state !== 'sending' ||
        current !== lease.value ||
        !matches(current.station)
      )
        throw Error('Request expired or stock changed.');
      controller = new AbortController();
      await printer.print(jobs, ticket.copies, controller.signal, (n) => {
        message.value = `Sent ${n} of ${jobs.length * ticket.copies}`;
      });
      await call({ ...request, op: 'sent' });
    } catch (e) {
      if (approve) void call({ ...request, op: 'uncertain' }).catch(() => {});
      error.value = `${String(e)} Check output before retrying.`;
    } finally {
      controller = undefined;
      sending.value = false;
      incoming.value = undefined;
    }
  }
  watch(
    [printer.connected, printer.detected, () => printer.status.value?.labelColor],
    () => {
      if (lease.value && !matches(lease.value.station)) stop();
    },
    { flush: 'sync' },
  );
  onScopeDispose(() => {
    disposed = true;
    stop();
  });
  return reactive({
    enabled: !!relay,
    name,
    mode,
    starting,
    sharing: computed(() => !!lease.value),
    incoming,
    preview,
    page,
    message,
    error,
    sending,
    stations,
    target,
    selected,
    call,
    start,
    stop,
    decide,
    discover,
  });
}
export type LiveClient = ReturnType<typeof useLiveRelay>;
