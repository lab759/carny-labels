import { profiles, type Device } from './profiles.ts';

// The only printable content on the wire is fixed-size, packed dot data.
// A station constructs the printer protocol locally, never from remote commands.
export type Roll = { device: string; color: string };
export type Station = Roll & { id: string; name: string; mode: string; ready: boolean };
export type Ticket = Roll & { copies: number; density: number; bitmaps: string[] };
export type Request = {
  op: string;
  id?: string;
  secret?: string;
  job?: string;
  station?: Station;
  ticket?: Ticket;
};
export type Reply = {
  stations?: Station[];
  job?: string;
  state?: string;
  ticket?: Ticket;
  error?: string;
};
export type Relay = (args: Request) => Promise<Reply>;
export function validTicket(t: Ticket) {
  if (
    !Object.hasOwn(profiles, t.device) ||
    !Number.isInteger(t.copies) ||
    t.copies < 1 ||
    !Number.isInteger(t.density) ||
    t.density < 0 ||
    t.density > 15 ||
    !t.bitmaps.length ||
    t.bitmaps.length * t.copies > 100
  )
    return false;
  const p = profiles[t.device as Device];
  const size = p.width * Math.ceil(p.height / 8);
  return t.bitmaps.every((bits) => bits.length === (size / 3) * 4 && /^[a-zA-Z0-9+/]+$/.test(bits));
}
