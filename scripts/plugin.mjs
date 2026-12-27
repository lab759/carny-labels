import { cp, mkdir } from 'node:fs/promises';
const out = 'plugins/pi-roam/generated';
await mkdir(out, { recursive: true });
await cp('packages/core', `${out}/core`, {
  recursive: true,
  filter: (file) => !file.endsWith('node_modules') && !file.endsWith('package.json'),
});
