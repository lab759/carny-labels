import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
const textInput = (page: Page) => page.getByRole('textbox', { name: 'Text', exact: true });

async function openAction(page: Page, name: 'My labels' | 'Batch') {
  if (page.viewportSize()!.width <= 700) await button(page, 'More actions').click();
  await button(page, name).click();
}

async function selectLayer(page: Page, name: string) {
  const layers = page.locator('.layers');
  if (!(await layers.isVisible())) {
    if (!(await button(page, 'Layers').isVisible()))
      await page.locator('.workspace').tap({ position: { x: 10, y: 10 } });
    await button(page, 'Layers').click();
  }
  await layers.getByRole('button', { name, exact: true }).click();
  await expect(textInput(page)).toHaveValue(name);
}

async function rename(page: Page, from: string, to: string) {
  await selectLayer(page, from);
  await textInput(page).fill(to);
  await textInput(page).press('Enter');
  await expect(page.locator('.layers')).toContainText(to);
}

async function checkFit(page: Page, width: number, height: number) {
  const art = page.locator('.stage > svg');
  await expect(art).toHaveAttribute('viewBox', `0 0 ${width} ${height}`);
  await expect(art).toBeInViewport({ ratio: 0.99 });
  const viewport = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewport.width,
  );
  const box = (await art.boundingBox())!;
  expect(box.width).toBeGreaterThan(150);
  expect(box.width / box.height).toBeCloseTo(width / height, 1);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.stage .hits')).toBeVisible();
});

test('layer edits survive undo and redo', async ({ page }) => {
  await rename(page, 'House Blend', 'Espresso');
  const art = page.locator('.stage svg.art');
  await expect(art).toContainText('Espresso');
  await button(page, 'Undo').click();
  await expect(art).toContainText('House Blend');
  await button(page, 'Redo').click();
  await expect(art).toContainText('Espresso');
  await rename(page, 'Espresso', 'Dark roast');
  await selectLayer(page, 'Dark roast');
});

test('printer designs are independent and fit the viewport', async ({ page }) => {
  const printer = page.getByLabel('Printer', { exact: true });
  await checkFit(page, 284, 96);
  await rename(page, 'House Blend', 'Mocha');
  await printer.selectOption('PM220');
  await checkFit(page, 240, 320);
  await rename(page, 'Sweet Basil', 'Mint');
  await printer.selectOption('P21');
  await checkFit(page, 284, 96);
  await expect(page.locator('.layers')).toContainText('Mocha');
  await printer.selectOption('PM220');
  await selectLayer(page, 'Mint');
});

async function dragRight(page: Page, mobile: boolean) {
  const box = (await page.locator('.stage').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const distance = box.width / 8;
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (distance * i) / 8, y }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 8 });
    await page.mouse.up();
  }
}

test(`SVG drag updates the layer position`, async ({ page, isMobile }) => {
  await button(page, isMobile ? 'Text' : 'Add text').click();
  await textInput(page).fill('Drag me');
  await textInput(page).press('Enter');
  await expect(page.locator('.stage .selected')).toBeVisible();
  await dragRight(page, !!isMobile);
  await expect(page.locator('.multi-bar')).toHaveCount(0);
  await selectLayer(page, 'Drag me');
  const center = page.getByRole('spinbutton', { name: 'Center X' });
  // One eighth of the 284-dot label is 35.5 dots, independent of display zoom.
  await expect
    .poll(async () => Math.abs(Number(await center.inputValue()) - 177.5))
    .toBeLessThan(2);
});

async function preview(page: Page) {
  await page.locator('header .primary').click();
  const proof = page.getByAltText('Decoded monochrome print preview');
  await expect(proof).toBeVisible();
  return proof;
}

test('autosave, saved label and decoded proof reflect edits', async ({ page }) => {
  const before = await (await preview(page)).getAttribute('src');
  await button(page, 'Close').click();
  await rename(page, 'House Blend', 'Espresso');
  await expect(page.locator('.foot')).toContainText('Saved locally');
  await page.reload();
  await expect(page.locator('.layers')).toContainText('Espresso');
  await openAction(page, 'My labels');
  await page.getByLabel('Label name').fill('Coffee test');
  await button(page, 'Save a copy').click();
  await expect(page.locator('dialog li')).toContainText('Coffee test');
  await button(page, 'Close').click();
  await rename(page, 'Espresso', 'Decaf');
  await openAction(page, 'My labels');
  await page.locator('dialog .open').click();
  await expect(page.locator('.layers')).toContainText('Espresso');
  const proof = await preview(page);
  expect(await proof.getAttribute('src')).not.toBe(before);
  await expect(proof).toHaveJSProperty('naturalWidth', 284);
});

