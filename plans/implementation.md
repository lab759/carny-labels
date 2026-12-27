# Carny Labels implementation plan

Local branch `improve-carny-labels` only. No push. Desktop first; mobile usable without printer access. Web Serial for Nelko P21 and PM220 only. No assumptions about Bluetooth transports. Template-led, freeform editing always available.

## 1. Printing foundation — software tested
- [x] Update supported dependencies (`65224ad`)
- [x] Extract printer profiles, bitmap pipeline, virtual printer, status and serial lifecycle
- [x] Automated tests for printer output, errors, edge pixels and rotation
- [ ] Verify on both physical devices (requires hardware)

## 2. Document and editor — SVG preferred
- [x] Shared document, undo/redo, separate printer drafts, local autosave
- [x] Compare Fabric and native SVG on the same document, including text, icons, scaling and rotation
- [x] SVG default after user feedback; keep Fabric switch and shared files

## 3. Responsive workspace — browser tested
- [x] Desktop library, workspace, properties and layers
- [x] Mobile sheets, zoom, touch tools and viewports tested in Chromium
- [x] Printer selection and accurate preview

## 4. Label tools — first pass implemented
- [x] Templates, text formatting, icons, borders, shapes, alignment, snapping
- [x] Images, SVG import, QR and barcode generation
- [x] Saved library, file import/export, multiple copies and print settings

## 5. Advanced — software tested
- [x] Installable offline app
- [x] Template variables, CSV and numbering
- [x] Mobile serial capability check; no new printer models or native bridge in scope

## Release gates
- [x] Frozen install, build, type-check, tests, lint, dependency audit
- [x] Browser checks on desktop and phone widths, both editors, export and print preview
- [x] Pi Roam preview updated (embedded storage/serial may be restricted)
- [ ] User acceptance including physical print samples, mobile touch and offline install

## Checkpoints
- Initial integration: 26 unit tests and 8 Chromium tests passed. Dragging, undo/redo, editing and switching printers worked at desktop and mobile widths. Decoded PNG proof checked visually. Hardware not attached.
- Integrated offline build (`9a33b67`), Nelko pipeline (`3ce611d`), dual editor and tools (`30337aa`), and browser suite (`aa278d1`). The plan reflects the integrated branch, not each intermediate commit.
- Final checks: 26 Vitest tests plus 18 Playwright tests passed (9 each at 1440 × 900 and 390 × 844). Tests include touch/mouse dragging, independent printer drafts, proof updates, local saves, imported rotations and sizes, QR and CSV proofs, and offline reload with barcode insertion. Static build, frozen install, lint and type-check succeeded. pnpm audit: no known vulnerabilities.
- Pi Roam: Carny Labels widget v3, generated with `pnpm standalone`. Embedded storage depends on sandbox permissions; serial is disabled there. Test full browser features separately.

## Decisions and next acceptance run

- SVG is the default interaction mode, not the file format. Both modes use plain label elements in printer dots and the same SVG-to-bitmap pipeline. SVG is the print reference. Saved JSON is versioned; batch inputs stay in memory. No conversion to a physical-mm document or arbitrary stock sizes in this pass.
- Try the coffee and herb templates. Move, resize and rotate an icon, edit the text, switch engines, and compare the handles and the print proof. Report which feels better before removing either engine.
- Desktop first: mobile uses tap/drag, sheets, fit and zoom buttons, and scroll when enlarged. Dedicated pinch zoom and two-finger pan remain follow-ups. Check usability with a real phone and keyboard, not just Chromium emulation.
- Hardware: on each printer, select the matching serial port. Check status and configuration, then a single asymmetric label with marks near all four edges. Compare against the proof for cropping, orientation, mirroring, density and feed. Scan printed QR and barcodes. Only then try copies, sequences, cancellation, out-of-paper and reconnect.
- Check installation from HTTPS on actual target devices. Browser support is capability-detected; no claim of native mobile printer compatibility.

