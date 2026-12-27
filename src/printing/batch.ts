import { PrinterReadyStatus, parsePrinterStatus } from '../core/PrinterStatus';
import { decodeJob, statusQuery } from './pipeline';

export const MAX_LABELS = 100;
export interface Connection {
  query: (command: Uint8Array, size: number) => Promise<Uint8Array>;
  write: (data: Uint8Array) => Promise<void>;
}

// Validate the whole run before sending even the first label. Never replay a
// write after a failure: part of it may have already reached the printer.
export async function sendBatch(
  printer: Connection,
  jobs: Uint8Array[],
  copies: number,
  signal: AbortSignal,
  progress: (sent: number) => void,
) {
  if (!Number.isInteger(copies) || copies < 1 || !jobs.length || jobs.length * copies > MAX_LABELS)
    throw new Error(`Choose 1–${MAX_LABELS} labels in total`);
  const device = decodeJob(jobs[0]!).device;
  for (const job of jobs.slice(1))
    if (decodeJob(job).device !== device) throw new Error('Mixed printer models');
  let sent = 0;
  for (const job of jobs)
    for (let copy = 0; copy < copies; copy++) {
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        const status = parsePrinterStatus(await printer.query(statusQuery, 15))?.printerStatus;
        if (status === PrinterReadyStatus.READY) break;
        if (status !== PrinterReadyStatus.BUSY || attempt >= 15)
          throw new Error(`Printer: ${status?.replace('_', ' ') ?? 'invalid status'}`);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      signal.throwIfAborted();
      await printer.write(job.subarray(statusQuery.length));
      progress(++sent);
    }
}
