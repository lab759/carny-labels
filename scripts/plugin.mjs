import { cp, mkdir, readFile } from 'node:fs/promises';
const out = 'plugins/pi-roam/generated';
await mkdir(out, { recursive: true });
await cp('packages/core', `${out}/core`, {
  recursive: true,
  filter: (file) => !file.endsWith('node_modules') && !file.endsWith('package.json'),
});
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwind from '@tailwindcss/vite';
import { writeFile } from 'node:fs/promises';
// Compile Vue SFCs and inline async chunks before Pi bundles the web facet.
const result = await build({
  configFile: false,
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'studio-shadow',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('.vue'))
          return code.replaceAll('<Teleport to="body">', '<Teleport to="body" disabled>');
        if (id.endsWith('/assets/main.css'))
          return code
            .replace(':root {', ':host {')
            .replaceAll('@media (', '@container (')
            .replaceAll('dvh', 'cqh')
            .replaceAll('vw', 'cqw');
      },
    },
    vue(),
    tailwind(),
  ],
  build: {
    write: false,
    cssCodeSplit: false,
    lib: { entry: 'src/editor/mount.js', formats: ['es'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const { output } = Array.isArray(result) ? result[0] : result;
const js = output.find((f) => f.isEntry).code;
const css = output.find((f) => f.fileName.endsWith('.css')).source;
const managerCss = await readFile('plugins/pi-roam/manager.css', 'utf8');
await writeFile(
  `${out}/studio.js`,
  js + `\nexport const css=${JSON.stringify(css)}, managerCss=${JSON.stringify(managerCss)};\n`,
);
await writeFile(
  `${out}/studio.d.ts`,
  `export const css:string, managerCss:string, logo:string, mascot:string;
export type Snapshot={source:string;revision:number};
export function proof(source:string):Promise<string>;
export function mountStudio(el:HTMLElement,initial:Snapshot,adapter:{personal:boolean;live:import('./core/live.ts').Relay;write(source:string,revision:number):Promise<number>;status(message:string,failed?:boolean):void},css:string):{receive(value:Snapshot):void;destroy():void};`,
);
await build({
  configFile: false,
  publicDir: false,
  build: {
    outDir: out,
    emptyOutDir: false,
    lib: { entry: 'scripts/matrix.js', formats: ['es'], fileName: () => 'matrix.js' },
  },
});
await writeFile(
  `${out}/matrix.d.ts`,
  `export function matrix(format:string,value:string):{width:number;height:number;black(x:number,y:number):boolean};`,
);