## Resource policy
Run targeted tests during iteration; reserve full browser runs for integration checkpoints. Vitest and Playwright default to one worker each. Run suites sequentially.

## Follow-up — layer order and arranging
- [x] Multi-select via canvas or Layers, select all, drag/nudge together and delete. Layer order: one step or all the way, preserving relative order.
- [x] Align left, horizontal center, right, top, vertical center, bottom. Selection aligns individual objects against the selection bounds. Group to label preserves spacing and moves the whole selection. Dimensions use rotated element boxes, not the ink contour.
- [x] Targeted checks: ordering/geometry unit tests, desktop Shift-click in both renderers, mobile/desktop checkbox selection, alignment, reordering and edit history. Single-worker runs only.

## Follow-up — split labels, rotation and layer management
- [x] Horizontal and vertical split with one live, editable panel. The tinted copy is a half-turn, not a reflection. Configuration persists in JSON, drafts, saved labels, and batch proofs. The guide is editor-only. Exact print symmetry is applied after dithering.
- [x] Rotate view by quarter turns; fit, drag, arrow keys and alignment follow the visible axes. New elements face the viewer. Existing print orientation is unchanged. View angle is session-only.
- [x] Group/ungroup (flat groups), lock/unlock, reorder by grip, and distribute three or more layers by equal gaps. Grouped items move as one unit; ungroup to edit individual contents.
- [x] Targeted checks: six unit tests for split geometry, both profiles, both axes, rotation and distribution; four browser checks across desktop/mobile for split, preview equality, layers and locking (desktop drag). No new hardware results.
- [ ] Print and fold a sample on each stock, checking readability and physical fold location. Check rotated editing on real touch devices.

## Follow-up — one sticker with two faces
- [x] One continuous outline by default, subtle non-printing fold and read-only tint, full stock and editable half dimensions in mm. Choose **Borders → Border placement → Each half** for separate outlines. Placement is saved with the document.
- [x] Targeted desktop and mobile checks confirmed one 284 × 96 proof, correct frame pixels in both modes, no printed guide, and half dimensions on both models. Physical acceptance pending.

## Follow-up — touch selection
- [x] Long-press (450 ms), movement cancellation, optional vibration, persistent Select mode, checkmarks, count, combined bounds and touch actions. Duplicate preserves group structure with new IDs.
- [x] Rectangle selection in editable panel coordinates, including rotated split labels. Touch uses Select mode; ordinary blank-space dragging pans. Locked items and the rotated copy are excluded.
- [x] Focused single-worker Chromium checks: desktop rectangle and both renderer drags, emulated touch long-press, toggling through zero, alignment, duplication, rotation, zoom, drag and split rectangle. Production build and editor lint passed.
- [ ] Check hold delay, haptics, and target sizes on a physical phone.
- [x] Contextual mobile toolbar on a single tap: Edit, Align, Order, Copy and Delete. Blank space restores creation tools. Three targeted mobile tests passed (single tap, long press, CSV workflow).

## Follow-up — focused mobile drawers
- [x] Object-specific Edit title and properties only. Align handles positioning and distribution, Order combines stacking and the layer list, and Layers handles selection, grouping and locking. Desktop keeps the combined sidebar. Five targeted mobile browser checks passed with one worker.

## Icon library
- [x] Categorized 48 icons: Medicine (12), Danger (12), Everyday (24). Existing saved icon identifiers retained. Focused Chromium checks passed at desktop and mobile widths. Icons are illustrative, not certified safety pictograms.

## Decorative frames
- [x] Added Memo, Focus, Clasp, Ticket, Deco and Botanical SVG frames with scalable corner details. Existing numeric border IDs are unchanged. Focused Chromium checks verified six distinct PNG proofs on P21 (desktop SVG) and split PM220 (mobile Fabric).

## Millimeter rulers
- [x] Optional top and left rulers, enabled initially. One-millimeter ticks follow the nominal stock dimensions, zoom, rotation and split position. Display only; not a calibrated physical scale or printer margin measurement. Four targeted browser checks passed, including unchanged PNG output.