test('a QR code can be added and previewed repeatedly', async ({ page }) => {
  await page.getByTitle('Images, QR codes and barcodes').click();
  await button(page, 'QR code').click();
  await page.locator('textarea').fill('Coffee');
  await page.locator('dialog footer .primary').click();
  await expect(page.locator('.layers')).toContainText('QR code');
  const before = await (await preview(page)).getAttribute('src');
  await button(page, 'Close').click();
  await expect(page.locator('.stage image')).toBeVisible();
  const proof = await preview(page);
  expect(await proof.getAttribute('src')).toEqual(before);
});

test('CSV fields produce distinct print proofs', async ({ page }) => {
  await rename(page, 'House Blend', '{{roast}}');
  await openAction(page, 'Batch');
  await button(page, 'CSV').click();
  await page.getByLabel('CSV data').fill('roast\nDark\nLight');
  await button(page, 'Apply 2 labels').click();
  const proof = await preview(page);
  const first = await proof.getAttribute('src');
  await button(page, 'Next label').click();
  await expect(proof).not.toHaveAttribute('src', first!);
});

test('exported JSON restores rotated, resized items and the exact proof', async ({
  page,
  isMobile,
}) => {
  await selectLayer(page, 'House Blend');
  for (const [name, value] of [
    ['Size', '18'],
    ['Angle °', '12'],
  ]) {
    const field = page.getByRole('spinbutton', { name });
    await field.fill(value);
    await field.blur();
  }
  if (isMobile) await page.getByTitle('Done').click();
  const proof = await (await preview(page)).getAttribute('src');
  await button(page, 'Close').click();
  await openAction(page, 'My labels');
  const download = page.waitForEvent('download');
  await button(page, 'Export JSON').click();
  const file = await (await download).path();
  await button(page, 'Close').click();
  await rename(page, 'House Blend', 'Changed');
  await openAction(page, 'My labels');
  await page.locator('dialog input[type=file]').setInputFiles(file);
  await expect(page.locator('.layers')).toContainText('House Blend');
  expect(await (await preview(page)).getAttribute('src')).toEqual(proof);
});

test('the installed shell and lazy insert panel load offline', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.stage .hits')).toBeVisible();
  await page.getByTitle('Images, QR codes and barcodes').click();
  await button(page, 'Barcode').click();
  await page.getByPlaceholder('Enter a value').fill('COFFEE');
  await page.locator('dialog footer .primary').click();
  await expect(page.locator('.layers')).toContainText('Barcode');
});

async function switchDrawer(page: Page, action: string) {
  await page.locator('.props').getByTitle('Done').click();
  await page.locator('.selection-dock').getByRole('button', { name: action, exact: true }).click();
}

test('arrange multiple layers and move the selection together', async ({ page, isMobile }) => {
  if (isMobile) await button(page, 'Layers').click();
  await page.getByLabel('Select layer 1').check();
  await page.getByLabel('Select layer 2').check();
  if (isMobile) await switchDrawer(page, 'Align');
  await button(page, 'Align top').click();
  const selected = page.locator('.hit.selected');
  await expect(selected).toHaveCount(2);
  const [a, b] = await selected.evaluateAll((nodes) =>
    nodes.map((el) => el.getBoundingClientRect().top),
  );
  expect(Math.abs(a - b)).toBeLessThan(1);
  if (isMobile) await switchDrawer(page, 'Order');
  await button(page, 'Move up').click();
  await expect(page.locator('.layer-entry').first()).toContainText('House Blend');
  await button(page, 'Send to back').click();
  await expect(page.locator('.layer-entry').last()).toContainText('Coffee');
  if (isMobile) await switchDrawer(page, 'Align');
  await page.getByLabel('Align to', { exact: true }).selectOption('label');
  await button(page, 'Center vertically').click();
  const bounds = await selected.evaluateAll((nodes) =>
    nodes.map((el) => el.getBoundingClientRect().toJSON()),
  );
  const art = (await page.locator('.stage').boundingBox())!;
  expect(
    Math.abs(
      (Math.min(...bounds.map((r) => r.top)) + Math.max(...bounds.map((r) => r.bottom))) / 2 -
        (art.y + art.height / 2),
    ),
  ).toBeLessThan(1);
  if (isMobile) await switchDrawer(page, 'Order');
  await button(page, 'Select all').click();
  await expect(selected).toHaveCount(3);
  await button(page, 'Clear').click();
  await expect(selected).toHaveCount(0);
});

