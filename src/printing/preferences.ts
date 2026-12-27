import { reactive, watch } from 'vue';
import { defaultThreshold, type Device } from './pipeline';

// Keep print tuning on this browser, never in the shared design or a remote station.
export function usePrintPreferences(device: Device) {
  const key = `carny.print.v1.${device}`;
  const defaults = { density: 10, threshold: defaultThreshold(device), dither: false };
  const settings = reactive({ ...defaults });
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (Number.isInteger(saved.density) && saved.density >= 0 && saved.density <= 15)
      settings.density = saved.density;
    if (Number.isInteger(saved.threshold) && saved.threshold >= 1 && saved.threshold <= 255)
      settings.threshold = saved.threshold;
    settings.dither = saved.dither === true;
  } catch {
    /* Corrupt or unavailable storage: keep defaults. */
  }
  watch(settings, () => {
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* Session-only settings. */
    }
  });
  return { settings, reset: () => Object.assign(settings, defaults) };
}
