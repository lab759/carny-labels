export { default as mascot } from '../assets/carny-mascot.png';
export { default as logo } from '../assets/carnylabels.png';
import { createApp } from 'vue';
import Studio from './Studio.vue';
import { parseLabel } from '../../packages/core/document';
import { renderJobs } from './raster';
import { encodeJob, decodeJob } from '../printing/pipeline';
import '../assets/main.css';

// A proof comes from the same printer bytes as Preview & print. Never connects to hardware.
export async function proof(source) {
  const { device, doc, rows } = parseLabel(JSON.parse(source));
  const [canvas] = await renderJobs(doc, device, rows?.slice(0, 1) ?? []);
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const job = encodeJob(device, ctx.getImageData(0, 0, width, height), {
    split: doc.split,
  });
  ctx.putImageData(new ImageData(decodeJob(job).data, width, height), 0, 0);
  return canvas.toDataURL().split(',')[1];
}

// One writer in flight. Coalesce newer local commits; never rebase them onto a remote edit.
export function mountStudio(container, initial, adapter, css) {
  const root = container.shadowRoot ?? container.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];
  const mount = document.createElement('div');
  root.replaceChildren(mount);
  let revision = initial.revision,
    latest = initial,
    savedSource = initial.source,
    pending,
    sending = false,
    blocked = false,
    disposed = false;
  function fail(message) {
    blocked = true;
    adapter.status(message, true);
  }
  function receive(remote) {
    latest = remote;
    if (sending || blocked || remote.revision <= revision) return;
    // A personal rename advances the revision without changing the artwork.
    // Don't reset selection, history or in-progress edits for metadata updates.
    if (remote.source === savedSource) {
      revision = remote.revision;
      return;
    }
    if (vm.dirty())
      return fail('Remote change during editing. Export local changes before reloading.');
    revision = remote.revision;
    savedSource = remote.source;
    vm.applyRemote(remote.source);
    adapter.status('Saved');
  }
  async function save(source) {
    pending = source;
    if (sending || blocked) return;
    sending = true;
    adapter.status('Saving…');
    try {
      while (pending && !disposed) {
        const next = pending;
        pending = undefined;
        revision = await adapter.write(next, revision);
        savedSource = next;
      }
      if (!disposed) adapter.status('Saved');
    } catch (e) {
      if (!disposed) fail(e.message);
    } finally {
      sending = false;
      if (!disposed) receive(latest);
    }
  }
  const app = createApp(Studio, {
    host: { source: initial.source, save, fail, live: adapter.live, personal: adapter.personal },
  });
  const vm = app.mount(mount);
  return {
    receive,
    destroy() {
      disposed = true;
      app.unmount();
      root.replaceChildren();
    },
  };
}