test('shift-click selects objects on the SVG canvas', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop keyboard shortcut');
  const stage = page.locator('.stage');
  const box = (await stage.boundingBox())!;
  await stage.click({ position: { x: (box.width * 47) / 284, y: box.height / 2 } });
  await stage.click({
    position: { x: (box.width * 174) / 284, y: (box.height * 39) / 96 },
    modifiers: ['Shift'],
  });
  await expect(page.locator('.layer-entry.chosen')).toHaveCount(2);
  await page.keyboard.press('Escape');
});

test('split copies are linked and rotate view does not change the PNG', async ({ page }) => {
  const split = page.getByLabel('Split mode');
  await split.selectOption('horizontal');
  await expect(page.locator('.stage > svg')).toHaveAttribute('viewBox', '0 0 284 48');
  await rename(page, 'House Blend', 'FOLD');
  await expect(page.locator('.linked')).toContainText('FOLD');
  const proof = await preview(page);
  const before = await proof.getAttribute('src');
  expect(
    await proof.evaluate((img: HTMLImageElement) => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== pixels[pixels.length - i - 4]) return false;
        if (!pixels[i]) ink++;
      }
      return ink > 200;
    }),
  ).toBe(true);
  await button(page, 'Close').click();
  await button(page, 'Rotate view').click();
  await expect(split).toHaveValue('vertical');
  await expect(page.locator('.paper')).toBeInViewport({ ratio: 0.99 });
  expect(await (await preview(page)).getAttribute('src')).toEqual(before);
  await button(page, 'Close').click();
  await split.selectOption('horizontal');
  await expect(page.locator('.stage > svg')).toHaveAttribute('viewBox', '0 0 142 96');
  await split.selectOption('');
  await expect(page.locator('.linked')).toHaveCount(0);
});

test('layer grouping, locking, spacing and drag reorder', async ({ page, isMobile }) => {
  if (isMobile) await button(page, 'Layers').click();
  await button(page, 'Select all').click();
  if (isMobile) await switchDrawer(page, 'Align');
  await page.getByTitle('Distribute horizontally').click();
  if (isMobile) {
    await switchDrawer(page, 'Group');
    await expect(page.locator('.layer-entry')).toHaveCount(1);
    await button(page, 'Ungroup').click();
    await button(page, 'Order').click();
  } else {
    await button(page, 'Group (3)').click();
    await expect(page.locator('.layer-entry')).toHaveCount(1);
    await button(page, 'Ungroup (3)').click();
  }
  await button(page, 'Clear').click();
  await button(page, 'Lock Coffee').click();
  await button(page, 'Select all').click();
  await expect(page.locator('.layer-entry.chosen')).toHaveCount(2);
  await button(page, 'Clear').click();
  await button(page, 'Unlock Coffee').click();
  if (!isMobile) {
    await page.locator('.grip').last().dragTo(page.locator('.layer-entry').first());
    await expect(page.locator('.layer-entry').first()).toContainText('Coffee');
  }
});

test('one sticker: whole outline or individual half borders', async ({ page, isMobile }) => {
  await page.getByLabel('Split mode').selectOption('vertical');
  await expect(page.locator('.size')).toContainText('20 × 14 mm');
  async function borderPixel() {
    const proof = await preview(page);
    const sample = await proof.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return [
        canvas.width,
        canvas.height,
        ...[5, 137, 142].map((x) => ctx.getImageData(x, 48, 1, 1).data[0]),
      ];
    });
    await button(page, 'Close').click();
    return sample;
  }
  expect(await borderPixel()).toEqual([284, 96, 0, 255, 255]);
  await button(page, 'Borders').click();
  await page.getByLabel('Border placement').selectOption('each');
  if (isMobile) await page.getByTitle('Close', { exact: true }).click();
  expect(await borderPixel()).toEqual([284, 96, 0, 0, 255]);
  await page.getByLabel('Printer', { exact: true }).selectOption('PM220');
  await page.getByLabel('Split mode').selectOption('horizontal');
  await expect(page.locator('.size')).toContainText('30 × 20 mm');
});

