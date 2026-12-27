![CarnyLabels Logo](./src/assets/carnylabels.png)

# Carny Labels

Local-first label designer for **Nelko P21 and PM220** thermal printers. Use a template or a blank label, add text, icons, shapes, borders, images or codes, and inspect the monochrome output before printing. No account or server-side rendering required.

## Pi Roam plugin

To use the same editor inside Pi Roam, see [installation, chat examples and tests](plugins/pi-roam/README.md). Run `pnpm run plugin` from the root to build the plugin, then `pi-roam plugin check ./plugins/pi-roam`. The plugin is optional. Shared labels and batch data live on your Pi; standalone drafts remain browser-local.

## Try it

- Drag to move, use the handles or properties for size and rotation, and double-click text to focus the text field. On small screens tap **Edit**. Icons includes basic shapes; **Insert** accepts PNG, JPG, static SVG (rasterized on import), QR, Code 128, EAN-13 and UPC-A.
- Shift-click objects or tick checkboxes under Layers. Ctrl/Cmd+A selects all. In **Align**, use **Selection** for matching edges or centers, or **Group to label** to position the set without changing spacing. **Layer order** lists the frontmost element first; use Up/Down for one step and Front/Back for the extremes.
- Change the printer to switch between independent drafts: P21 (40 × 14 mm, 284 × 96 dots in editor orientation) and PM220 (30 × 40 mm, 240 × 320 dots). These are the two supported stock presets, not arbitrary paper sizes. Undo/redo also works across templates. Arrow keys move a selection one dot (Shift: five); Delete removes it.
- **My labels** shows saved designs in this browser. On small screens, find it under **⋯ More actions** beside Preview. Search by name or filter by printer. Open a preview to edit it. **Save** (Ctrl/Cmd+S) asks for a name the first time, then updates the current label. Choose **Save ▾ → Save as…** (Ctrl/Cmd+Shift+S) to edit a new copy. The toolbar shows the current name and unsaved changes. Drafts autosave separately in IndexedDB; opening a template or importing a file starts an untitled design.
- **Export JSON** saves the current design. **Back up all** downloads every saved design, including those hidden by filters, but not unsaved drafts. **Restore backup** adds copies without overwriting existing labels. Back up before clearing site data or switching browsers. Embedded previews may only retain work for the session.
- For a run, add `{{id}}` to text or choose **Numbered boxes**. Open **Batch** (on a phone, under **⋯ More actions**), supply a value, sequence or CSV with matching headers. Preview each variant before sending. Batch values are temporary and not saved in the design. Limit: 100 labels including copies.
- **Preview & print** decodes the bitmap commands into a virtual proof. Save the PNG without a printer. Verify readability of small text and codes; the printed result also depends on calibration, stock and density.

## Direct printing

In **Preview & print**, lower **Black threshold** for thinner strokes or raise it for heavier ones. The preview, PNG and sent dots use the same setting. **Density** controls printer heat, not preview pixels. Defaults: P21 threshold 150, PM220 200, density 10. Atkinson dithering uses 128 without replacing your manual threshold. These settings are saved per profile in this browser; **Reset print settings** restores the defaults. Copies always start at one.

For P21, try at least 14 dots for regular text and 16 for bold. Smaller text triggers a hint, not a print restriction.

Use the full app on HTTPS or localhost in a desktop browser with Web Serial, e.g. Chrome or Edge. Pair the printer first. Open **Printer settings** in the toolbar or **Preview & print**, select **Connect printer**, and choose the printer’s outgoing Bluetooth serial port. The connection (115200 baud) survives closing the dialog; disconnect explicitly or close the last editor. Use **Refresh stock** after changing rolls. Diagnostics includes the raw replies.

The app matches gapped stock dimensions to the two supported profiles, not to a unique model identifier. Starting a blank label follows detected stock; existing artwork is not silently resized. Switch drafts in the standalone app or explicitly adapt in Pi Roam. Stock preview colour (including the manual override) affects only the editor, never the printed dots. Test **one** label before a batch. If a batch stops, inspect the output before retrying. PM220 hardware acceptance is pending.

The hosted build includes an offline cache after a successful first load on a secure origin. Install using the browser's install action where supported. The single-file embedded preview does not install a service worker or connect to serial devices in an iframe.

## Development

Use Node 22.12+ (tested with Node 24) and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev                              # /carny-labels/
pnpm lint
pnpm test                             # Vitest
pnpm build                            # vue-tsc + production build
pnpm exec playwright install chromium
pnpm test:e2e                         # serves the production build on port 4188
pnpm standalone                        # optional dist/standalone.html, after build
```

See [the implementation plan](plans/implementation.md) for milestones and outstanding acceptance checks. The production build targets GitHub Pages at `/carny-labels/`.

## Fold-over labels and arranging

Choose **Horizontal** or **Vertical** next to the printer to split the label. Edit the white half: the tinted half repeats it rotated 180° around the label center. The tint and dashed fold line never print. This is one sticker. Borders → Border placement defaults to Whole sticker; choose Each half for two outlines. The caption shows the full stock and editable half in millimeters. Turning split on resizes the layout, so check the new type size and scan any codes before running a batch.

**Rotate view** beside the zoom controls turns the workspace 90° without changing output orientation. New items face you. For an existing element, change its Angle to rotate it on the print itself.

Use the layer grips to change stacking order, and the padlock to keep a layer out of selection. **Group** combines selected layers for positioning; **Ungroup** restores access to individual objects. Choose three or more layers to distribute equal horizontal or vertical gaps.

## Touch selection

Hold an object for 450 ms or tap **Select** beside the zoom controls. Tap objects to toggle them, or drag across empty label space to add everything the rectangle touches. Drag a selected object to move the selection together. The phone toolbar offers Group/Ungroup, Align, Order, Copy and Delete. Copy duplicates the selection on the label, not to the system clipboard. Done returns to regular editing with the selection intact; tapping blank space clears it. Outside Select mode, drag empty label space to pan a zoomed label. On desktop, drag a rectangle without entering Select mode, or Shift-drag to add to your selection.
