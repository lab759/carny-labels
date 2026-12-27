import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import vueDevTools from 'vite-plugin-vue-devtools';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  plugins: [
    vue(),
    command === 'serve' && !isPreview && vueDevTools(),
    tailwindcss(),
    offlineShell(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  base: '/carny-labels/',
}));

function offlineShell(): Plugin {
  return {
    name: 'carny-offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(`public/${file}`));
      for (const file of Object.keys(bundle).sort()) {
        const output = bundle[file];
        if (!output || file.endsWith('.map')) continue;
        files.push(file);
        hash.update(file).update(output.type === 'chunk' ? output.code : output.source);
      }
      if (!files.includes('index.html')) this.error('Missing offline entry point');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const scope = self.registration.scope;
const prefix = 'carny-labels:' + scope + ':';
const version = prefix + '${hash.digest('hex')}';
const urls = ${JSON.stringify(files)}.map(path => new URL(path, scope).href);

// Install atomically; let existing tabs finish with their own version.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') url.search = '';
  const key = url.href === scope ? scope + 'index.html' : url.href;
  if (!urls.includes(key)) return;
  event.respondWith(caches.open(version).then(async cache =>
    (await cache.match(key)) || fetch(request)
  ));
});
`,
      });
    },
  };
}