test('mobile long press, tap toggles, action sheet and duplicate', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch only');
  const cdp = await page.context().newCDPSession(page);
  const hits = page.locator('.hit');
  const coffee = (await hits.first().boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: coffee.x + coffee.width / 2, y: coffee.y + coffee.height / 2 }],
  });
  const bar = page.locator('.multi-bar');
  await expect(bar).toContainText('1 selected');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await hits.first().tap();
  await expect(bar).toContainText('0 selected');
  await hits.nth(1).tap();
  await hits.first().tap();
  await expect(bar).toContainText('2 selected');
  await expect(page.locator('.selection-bounds')).toBeVisible();
  await button(page, 'Align').tap();
  await button(page, 'Align top').tap();
  await page.locator('.multi-sheet').getByText('Done').tap();
  await button(page, 'Copy').tap();
  await expect(hits).toHaveCount(5);
  await expect(bar).toContainText('2 selected');
  await button(page, 'Rotate view').tap();
  await button(page, 'Zoom in').tap();
  await expect(page.locator('.hit.selected')).toHaveCount(2);
  await button(page, 'Delete').tap();
  await expect(hits).toHaveCount(3);
});

test('rectangle selection works on rotated split label', async ({ page, isMobile }) => {
  await page.getByLabel('Split mode').selectOption('vertical');
  await button(page, 'Rotate view').click();
  if (isMobile) await button(page, 'Select').tap();
  const box = (await page.locator('.stage').boundingBox())!;
  const start = { x: box.x + 2, y: box.y + 2 },
    finish = { x: box.x + box.width - 2, y: box.y + box.height - 2 };
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finish] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(finish.x, finish.y, { steps: 5 });
    await page.mouse.up();
  }
  await expect(page.locator('.hit.selected')).toHaveCount(3);
  if (isMobile) {
    const copy = (await page.locator('.linked').boundingBox())!;
    await page.touchscreen.tap(copy.x + copy.width / 2, copy.y + copy.height / 2);
    await expect(page.locator('.hit.selected')).toHaveCount(3);
    await button(page, 'Done').tap();
    await expect(page.locator('.multi-bar')).toHaveCount(0);
  }
});

test('single tap shows contextual actions without enabling multi-select', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch toolbar');
  const hits = page.locator('.hit');
  await hits.nth(1).tap();
  await expect(page.locator('.selection-dock button')).toHaveText([
    'Edit',
    'Align',
    'Order',
    'Copy',
    'Delete',
  ]);
  await expect(page.locator('.multi-bar')).toHaveCount(0);
  await button(page, 'Edit').tap();
  const drawer = page.locator('.props');
  await expect(drawer.getByRole('heading', { name: 'Edit text' })).toBeVisible();
  await expect(
    drawer.locator('.arrange,.layers:visible,[title=Delete],[title=Duplicate]'),
  ).toHaveCount(0);
  await expect(textInput(page)).toHaveValue('House Blend');
  await page.getByTitle('Done').tap();
  await button(page, 'Copy').tap();
  await expect(hits).toHaveCount(4);
  await button(page, 'Delete').tap();
  await expect(hits).toHaveCount(3);
  await expect(button(page, 'Templates')).toBeVisible();
  await hits.first().tap();
  await hits.nth(1).tap();
  await expect(page.locator('.hit.selected')).toHaveCount(1);
  await page.locator('.workspace').tap({ position: { x: 10, y: 10 } });
  await expect(button(page, 'Templates')).toBeVisible();
});

test('medicine and danger icons are available in SVG', async ({ page, isMobile }) => {
  for (const name of ['Pill bottle', 'Biohazard']) {
    await button(page, 'Icons').click();
    await page.locator('.icons').getByRole('button', { name, exact: true }).click();
    await expect(page.locator('.layers')).toContainText(name);
    if (isMobile) await page.locator('.workspace').tap({ position: { x: 10, y: 10 } });
  }
  await expect(page.locator('.stage svg.lucide-biohazard')).toBeVisible();
  await preview(page);
});

