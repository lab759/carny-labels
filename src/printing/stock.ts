import { type PrinterStatus, PaperType } from '../core/PrinterStatus';
import { profiles, type Device } from '../../packages/core/profiles';

// Identify a compatible profile by stock, not by firmware (not a unique model ID).
export function profileFor(s: PrinterStatus | null) {
  if (!s || s.paperType !== PaperType.GAPPED) return;
  return (Object.keys(profiles) as Device[]).find(
    (d) => profiles[d].stockWidth === s.labelWidth && profiles[d].stockLength === s.labelLength,
  );
}
export const surfaces = {
  white: '#fff',
  pink: '#ffd1d5',
  blue: '#c4e3ff',
  yellow: '#ffed9d',
  transparent: 'repeating-conic-gradient(#e1e6e7 0 25%, white 0 50%) 0 0 / 16px 16px',
};
export type Surface = keyof typeof surfaces;
