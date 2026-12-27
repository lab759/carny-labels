# Carny Labels

`carny.labels` adds a **Thermal label** content kind, a Home tile, a workspace library and tools for chat. Tested with Pi Roam 1.12.0. No second AI provider, server account or printer daemon is needed.

## Build and try it

From the **repository root**, using Node 22.12+ (tested with Node 24), pnpm 10 and a Pi Roam CLI on PATH:

```sh
pnpm install --frozen-lockfile
pnpm run plugin
pi-roam plugin check ./plugins/pi-roam
```

The build is required after cloning. It copies the pure TypeScript core and compiles the Vue editor, CSS and barcode libraries into `plugins/pi-roam/generated/` (ignored, not hand-edited). The plugin is a separate install root; it does not depend on sibling paths at runtime. The standalone app still builds with `pnpm build`.

**Isolated test** (doesn't change the running Pi): install Chromium with `pnpm exec playwright install chromium` or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an existing executable. Run `pnpm run test:roam` after building. This starts a disposable loopback Pi, installs a clean copy, checks the Home tile, live editing across tabs, queue and mobile proof, then stops the server. It doesn't call a model or access hardware.

**Activate on your Pi** (owner, running Pi):

```sh
pi-roam plugin install "$PWD/plugins/pi-roam"
```

Review and confirm the local plugin installation. Refresh Home and open **Carny Labels**, or ask in a chat that has access to the plugin's tools. The source is linked to this checkout: after edits run `pnpm run plugin` then `pi-roam apply` (applies all pending plugin changes). Rebuild before switching to a different plugin version. To remove the linked source use `pi-roam plugin remove "$PWD/plugins/pi-roam"` before switching to a branch without it. Pi retains the plugin's data.

## Things to try

- “Use Carny Labels to make a P21 Equipment label with a Network icon, ‘Main Switch’ and ‘192.168.1.1’. Show it beside this chat.”
- “Change the subtitle to 10.0.0.1. Keep my other changes. Show me the monochrome proof.”
- “Duplicate it for PM220. Check for clipping.”
- “Make 12 Numbered boxes labels, 001 to 012. Queue them for review, don't print.”
- “Create a PM220 QR label for https://example.org.”

The gallery says where a new label will be saved. **Home creates in Global**, not in a private session. A chat creation defaults to that session. Existing labels are listed by access, newest first, eight at a time. Viewers see the first proof. Editors can save and queue. **Reuse without batch rows** copies the artwork, including any text and embedded images, into the original place; chat duplication also copies batch rows. Gallery printer preference stays in this browser. The plugin edits one design per thing: switching printers rescales it. The standalone app still keeps independent printer drafts.

In Pi, applying Batch saves its rows with the shared label, unlike standalone mode. Limit: 100 variants, 2 MiB of normalized JSON per thing including embedded PNGs. **Local copies** uses the browser library on the Pi origin; local copies and JSON export are design-only, not an export of shared batch rows or revision history. Export/import JSON to move designs between origins. V1 imports are upgraded to V2 with stable IDs. Avoid saving private copies on shared browsers.

Wait for **Saved** before closing or switching away. Saves are serialized and revision checked. Remote changes replace clean editor state and reset undo history. If a change conflicts with an open dialog or unsaved edits, preserve your work separately before choosing **Discard local edits & reload**. No automatic merging.

## Proof and station workflow

The open writable browser generates and caches a **first-row** PNG via the printer command encoder/decoder at default print settings. Edits invalidate it. If chat gets an empty proof, open the editor, supply missing batch values and wait for **Proof ready**. Proofs are not rendered by the server. Text fitting is an estimate; check the rendered output and test-scan codes, especially after resizing. A fold repeats the design rotated 180°, not two independent faces.

**Queue for print review** marks the current revision in the shared library. On another signed-in device with edit access and a serial-connected printer, open that label, review the actual batch under **Preview & print**, connect and explicitly confirm. Clear the flag after reviewing. Any design change clears it automatically. This is a shared review flag, not a background spooler, acknowledgement of printing or exclusive job lock. Coordinate operators to avoid duplicates. Web Serial needs a supported browser and secure context. No tool sends bytes to hardware.

## Integration details

- `packages/core/` contains the validated design model, stock profiles, templates, batch and layout functions. The standalone app and Pi web view share `src/editor/Studio.vue`, `src/editor/mount.js`, browser rendering and print transport. The React view mounts the compiled Vue app in a shadow root with container-relative breakpoints. No iframe or standalone service worker.
- `plugins/pi-roam/contract.ts` and `plugins/pi-roam/server.ts` declare the kind, roles, reactive state, persistence, revision checks and deletion. `plugins/pi-roam/library.tsx` lists authorized labels using a Pi selection. `plugins/pi-roam/worker.ts` exposes `catalog`, `make`, `read`, `edit`, `duplicate`, `code`, `preflight`, `queue`, `preview` under `carny__labels__label`. List/open through Pi's workspace tools; use `api("carny__labels__label")` in code mode to inspect the schemas.
- `edit` works by id or unique role. Use `add: true` with a new role and text or icon. `replaceCode` takes a stable code layer ID. Positions are center coordinates in dots. `csv` replaces batch values and `fit` shrinks text to estimated width. Read again before retrying stale writes. A returned image from `preview` can be displayed via `image(result.png)`.
- Plugin development tests require Pi Roam's Node version (26.15.1+) and matching SDK. With the generated files in place, run `npm install` in `plugins/pi-roam/` using that runtime, then `npm run check` and `npm test` there. The single-worker tests use the Pi kind server and a scripted model in a real test harness, not a paid provider. Runtime installation and the disposable browser smoke do not require these development dependencies.