test('decorative borders produce distinct printable frames', async ({ page, isMobile }) => {
  if (isMobile) {
    await page.getByLabel('Printer', { exact: true }).selectOption('PM220');
    await page.getByLabel('Split mode').selectOption('horizontal');
  }
  const proofs = new Set();
  for (const name of ['Memo', 'Focus', 'Clasp', 'Ticket', 'Deco', 'Botanical']) {
    if (isMobile || name === 'Memo') await button(page, 'Borders').click();
    await button(page, name).click();
    const proof = await preview(page);
    await expect(proof).toHaveJSProperty('naturalWidth', isMobile ? 240 : 284);
    proofs.add(await proof.getAttribute('src'));
    await button(page, 'Close').click();
  }
  expect(proofs.size).toBe(6);
});

test('millimeter rulers follow stock, fold, zoom and view without printing', async ({ page }) => {
  const ruler = page.locator('.rulers');
  await expect(ruler).toHaveAttribute('aria-label', 'Millimeter rulers: 40 × 14 mm');
  const size = (await ruler.boundingBox())!.width;
  await button(page, 'Zoom in').click();
  await expect.poll(async () => (await ruler.boundingBox())!.width).toBeGreaterThan(size);
  await page.getByLabel('Split mode').selectOption('vertical');
  await expect(ruler.locator('.marker')).toHaveText('20');
  await button(page, 'Rotate view').click();
  await expect(ruler).toHaveAttribute('aria-label', 'Millimeter rulers: 14 × 40 mm');
  await expect(ruler.locator('.marker')).toHaveText('20');
  await page.getByLabel('Printer', { exact: true }).selectOption('PM220');
  await expect(ruler).toHaveAttribute('aria-label', 'Millimeter rulers: 40 × 30 mm');
  const png = await (await preview(page)).getAttribute('src');
  await button(page, 'Close').click();
  await button(page, 'Millimeter rulers').click();
  await expect(ruler).toHaveCount(0);
  expect(await (await preview(page)).getAttribute('src')).toEqual(png);
});

test('stock colour changes the editor but never the printer proof', async ({ page }) => {
  await expect(page.locator('.printer-launch svg')).toBeVisible();
  const before = await (await preview(page)).getAttribute('src');
  await button(page, 'Close').click();
  await button(page, 'Printer settings').click();
  await page.getByLabel('Stock preview').selectOption('pink');
  await button(page, 'Close settings').click();
  await expect(page.locator('.sheet-view')).toHaveCSS('background-color', 'rgb(255, 209, 213)');
  expect(await (await preview(page)).getAttribute('src')).toEqual(before);
});

test('threshold changes decoded dots and print tuning stays local per profile', async ({
  page,
}) => {
  const proof = await preview(page);
  const slider = (name: string) => page.getByRole('slider', { name });
  const threshold = slider('Black threshold');
  const density = slider('Density');
  await expect(threshold).toHaveValue('150');
  const before = await proof.getAttribute('src');
  await threshold.press('End');
  await expect(proof).not.toHaveAttribute('src', before!);
  await density.press('ArrowLeft');
  await page.getByLabel('Atkinson dithering').check();
  await expect(threshold).toBeDisabled();
  await button(page, 'Close').click();
  const printer = page.getByLabel('Printer', { exact: true });
  await printer.selectOption('PM220');
  await preview(page);
  await expect(threshold).toHaveValue('200');
  await expect(density).toHaveValue('10');
  await button(page, 'Close').click();
  await printer.selectOption('P21');
  await preview(page);
  await expect(density).toHaveValue('9');
  await expect(threshold).toBeDisabled();
  await page.getByLabel('Atkinson dithering').uncheck();
  await expect(threshold).toHaveValue('255');
  await button(page, 'Reset print settings').click();
  await expect(threshold).toHaveValue('150');
  await expect(density).toHaveValue('10');
});

