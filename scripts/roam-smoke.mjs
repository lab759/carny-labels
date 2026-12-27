// Exercise the real plugin bundler, Home app, CSP, two live readers and Web Serial UI.
// This never starts, changes or signs into the user's Pi.
import { chromium, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, cp } from 'node:fs/promises';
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
  await page.getByRole('button', { name: 'Equipment' }).click();
  await expect(page.locator('.studio')).toBeVisible();
  const station = await context.newPage();
  await station.goto(page.url());
  await expect(station.locator('.studio')).toBeVisible();
  await page.getByText('Main Switch', { exact: true }).last().click();
  const field = page.getByRole('textbox', { name: 'Text', exact: true });
  await field.fill('Home Lab');
  await field.press('Enter');
  await expect(station.getByText('Home Lab', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Queue for print review' }).click();
  await expect(station.getByText('Queued for review · clear')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Proof ready' })).toBeVisible();
  await station.close();
  // Reproduce a shallow side-by-side pane, including the surrounding Pi chrome.
  await page.setViewportSize({ width: 710, height: 405 });
  const paper = page.locator('.studio .paper');
  await expect.poll(async () => (await paper.boundingBox()).width).toBeGreaterThan(300);
  await expect(page.getByRole('button', { name: 'Millimeter rulers' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Millimeter rulers' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('dialog').getByText('Save PNG')).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/Queued for print review · r2/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Equipment/ }).locator('img')).toBeVisible();
  expect(errors).toEqual([]);
  console.log('Home, Studio, live edits, queue, mobile preview and saved proof passed.');
} finally {
  await browser?.close();
  pi('stop');
  await rm(root, { recursive: true, force: true });
}
