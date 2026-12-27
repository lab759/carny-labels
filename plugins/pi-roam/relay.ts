import {
  validTicket,
  type Station,
  type Request,
  type Reply,
  type Ticket,
} from './generated/core/live.ts';
type Peer = { person: string; label: string };
type Slot = { owner: Peer; secret: string; info: Station; until: number; job?: string };
type Job = { sender: Peer; station: string; until: number; state: string; ticket?: Ticket };
const same = (a: Peer, b: Peer) => a.person === b.person && a.label === b.label;
const denied = { error: 'Unavailable or expired. Refresh shared printers.' };
const visible = (slot: Slot, peer: Peer) =>
  peer.person === slot.owner.person ||
  (slot.info.mode === 'review' && peer.label === slot.owner.label);

// One in-memory broker per running server facet. No registration or work survives a restart.
export class LivePrinters {
  private slots = new Map<string, Slot>();
  private jobs = new Map<string, Job>();
  private finish(j: Job, state: string, now: number) {
    j.state = state;
    j.until = now + 120000;
    delete j.ticket;
    const s = this.slots.get(j.station);
    if (s) delete s.job;
  }
  private remove(s: Slot, now: number) {
    const j = s.job && this.jobs.get(s.job);
    if (j) this.finish(j, j.state === 'sending' ? 'uncertain' : 'expired', now);
    this.slots.delete(s.info.id);
  }
  sweep(now: number) {
    for (const slot of this.slots.values()) if (slot.until <= now) this.remove(slot, now);
    for (const [id, j] of this.jobs)
      if (j.until <= now) {
        if (j.state === 'pending' || j.state === 'sending')
          this.finish(j, j.state === 'sending' ? 'uncertain' : 'expired', now);
        else this.jobs.delete(id);
      }
  }
  handle(peer: Peer, r: Request, now = Date.now()): Reply {
    this.sweep(now);
    const { op, id = '', secret = '', job = '', ticket, station } = r;
    if (op === 'list')
      return {
        stations: Array.from(this.slots.values())
          .filter((s) => visible(s, peer))
          .map((s) => ({ ...s.info, ready: s.info.ready && !s.job })),
      };
    if (!peer.person) return denied; // agents may discover review stations but never submit or claim
    if (op === 'start' && station) {
      if (
        this.slots.size >= 128 ||
        secret.length < 32 ||
        !['review', 'mine'].includes(station.mode) ||
        !['P21', 'PM220'].includes(station.device) ||
        !['white', 'blue', 'pink', 'yellow', 'transparent', 'unknown'].includes(station.color)
      )
        return denied;
      const key = crypto.randomUUID();
      this.slots.set(key, {
        owner: peer,
        secret,
        info: { ...station, id: key },
        until: now + 45000,
      });
      return { stations: [{ ...station, id: key }] };
    }
    const j = this.jobs.get(job);
    if (op === 'track' || op === 'cancel') {
      if (!j || !same(peer, j.sender)) return denied;
      if (op === 'cancel' && j.state === 'pending') this.finish(j, 'cancelled', now);
      return { state: j.state };
    }
    const s = this.slots.get(id);
    if (!s || !visible(s, peer)) return denied;
    if (op === 'submit' && ticket) {
      if (
        s.job ||
        !s.info.ready ||
        ticket.device !== s.info.device ||
        ticket.color !== s.info.color ||
        !validTicket(ticket) ||
        this.jobs.size >= 256
      )
        return { error: 'Busy, invalid request or changed stock. Refresh printers.' };
      const key = crypto.randomUUID();
      s.job = key;
      this.jobs.set(key, {
        sender: peer,
        station: id,
        state: 'pending',
        until: now + 90000,
        ticket: structuredClone(ticket),
      });
      return { job: key, state: 'pending' };
    }
    if (!same(peer, s.owner) || s.secret !== secret) return denied;
    if (op === 'stop') {
      this.remove(s, now);
      return { state: 'offline' };
    }
    if (op === 'pulse' && station) {
      if (station.device !== s.info.device || station.color !== s.info.color) {
        this.remove(s, now);
        return denied;
      }
      s.until = now + 45000;
      s.info.ready = station.ready;
      const next = s.job ? this.jobs.get(s.job) : undefined;
      if (!next || next.state !== 'pending') return { state: 'online' };
      return s.job === job
        ? { job, state: 'pending' }
        : { job: s.job, state: 'pending', ticket: next.ticket };
    }
    if (!j || s.job !== job) return denied;
    if (op === 'claim' && j.state === 'pending') {
      j.state = 'sending';
      delete j.ticket;
      j.until = now + 600000;
      return { state: 'sending' };
    }
    if (
      (op === 'reject' && j.state === 'pending') ||
      (['sent', 'uncertain'].includes(op) && j.state === 'sending')
    ) {
      this.finish(j, op === 'reject' ? 'rejected' : op, now);
      return { state: j.state };
    }
    return denied;
  }
}