test('primitive outlines resize independently and switch to filled', async ({ page, isMobile }) => {
  await button(page, 'Shapes').click();
  await button(page, 'Outline triangle').click();
  const shape = page.locator('.stage svg.art g:has(> polygon)').last();
  await expect(shape).toHaveAttribute('fill', 'none');
  if (isMobile) await button(page, 'Edit').click();
  for (const [name, value] of [
    ['Width', '60'],
    ['Height', '32'],
    ['Stroke width', '4'],
  ] as const) {
    const field = page.getByRole('spinbutton', { name, exact: true });
    await field.fill(value);
    await field.blur();
  }
  await expect(shape.locator('polygon')).toHaveAttribute('points', '0,-14 28,14 -28,14');
  await button(page, 'Filled').click();
  await expect(shape).toHaveAttribute('fill', 'black');
  if (isMobile) await button(page, 'Done').click();
  await button(page, 'Undo').click();
  await expect(shape).toHaveAttribute('stroke-width', '4');
});

async function dragHandle(page: Page, touch: boolean, selector: string, dx: number, dy: number) {
  const box = (await page.locator(selector).boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const finish = { x: start.x + dx, y: start.y + dy };
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [finish] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(finish.x, finish.y, { steps: 5 });
    await page.mouse.up();
  }
}

test('drag a rectangle corner horizontally without changing height', async ({ page, isMobile }) => {
  await button(page, 'Shapes').click();
  await button(page, 'Outline rectangle').click();
  const box = page.locator('.hit.selected');
  const before = (await box.boundingBox())!;
  await dragHandle(page, isMobile, '.hit.selected span:nth-child(3)', 48, 0);
  await expect.poll(async () => (await box.boundingBox())!.width).toBeCloseTo(before.width + 48, 0);
  const after = (await box.boundingBox())!;
  expect(after.height).toBeCloseTo(before.height, 0);
  expect(after.x).toBeCloseTo(before.x, 0);
});

test('drag either line endpoint without changing stroke width', async ({ page, isMobile }) => {
  await button(page, 'Shapes').click();
  await button(page, 'Line').click();
  const line = page.locator('.hit.selected');
  const h = await line.evaluate((el) => el.clientHeight);
  for (const [end, fixed] of [
    [2, 1],
    [1, 2],
  ]) {
    const anchor = line.locator(`.endpoint:nth-child(${fixed})`);
    const before = (await anchor.boundingBox())!;
    await dragHandle(
      page,
      isMobile,
      `.hit.selected .endpoint:nth-child(${end})`,
      end === 2 ? 30 : -30,
      24,
    );
    const after = (await anchor.boundingBox())!;
    // A rotated circle's CSS bounding box grows, so compare its center.
    expect(
      Math.hypot(
        after.x + after.width / 2 - before.x - before.width / 2,
        after.y + after.height / 2 - before.y - before.height / 2,
      ),
    ).toBeLessThan(0.5);
    expect(await line.evaluate((el) => el.clientHeight)).toBe(h);
  }
  if (isMobile) await button(page, 'Edit').click();
  await expect(page.getByLabel('Line width')).toHaveValue('2');
  await expect(button(page, 'Flat ends')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Rounded ends').click();
  await expect(page.locator('.stage svg.art rect').last()).toHaveAttribute('rx', '1');
  expect(Number(await page.getByLabel('Length', { exact: true }).inputValue())).toBeGreaterThan(44);
});

test('locked shape proportions and corner styles', async ({ page, isMobile }) => {
  await button(page, 'Shapes').click();
  await button(page, 'Outline rectangle').click();
  if (isMobile) await button(page, 'Edit').click();
  const lock = button(page, 'Lock aspect ratio');
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Rounded corners').click();
  const shape = page.locator('.stage svg.art g[stroke="black"]').last();
  await expect(shape.locator('rect')).toHaveAttribute('rx', /[1-9]/);
  await button(page, 'Beveled corners').click();
  await expect(button(page, 'Beveled corners')).toHaveAttribute('aria-pressed', 'true');
  await expect(shape.locator('path')).toBeVisible();
  const height = page.getByRole('spinbutton', { name: 'Height', exact: true });
  await height.fill('30');
  await height.blur();
  await expect(page.getByRole('spinbutton', { name: 'Width', exact: true })).toHaveValue('48');
  if (isMobile) await button(page, 'Done').click();
  else {
    await lock.click();
    await page.keyboard.down('Shift');
  }
  const before = (await page.locator('.hit.selected').boundingBox())!;
  await dragHandle(page, isMobile, '.hit.selected span:nth-child(3)', 48, 0);
  if (!isMobile) await page.keyboard.up('Shift');
  const after = (await page.locator('.hit.selected').boundingBox())!;
  expect(after.width).toBeGreaterThan(before.width + 20);
  expect((after.width - 6) / (after.height - 6)).toBeCloseTo(1.6, 2);
});

test('manage local designs and restore a filtered library without overwriting', async ({
  page,
}) => {
  await openAction(page, 'My labels');
  await page.getByLabel('Label name').fill('Coffee');
  await button(page, 'Save a copy').click();
  const cards = page.locator('dialog li');
  await expect(cards.locator('.proof svg').first()).toBeVisible();
  await button(page, 'Duplicate Coffee').click();
  page.once('dialog', (dialog) => dialog.accept('Tea'));
  await button(page, 'Rename Coffee (copy)').click();
  await expect(cards.first()).toContainText('Tea');
  await page.getByLabel('Filter by printer').selectOption('PM220');
  await expect(cards).toHaveCount(0);
  await page.getByLabel('Filter by printer').selectOption('P21');
  await page.getByLabel('Search labels').fill('tea');
  await expect(cards).toHaveCount(1);
  const download = page.waitForEvent('download');
  await button(page, 'Back up all').click();
  const file = await (await download).path();
  await page.getByLabel('Search labels').fill('Coffee');
  await cards.locator('.open').click();
  await rename(page, 'House Blend', 'Decaf');
  await button(page, 'Save').click();
  await expect(page.locator('.design-title small')).toHaveText('Saved');
  await openAction(page, 'My labels');
  await expect(cards.last().locator('.proof')).toContainText('Decaf');
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, 'Delete Tea').click();
  await expect(cards).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Restore backup').click();
  await (await chooser).setFiles(file);
  await expect(cards).toHaveCount(3);
  await expect(cards.last().locator('.proof')).toContainText('Decaf');
  await expect(cards.nth(1).locator('.proof')).toContainText('House Blend');
});

