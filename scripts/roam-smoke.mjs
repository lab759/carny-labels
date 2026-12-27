// Exercise the real plugin bundler, Home app, CSP, two live readers and Web Serial UI.
// This never starts, changes or signs into the user's Pi.
import { chromium, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, cp, readFile, writeFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
const root = await mkdtemp(join(tmpdir(), 'carny-test-'));
const plugin = join(root, 'source');
function pi(...args) {
  return execFileSync('pi-roam', ['--dir', join(root, 'pi'), ...args], {
    encoding: 'utf8',
    timeout: 60000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
let browser;
try {
  await cp('plugins/pi-roam', plugin, {
    recursive: true,
    filter: (f) => basename(f) !== 'node_modules',
  });
  // Only the disposable Pi gets these setup buttons, never the installed plugin.
  const shelf = join(plugin, 'library.tsx');
  const original = await readFile(shelf, 'utf8');
  await writeFile(
    shelf,
    original.replace(
      '<Gallery open={open} />',
      '<Fixtures workspace={workspace}/><Gallery open={open} />',
    ) +
      `
  function Fixtures({workspace}){
    const [project,setProject]=useState(''),[session,setSession]=useState('');
    const hold=useWorkspace(session||project||workspace,['makes']);const action=useAction();const make=useMakeIn();
    const maker=hold.kind==='ready'?hold.held.can.make:undefined;
    return <><button disabled={!maker} onClick={async()=>{
      if(session){await action.run(ctx=>make(session,Label,{name:'Fixture label',input:{source:serialize(design())}},ctx));return;}
      const args=project?{name:'Equipment chat',kind:SessionWorkspace.name,input:{}}:{name:'Fixture project',kind:'pi.coding.project',input:{folder:${JSON.stringify(root)}}};
      const result=await action.run(ctx=>maker.makeWorkspace(args,ctx));if(result.kind==='done')(project?setSession:setProject)(result.value.workspace);
    }}>{session?'Seed label':project?'Seed conversation':'Seed project'}</button>{action.error}</>;
  }`,
  );
  pi('start', '--host', '127.0.0.1', '--port', '0');
  pi('plugin', 'install', plugin, '--yes');
  const url = pi('login', '--link').match(/http[^\s]+/)[0];
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--disable-gpu'],
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error' && e.text().includes('Content Security Policy')) errors.push(e.text());
  });
  await page.goto(url);
  await page.getByText('Carny Labels', { exact: true }).first().click();
  await expect(page.getByText(/Saved to My library/)).toBeVisible();
  const overview = page.locator('[data-carny-library]');
  await expect(
    overview.getByRole('heading', { name: 'Carny Labels' }).getByRole('img'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Equipment' }).click();
  await expect(page.locator('.studio')).toBeVisible();
  await expect(page.getByText('‹ My library')).toBeVisible();
  const station = await context.newPage();
  await station.addInitScript(() => {
    let input;
    window.printed = 0;
    const port = Object.assign(new EventTarget(), {
      open: async () => {},
      close: async () => {},
      readable: new ReadableStream({
        start(c) {
          input = c;
        },
      }),
      writable: new WritableStream({
        write(bytes) {
          if (bytes.length > 10) {
            window.printed++;
            return;
          }
          input.enqueue(
            bytes[0] === 27
              ? Uint8Array.of(0, 0, 0, 0, 4, 0, 0, 1, 0, 0, 0, 40, 14, 14, 0)
              : Uint8Array.of(
                  ...new TextEncoder().encode('CONFIG'),
                  0,
                  0,
                  203,
                  0,
                  0,
                  1,
                  0,
                  0,
                  1,
                  0,
                  1,
                ),
          );
        },
      }),
    });
    Object.defineProperty(navigator, 'serial', { value: { requestPort: () => port } });
  });
  await station.goto(page.url());
  await expect(station.locator('.studio')).toBeVisible();
  await page.getByText('Main Switch', { exact: true }).last().click();
  const field = page.getByRole('textbox', { name: 'Text', exact: true });
  // Check intermediate saving/proof states, not just the final saved layout.
  const positions = await page.locator('.studio').evaluateHandle((studio) => {
    const tops = new Set([studio.getBoundingClientRect().top]);
    const observer = new MutationObserver(() => tops.add(studio.getBoundingClientRect().top));
    observer.observe(studio.getRootNode().host.parentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    return { tops, observer };
  });
  await field.fill('Home Lab');
  await field.press('Enter');
  await expect(station.getByText('Home Lab', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Queue for print review' }).click();
  await expect(station.getByText('Queued for review · clear')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Proof ready' })).toBeVisible();
  expect(
    await positions.evaluate(({ tops, observer }) => {
      observer.disconnect();
      return [...tops];
    }),
  ).toHaveLength(1);
  await positions.dispose();
  const click = (tab, name) =>
    tab.getByRole('button', { name, exact: typeof name === 'string' }).click({ timeout: 10000 });
  await click(station, 'Printer settings');
  await click(station, 'Connect printer');
  await click(station, 'Start sharing');
  await expect(station.getByText('Stop sharing')).toBeVisible();
  await click(station, 'Close settings');
  await click(page, /^Preview/);
  const dest = page.locator('dialog[open] .station-picker select');
  await expect(dest).toContainText('Desk printer');
  await dest.selectOption({ index: 1 });
  await click(page, /Request print/);
  await click(station, 'Reject');
  await expect(page.getByText(/Remote request: rejected/)).toBeVisible();
  expect(await station.evaluate(() => window.printed)).toBe(0);
  await click(page, /Request print/);
  await click(station, 'Approve & print');
  await expect(page.getByText(/Remote request: sent/)).toBeVisible();
  expect(await station.evaluate(() => window.printed)).toBe(1);
  await click(station, 'Disconnect');
  await expect(station.getByText('Connect printer')).toBeVisible();
  await click(page, 'Find shared printers');
  await expect(dest).not.toContainText('Desk printer');
  await page.keyboard.press('Escape');
  await station.close();
  // Reproduce Coding's .areaView: a column with a minimum but no fixed height.
  await page.setViewportSize({ width: 710, height: 1290 });
  await expect(page.locator('.printer-launch svg')).toBeVisible();
  await click(page, 'Printer settings');
  await expect(page.getByLabel('Stock preview')).toBeVisible();
  await click(page, 'Close settings');
  const editor = page.locator('[data-carny-editor]');
  await editor.evaluate((el) => {
    const wrapper = document.createElement('div');
    wrapper.style.cssText =
      'display:flex;flex-direction:column;min-height:1200px;padding:12px 16px;box-sizing:border-box';
    el.before(wrapper);
    wrapper.appendChild(el);
  });
  await expect
    .poll(async () => (await page.locator('.studio').boundingBox()).height)
    .toBeGreaterThan(1100);
  await expect
    .poll(async () => (await page.locator('.studio .paper').boundingBox()).width)
    .toBeGreaterThan(550);
  await editor.evaluate((el) => el.parentElement.replaceWith(el));
  // Reproduce a shallow side-by-side pane, including the surrounding Pi chrome.
  await page.setViewportSize({ width: 710, height: 405 });
  const paper = page.locator('.studio .paper');
  await expect.poll(async () => (await paper.boundingBox()).width).toBeGreaterThan(300);
  await expect(page.getByRole('button', { name: 'Millimeter rulers' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.printer-launch svg')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Millimeter rulers' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('dialog').getByText('Save PNG')).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/Queued for print review · r2/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Equipment P21/ }).locator('img')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage label' })).toHaveCount(0);
  await expect(overview.getByRole('button', { name: 'Organise' })).toHaveCSS(
    'color',
    'rgb(0, 121, 114)',
  );
  await expect(overview.getByRole('button', { name: 'Delete', exact: true })).toHaveCSS(
    'color',
    'rgb(165, 42, 53)',
  );
  expect(await overview.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await click(page, 'Organise');
  await page.getByLabel('Label name', { exact: true }).fill('Switch test');
  await page.getByLabel('Folder', { exact: true }).fill('Lab');
  await click(page, 'Save changes');
  await expect(page.getByText('Switch test', { exact: true })).toBeVisible();
  await page.getByLabel('Filter by folder').selectOption('Lab');
  await click(page, 'Duplicate');
  await expect(page.getByText('Switch test copy', { exact: true })).toBeVisible();
  await page.getByLabel('Search labels').fill('copy');
  await click(page, 'Delete');
  await click(page, 'Confirm delete');
  await expect(page.getByText('Switch test copy', { exact: true })).toHaveCount(0);
  await page.getByLabel('Search labels').fill('');
  await page.reload();
  await expect(page.getByText('Switch test', { exact: true })).toBeVisible();
  await click(page, 'Open in conversation');
  await expect(page.getByLabel('Conversation', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create conversation copy' })).toBeDisabled();
  await click(page, 'Cancel');
  await click(page, /Switch test P21/);
  await expect(page.locator('.stage svg text').filter({ hasText: 'Home Lab' })).toBeVisible();
  const rename = page.getByRole('button', { name: 'Rename label', exact: true });
  const nameField = page.getByLabel('Label name', { exact: true });
  await rename.click();
  await nameField.fill('   ');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await nameField.press('Escape');
  await expect(rename).toHaveText('Switch test');
  await click(page, 'Text');
  await click(page, 'Done');
  const added = page.locator('.stage svg text').filter({ hasText: 'New text' });
  await expect(added).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Proof ready' })).toBeVisible();
  await rename.click();
  await nameField.fill('Switch cabinet');
  await click(page, 'Save');
  await expect(rename).toHaveText('Switch cabinet');
  await click(page, 'Undo');
  await expect(added).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Proof ready' })).toBeVisible();
  await expect(page.locator('.stage svg text').filter({ hasText: 'Home Lab' })).toBeVisible();
  await click(page, '‹ My library');
  await expect(overview.getByRole('button', { name: /Switch cabinet P21 · Lab/ })).toBeVisible();
  await click(page, 'Seed project');
  await click(page, 'Seed conversation');
  await click(page, 'Seed label');
  await expect(page.getByRole('link', { name: /Fixture label/ })).toBeVisible();
  await page.getByText('Project label managers', { exact: true }).click();
  await page.getByLabel('Choose project').selectOption({ label: 'Fixture project' });
  await click(page, 'Add manager to project');
  await expect(page.getByRole('heading', { name: '1 project label' })).toBeVisible();
  await expect(page.locator('.group-name', { hasText: 'Equipment chat' })).toBeVisible();
  const manager = page.locator('[data-carny-manager]');
  await expect(manager.getByAltText('Carny Labels')).toBeVisible();
  await expect(manager.locator('.mat img')).toBeVisible();
  const checkManager = async (size) => {
    await page.setViewportSize({ width: size, height: 780 });
    await expect
      .poll(() => manager.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThanOrEqual(1);
    if (process.env.CARNY_SCREENSHOTS)
      await manager.screenshot({ path: `/tmp/manager-${size}.png` });
  };
  await checkManager(390);
  const more = () => manager.locator('.more summary:visible').click();
  await page.getByLabel('Filter by printer').selectOption('PM220');
  await expect(page.getByText(/No matches in the loaded labels/)).toBeVisible();
  await page.getByLabel('Filter by printer').selectOption('P21');
  await expect(page.getByText('Fixture label', { exact: true })).toBeVisible();
  await page.getByLabel('Filter by conversation').selectOption({ index: 1 });
  await more();
  await click(page, 'Duplicate');
  await click(page, 'Create copy');
  await expect(page.getByRole('heading', { name: '2 project labels' })).toBeVisible();
  await checkManager(1060);
  await page.getByLabel('Search project labels').fill('copy');
  await more();
  await click(page, 'Rename');
  await page.getByLabel('Label name', { exact: true }).fill('Test copy');
  await click(page, 'Save name');
  await expect(page.getByText('Test copy', { exact: true })).toBeVisible();
  await more();
  await click(page, 'Delete');
  await click(page, 'Cancel');
  await more();
  await click(page, 'Delete');
  await click(page, 'Confirm delete');
  await expect(page.getByRole('heading', { name: '1 project label' })).toBeVisible();
  await page.getByLabel('Search project labels').fill('');
  await click(page, 'Save to library');
  await expect(page.getByText('Copy saved to My library')).toBeVisible();
  await page.getByRole('link', { name: 'Open label' }).click();
  await expect(page.locator('.studio')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage label' })).toBeVisible();
  expect(errors).toEqual([]);
  console.log(
    'Home, Studio, live edits, queue, mobile preview, personal library and project manager passed.',
  );
} finally {
  await browser?.close();
  pi('stop');
  await rm(root, { recursive: true, force: true });
}
