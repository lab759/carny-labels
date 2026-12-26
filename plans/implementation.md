# Carny Labels implementation plan

Local branch `improve-carny-labels` only. No push. Desktop first; mobile usable without printer access. Web Serial for Nelko P21 and PM220 only. No assumptions about Bluetooth transports. Template-led, freeform editing always available.

## 1. Printing foundation — software tested
- [x] Update supported dependencies (`65224ad`)
- [x] Extract printer profiles, bitmap pipeline, virtual printer, status and serial lifecycle
- [x] Automated tests for printer output, errors, edge pixels and rotation
- [ ] Verify on both physical devices (requires hardware)

## 2. Document and editor — in progress
- [ ] Shared document, undo/redo, separate printer drafts, local autosave
- [ ] Compare Fabric and native SVG on the same document, including text, icons, scaling and rotation
- [ ] Decide default after user testing; avoid locking saved labels to either renderer

## 3. Responsive workspace — in progress
- [x] Desktop library, workspace, properties and layers
- [x] Mobile sheets, zoom, touch tools and viewports tested in Chromium
- [x] Printer selection and accurate preview

## 4. Label tools — in progress
- [ ] Templates, text formatting, icons, borders, shapes, alignment, snapping
- [ ] Images, SVG import, QR and barcode generation
- [ ] Saved library, file import/export, multiple copies and print settings

## 5. Advanced — in progress
- [ ] Installable offline app
- [ ] Template variables, CSV and numbering
- [ ] Mobile serial capability check; no new printer models or native bridge in scope

## Release gates
- [ ] Frozen install, build, type-check, tests, lint, dependency audit
- [ ] Browser checks on desktop and phone widths, both editors, export and print preview
- [ ] Pi Roam preview updated (embedded storage/serial may be restricted)
- [ ] User acceptance including physical print samples, mobile touch and offline install

## Checkpoints
- Initial integration: 26 unit tests and 8 Chromium tests passed. Dragging, undo/redo, editing and switching printers worked at desktop and mobile widths. Decoded PNG proof checked visually. Hardware not attached.