test('toolbar saves, tracks the draft after reload and forks on Save as', async ({ page }) => {
  const title = page.locator('.design-title');
  await button(page, 'Save').click();
  await page.getByLabel('Label name').fill('Coffee');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(title).toHaveText('CoffeeSaved');
  await rename(page, 'House Blend', 'Decaf');
  await expect(title).toContainText('Unsaved changes');
  await page.keyboard.press('Control+s');
  await expect(title).toHaveText('CoffeeSaved');
  await page.reload();
  await expect(title).toHaveText('CoffeeSaved');
  await button(page, 'Save options').click();
  await button(page, 'Save as…').click();
  await page.getByLabel('Label name').fill('Second');
  await button(page, 'Save a copy').click();
  await expect(title).toHaveText('SecondSaved');
  await rename(page, 'Decaf', 'Espresso');
  await page.keyboard.press('Meta+s');
  await expect(title).toHaveText('SecondSaved');
  await page.keyboard.press('Control+Shift+s');
  await button(page, 'Cancel').click();
  await page.getByLabel('Printer', { exact: true }).selectOption('PM220');
  await expect(title).toContainText('Untitled');
  await page.getByLabel('Printer', { exact: true }).selectOption('P21');
  await expect(title).toHaveText('SecondSaved');
  await openAction(page, 'My labels');
  const cards = page.locator('dialog li');
  await expect(cards).toHaveCount(2);
  await expect(cards.last().locator('.proof')).toContainText('Decaf');
  await expect(cards.first().locator('.proof')).toContainText('Espresso');
});

test('templates and imports detach from saved designs; undo restores the link', async ({
  page,
  isMobile,
}) => {
  const title = page.locator('.design-title strong');
  await openAction(page, 'My labels');
  await page.getByLabel('Label name').fill('Original');
  await button(page, 'Save a copy').click();
  await expect(title).toHaveText('Original');
  const download = page.waitForEvent('download');
  await button(page, 'Export JSON').click();
  const file = await (await download).path();
  await button(page, 'Close').click();
  if (isMobile) await button(page, 'Templates').click();
  await button(page, 'Blank label').click();
  await expect(title).toHaveText('Untitled');
  await button(page, 'Undo').click();
  await expect(title).toHaveText('Original');
  await openAction(page, 'My labels');
  await page.locator('dialog input[type=file]').setInputFiles(file);
  await expect(title).toHaveText('Untitled');
  await button(page, 'Save').click();
  await expect(page.getByLabel('Label name')).toBeVisible();
});
