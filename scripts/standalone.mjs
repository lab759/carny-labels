// A single-file proof for sandboxed previews. No router history, remote files or SW.
import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
const result = await build({
  plugins: [
    {
      name: 'embedded-preview',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/router/index.ts'))
          return code.replaceAll('createWebHistory', 'createMemoryHistory');
      },
    },
  ],
  build: {
    write: false,
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const { output } = Array.isArray(result) ? result[0] : result;
const css = output.find((item) => item.fileName.endsWith('.css')).source;
const js = output.find((item) => item.isEntry).code.replace(/<\/script/gi, '<\\/script');
await mkdir('dist', { recursive: true });
await writeFile(
  'dist/standalone.html',
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Carny Labels</title><style>${css}</style><div id="app"></div><script type="module">${js}</script>`,
);
