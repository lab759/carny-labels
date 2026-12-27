import { h, render } from 'vue';
import { panel } from './split';
import Art from './Art.vue';
import { fill, fields, validate } from '../batch/fields';
import { profiles } from '../printing/pipeline';

// Always use the same SVG proof, without handles, independent of display zoom.
export async function renderJobs(doc, device, rows) {
  const { width: w, height: hgt } = profiles[device];
  const side = panel(w, hgt, doc.split);
  const names = fields(doc.items.map((item) => item.text ?? ''));
  if (names.length && !rows.length) throw Error('Use Batch to supply your template values first.');
  const jobs = names.length ? validate(rows, names) : [{}];
  const result = [];
  for (const row of jobs) {
    const items = doc.items.map((item) =>
      item.text ? { ...item, text: fill(item.text, row) } : item,
    );
    const el = document.createElement('div');
    render(h(Art, { doc: { ...doc, items }, w: side.width, h: side.height, ...side }), el);
    const svg = new XMLSerializer().serializeToString(el.firstElementChild);
    render(null, el);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, hgt);
    ctx.drawImage(image, 0, 0);
    result.push(canvas);
  }
  return result;
}
