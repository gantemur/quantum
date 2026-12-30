import { test, expect, type Page, type Dialog } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const slot = 'quantum-lab-workspace-v1';
const errors = new WeakMap<Page, string[]>();
function observe(page: Page) {
  const issues: string[] = [];
  errors.set(page, issues);
  page.on('pageerror', e => issues.push(e.message));
  page.on('requestfailed', r => issues.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) issues.push(r.url()); });
}
test.beforeEach(({ page }) => { observe(page); });
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });
async function start(page: Page, path = '/') {
  const response = page.waitForResponse(r => r.url().endsWith('/source.json'));
  await page.goto(path);
  const manifest = await (await response).json();
  expect(manifest).toEqual(JSON.parse(await readFile('dist/source.json', 'utf8')));
  await expect(page.locator('script[src$="main.js"]')).toHaveCount(1);
  await expect(page.locator('pre code').first()).toBeAttached();
}
const action = (page: Page, name: string) => page.locator('[data-action="' + name + '"]').first().click();
const system = (page: Page, name: string) => page.selectOption('#system-select', name);
const mode = (page: Page, name: string) => page.selectOption('#experiment-select', name);
const saved = (page: Page) => page.evaluate(k => localStorage.getItem(k), slot);
async function open(page: Page, id: string) {
  if (!await page.locator('#' + id).evaluate(e => (e as HTMLDetailsElement).open))
    await page.locator('#' + id + ' > summary').click();
}
async function file(page: Page, name = 'workspace-download') {
  await open(page, 'workspace-files');
  const pending = page.waitForEvent('download');
  await action(page, name);
  return readFile(await (await pending).path(), 'utf8');
}
async function upload(page: Page, data: string | Buffer) {
  await open(page, 'workspace-files');
  await page.setInputFiles('#workspace-import', { name: 'lab.json', mimeType: 'application/json', buffer: Buffer.from(data) });
}
async function confirm(page: Page) {
  page.once('dialog', dialog => dialog.accept());
}
async function populate(page: Page) {
  await start(page);
  await page.click('[data-lang=en]');
  await open(page, 'sampling-section');
  await page.selectOption('#protocol', 'zxz');
  await page.fill('#trials', '73'); await action(page, 'sample');
  await action(page, 'measure');
  await action(page, 'pin-panel');
  await open(page, 'state-options'); await page.fill('#phi', '37');
  await action(page, 'transfer-to-time'); await page.fill('#hz', '0.8');
  await page.selectOption('#evolution-method', 'bloch'); await action(page, 'calculate-time');
  await page.fill('#coordinate', '33'); await action(page, 'pin-panel'); await page.fill('#hz', '');
  await mode(page, 'family'); await page.fill('#delta', '0.75'); await action(page, 'calculate-family');
  await page.fill('#coordinate', '71'); await page.selectOption('#branch','upper');
  await action(page, 'pin-panel'); await page.fill('#delta', '0.4');
  await system(page, 'box');
  await open(page, 'box-energy-controls');
  await page.fill('#box-trials', '117'); await action(page, 'box-sample');
  await action(page, 'box-measure'); await action(page, 'box-pin-panel');
  await page.selectOption('#box-preset', 'phase'); await action(page, 'box-prepare-preset');
  await open(page, 'box-transfer-section'); await action(page, 'box-use-state');
  await page.fill('#box-end', '1.4'); await action(page, 'box-calculate');
  await page.fill('#box-time-value', '0.245'); await action(page, 'box-pin-panel');
  await page.fill('#box-end', '0.6'); await action(page, 'box-calculate');
  await page.fill('#box-end', '0.7');
  await system(page, 'oscillator');
  await page.fill('#osc-alpha-re', '0.7'); await action(page, 'osc-calculate-motion');
  await page.fill('#osc-time', '1.2'); await page.fill('#osc-alpha-im', '');
  await mode(page, 'methods'); await open(page, 'osc-advanced');
  await page.fill('#osc-coupling', '0.3'); await page.fill('#osc-iterations', '25');
  await action(page, 'osc-calculate-methods'); await page.fill('#osc-iteration', '4');
  await page.fill('#osc-coupling', '0.45'); await open(page, 'osc-diagnostics');
  await open(page, 'osc-method'); await open(page, 'osc-exercises');
  await expect(page.locator('#osc-method pre').first()).toContainText('optimizeGaussian');
  await expect(page.locator('#osc-exercises')).toContainText('P02');
  await open(page, 'workspace-files');
}
async function continueRun(page: Page) {
  await expect(page.locator('#experiment-select')).toHaveValue('methods');
  await expect(page.locator('#osc-iteration')).toHaveValue('4');
  await expect(page.locator('#osc-coupling')).toHaveValue('0.45');
  await expect(page.locator('#osc-method-comparison .panel-binding')).toContainText('0.300');
  await expect(page.locator('#osc-diagnostics table')).toBeVisible();
  await expect(page.locator('#osc-notice')).toContainText('Unapplied edits');
  await expect(page.locator('#osc-iterations')).toHaveValue('25');
  await expect(page.locator('#osc-method pre').first()).toBeVisible();
  await expect(page.locator('.panel svg').first()).toBeVisible();
  await mode(page, 'motion'); await expect(page.locator('#osc-time')).toHaveValue('1.2');
  await expect(page.locator('#osc-alpha-im')).toHaveValue('');
  await system(page, 'box'); await expect(page.locator('#box-end')).toHaveValue('0.7');
  await expect(page.locator('.panel-binding').first()).toContainText('0.245');
  await expect(page.locator('.pin-label').first()).toBeVisible();
  await mode(page, 'state'); await expect(page.locator('.pin-label').first()).toBeVisible();
  await action(page, 'box-pin-panel'); await action(page, 'box-measure');
  await system(page, 'qubit'); await expect(page.locator('#branch')).toHaveValue('upper');
  await expect(page.locator('#coordinate')).toHaveValue('71'); await expect(page.locator('#delta')).toHaveValue('0.4');
  await mode(page, 'time'); await expect(page.locator('#coordinate')).toHaveValue('33');
  await expect(page.locator('#hz')).toHaveValue('');
  await mode(page, 'state'); await expect(page.locator('#phi')).toHaveValue('37');
  await action(page, 'pin-panel'); await page.selectOption('#measurement-axis','x');
  await action(page, 'measure'); await action(page, 'sample');
  await action(page, 'remove-panel'); await action(page, 'add-panel');
  return JSON.parse(await file(page));
}
test('all seven experiments survive replacement and a portable copy continues the same streams', async ({ page, browser }, info) => {
  test.setTimeout(90000);
  await populate(page); await action(page, 'workspace-save');
  await expect(page.locator('#file-status')).toContainText('Saved');
  const raw = await file(page); expect(raw === await saved(page)).toBe(true);
  const original = JSON.parse(raw), q = original.qubit.sessions.state.lab, b = original.box, o = original.oscillator.session;
  expect(q.operations[0].probability).toBeCloseTo(0.5, 13);
  expect(q.current).toEqual([0, 0, q.operations[0].outcome]);
  expect(q.batch.sample.trials).toBe(73);
  expect(b.state.batch.probabilities[0]).toBeCloseTo(0.5, 13);
  expect(b.state.batch.energies[1]).toBeCloseTo(2 * Math.PI ** 2, 12);
  expect(b.time.run.points[0].moments.norm).toBeCloseTo(1, 12);
  expect(b.panels.time[0].pinned.run.end).toBe(1.4);
  expect(o.motionRun.points[0].meanX).toBeCloseTo(0.7 * Math.SQRT2, 9);
  expect(o.motionRun.points[0].varianceX).toBeCloseTo(0.5, 9);
  expect(o.motionRun.retainedWeight).toBeGreaterThan(0.999999);
  expect(o.direct.residual).toBeLessThan(1e-9);
  expect(o.direct.energy).toBeGreaterThanOrEqual(o.refined.energy - 1e-12);
  for (const p of o.variational.points) {
    expect(p.energy).toBeCloseTo((p.beta + 1 / p.beta) / 4 + 0.225 / p.beta ** 2, 12);
    expect(p.energy).toBeGreaterThanOrEqual(o.refined.energy - 1e-10);
  }
  const control = await continueRun(page);
  expect(control.qubit.nextPanel).toBe(original.qubit.nextPanel + 1);
  expect(control.qubit.sessions.state.lab.batch.id).toBe(q.runCount + 1);
  await confirm(page); await action(page, 'workspace-restore');
  await expect(page.locator('#file-status')).toContainText('Restored');
  expect(JSON.parse(await file(page))).toEqual(original);
  await page.locator('#osc-workspace').screenshot({ path: info.outputPath('restored.png') });
  expect(await continueRun(page)).toEqual(control);
  await page.reload(); await expect(page.locator('#experiment-select')).toHaveValue('state');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const fresh = await browser.newPage({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize(), hasTouch: info.project.name === 'narrow', isMobile: info.project.name === 'narrow' });
  observe(fresh);
  await start(fresh); await fresh.reload(); await expect(fresh.locator('pre code').first()).toBeAttached();
  await confirm(fresh); await upload(fresh, raw);
  await expect(fresh.locator('#file-status')).toContainText('сэргээв');
  await expect(fresh.locator('html')).toHaveAttribute('lang', 'mn');
  expect(JSON.parse(await file(fresh))).toEqual(original);
  await fresh.click('[data-lang=en]');
  expect(await continueRun(fresh)).toEqual(control);
  expect(errors.get(fresh)).toEqual([]); await fresh.close();
});
test('untrusted files and storage reject atomically, including inactive and late failures', async ({ page }) => {
  test.setTimeout(90000);
  await populate(page); await system(page, 'qubit');
  await action(page, 'workspace-save'); const raw = await file(page);
  const original = JSON.parse(raw);
  const invalid = [
    '{', raw.slice(0,-8), '{"kind":"other"}', '['.repeat(10000) + ']'.repeat(10000),
    raw.replace('"timeCursor":1.2', '"timeCursor":1e999'),
    ...[
      (w: any) => w.schemaVersion++,
      (w: any) => w.qubit.sessions.state.lab.current.pop(),
      (w: any) => w.qubit.sessions.state.lab.current[2] = 3,
      (w: any) => w.qubit.sessions.state.lab.seed = '123',
      (w: any) => w.qubit.sessions.state.lab.batch.sample.finalPlus++,
      (w: any) => w.qubit.timeIndex = 201,
      (w: any) => w.qubit.panels.time[0].pinned.time.id = 987654,
      (w: any) => w.qubit.panels.family[1].id = w.qubit.panels.family[0].id,
      (w: any) => w.qubit.panels.state[1].tool = 'trajectory',
      (w: any) => w.box.time.run.points[8].moments.meanEnergy++,
      (w: any) => w.box.time.run.params.mass = 0,
      (w: any) => w.box.state.current[0].im = 2,
      (w: any) => w.box.state.batch.counts[0]--,
      (w: any) => w.box.panels.time[0].pinned.run = null,
      (w: any) => w.oscillator.session.motionRun.points[0].varianceX = -1,
      (w: any) => w.oscillator.session.direct.vector.pop(),
      (w: any) => w.oscillator.session.iterationCursor = 26,
      (w: any) => w.oscillator.session.variational.points.at(-1).energy++,
    ].map(change => { const w = structuredClone(original); change(w); return JSON.stringify(w); }),
  ];
  for (const data of invalid) {
    await upload(page, data);
    await expect(page.locator('#file-status')).toContainText('Invalid');
    expect((await file(page)) === raw).toBe(true);
    expect(await saved(page) === raw).toBe(true);
  }
  await upload(page, Buffer.alloc(32 * 1024 * 1024 + 1, 32));
  await expect(page.locator('#file-status')).toContainText('32 MiB');
  await upload(page, await file(page, 'export-setup'));
  await expect(page.locator('#file-status')).toContainText('setup file');
  await page.setInputFiles('#workspace-import', []);
  const replacement = { ...original, system: 'box' };
  const dismissed = page.waitForEvent('dialog').then(d => d.dismiss());
  await upload(page, JSON.stringify(replacement)); await dismissed;
  expect((await file(page)) === raw && await saved(page) === raw).toBe(true);
  await page.evaluate(k => localStorage.setItem(k, '{'), slot); await action(page, 'workspace-restore');
  await expect(page.locator('#file-status')).toContainText('Invalid');
  expect(await saved(page)).toBe('{');
  await page.evaluate(([k, bytes]) => {
    localStorage.setItem(k, bytes);
    Storage.prototype.setItem = () => { throw new DOMException('Quota','QuotaExceededError'); };
  }, [slot, raw]);
  await confirm(page); await action(page, 'workspace-save');
  await expect(page.locator('#file-status')).toContainText('Could not save');
  expect((await file(page)) === raw && await saved(page) === raw).toBe(true);
});

test('storage-free file import rejects superseded reads and preserves local code provenance', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('disabled'); } }));
  await start(page, '/?system=box'); await page.click('[data-lang=en]');
  const raw = await file(page), w = JSON.parse(raw);
  await action(page, 'workspace-save'); await expect(page.locator('#file-status')).toContainText('Could not save');
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      File.prototype.arrayBuffer = read;
      return new Promise(resolve => { (window as any).release = () => read.call(this).then(resolve); });
    };
  });
  await upload(page, raw);
  w.provenance.sourceRevision = 'a'.repeat(40);
  w.box.drafts.state.length = '"><img src=x onerror=alert(1)>';
  w.system = 'oscillator';
  await confirm(page); await upload(page, JSON.stringify(w));
  await expect(page.locator('#file-status')).toContainText('Restored');
  await page.evaluate(() => (window as any).release());
  await expect(page.locator('#system-select')).toHaveValue('oscillator');
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(JSON.parse(await file(page))).toEqual(w);
  expect(await file(page, 'export-data')).toContain('"restoredFrom"');
  await system(page, 'box'); await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(JSON.parse(await file(page)).box.drafts.state.length).toBe(w.box.drafts.state.length);
});

for (const [name, path, advanced, primary] of [
  ['qubit', '/', 'state-options', 'prepare'],
  ['box', '/?system=box', 'box-coefficients', 'box-prepare-preset'],
  ['oscillator', '/?system=oscillator', 'osc-advanced', 'osc-calculate-motion']
]) test('simple bilingual defaults and keyboard/touch access in ' + name, async ({ page }, info) => {
  await start(page, path);
  await expect(page.locator('#system-select')).toHaveValue(name);
  await expect(page.locator('html')).toHaveAttribute('lang', 'mn');
  await expect(page.locator('.panel svg').first()).toBeVisible();
  await expect(page.locator('#current-summary')).toBeInViewport();
  await expect(page.locator('[data-action="' + primary + '"]')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.advanced[open], #workspace-files[open], .lesson[open]')).toHaveCount(0);
  await expect(page.locator('#workspace-files summary').first()).toContainText('Ажлын орон зай');
  await page.click('[data-lang=en]');
  const summary = page.locator('#' + advanced + ' > summary');
  await summary.focus(); await page.keyboard.press('Enter'); await expect(summary).toBeFocused();
  await expect(page.locator('#' + advanced + ' input').first()).toBeVisible();
  if (info.project.name === 'narrow') await summary.tap(); else await summary.press('Space');
  await expect(page.locator('#' + advanced + ' input').first()).toBeHidden();
  await open(page, 'workspace-files'); await expect(page.getByLabel('Import workspace JSON')).toBeVisible();
  const initial = JSON.parse(await file(page));
  await page.setViewportSize({ width: 390, height: 844 }); await page.click('[data-lang=mn]');
  expect(JSON.parse(await file(page))).toEqual(initial);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('each remaining experiment opens with its primary action and result in view', async ({ page }) => {
  await start(page);
  for (const [model, experiment, actionName] of [
    ['qubit', 'time', 'calculate-time'], ['qubit', 'family', 'calculate-family'],
    ['box', 'time', 'box-calculate'], ['oscillator', 'methods', 'osc-calculate-methods'],
  ]) {
    await system(page, model); await mode(page, experiment);
    for (const lang of ['mn', 'en']) {
      await page.click('[data-lang=' + lang + ']');
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await expect(page.locator('#current-summary')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('[data-action="' + actionName + '"]')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.advanced[open], #osc-persistence[open], .lesson[open]')).toHaveCount(0);
    }
  }
});

async function saveBoth(page: Page) {
  await open(page, 'workspace-files');
  if (await saved(page)) await confirm(page);
  await action(page, 'workspace-save');
  await expect(page.locator('#file-status')).toContainText('Saved');
  const raw = await file(page);
  expect(raw === await saved(page)).toBe(true);
  return raw;
}

async function rejectChange(page: Page, raw: string, change: (w: any) => void) {
  const invalid = JSON.parse(raw);
  change(invalid);
  await upload(page, JSON.stringify(invalid));
  await expect(page.locator('#file-status')).toContainText('Invalid');
  expect(await file(page) === raw).toBe(true);
  expect(await saved(page) === raw).toBe(true);
}

test('workspace integrity of numerical tables across modes, tools and panel removal', async ({ page }) => {
  test.setTimeout(60000);
  await start(page, '/?system=box'); await page.click('[data-lang=en]');
  await open(page, 'box-table-2');
  await saveBoth(page);
  await mode(page, 'time'); await open(page, 'box-table-6');
  await saveBoth(page);
  await system(page, 'qubit'); await action(page, 'measure');
  const raw = await saveBoth(page);
  await page.reload(); await expect(page.locator('pre code').first()).toBeAttached();
  await confirm(page); await upload(page, raw);
  await expect(page.locator('#file-status')).toContainText('Restored');
  await rejectChange(page, raw, w => w.box.opened.state.push('box-table-6'));
  await system(page, 'box');
  await expect(page.locator('#box-table-6')).toHaveJSProperty('open', true);
  await page.selectOption('#box-tool-6', 'density');
  const switched = await saveBoth(page);
  expect(JSON.parse(switched).box.opened.time).not.toContain('box-table-6');
  await rejectChange(page, switched, w => w.box.opened.time.push('box-table-6'));
  await page.selectOption('#box-tool-6', 'coefficients');
  await expect(page.locator('#box-table-6')).toHaveJSProperty('open', false);
  await mode(page, 'state');
  await expect(page.locator('#box-table-2')).toHaveJSProperty('open', true);
  await page.click('[data-action=box-remove-panel][data-box-id="2"]');
  const removed = await saveBoth(page);
  expect(JSON.parse(removed).box.opened.state).not.toContain('box-table-2');
  await rejectChange(page, removed, w => w.box.opened.state.push('box-table-2'));
});

async function nextMeasurements(page: Page) {
  await system(page, 'qubit'); await action(page, 'measure');
  await system(page, 'box'); await open(page, 'box-energy-controls'); await action(page, 'box-measure');
  return file(page);
}

async function checkHistories(page: Page, changes: ((w: any) => void)[]) {
  const raw = await saveBoth(page);
  const control = await nextMeasurements(page);
  await confirm(page); await action(page, 'workspace-restore');
  await expect(page.locator('#file-status')).toContainText('Restored');
  let prompts = 0;
  page.on('dialog', dialog => { prompts++; void dialog.dismiss(); });
  for (const change of changes) await rejectChange(page, raw, change);
  expect(prompts).toBe(0);
  expect(await nextMeasurements(page) === control).toBe(true);
}

test('workspace integrity binds draws and outcomes to their own seed', async ({ page }) => {
  await start(page); await page.click('[data-lang=en]'); await action(page, 'measure');
  await system(page, 'box'); await open(page, 'box-energy-controls'); await action(page, 'box-measure');
  await system(page, 'oscillator');
  await checkHistories(page, [
    w => w.qubit.sessions.state.lab.operations[0].draw = 0.25,
    w => {
      const lab = w.qubit.sessions.state.lab;
      Object.assign(lab.operations[0], { draw: 0.75, outcome: -1, state: [0, 0, -1] });
      lab.current = [0, 0, -1];
    },
    w => w.box.state.events[0].draw /= 2,
  ]);
});

test('workspace integrity covers older pins, explicit resets and seeded batch counts', async ({ page }) => {
  test.setTimeout(60000);
  await start(page); await page.click('[data-lang=en]'); await open(page, 'sampling-section');
  await action(page, 'sample'); await action(page, 'measure'); await action(page, 'pin-panel');
  await page.fill('#seed', '37'); await action(page, 'seed'); await action(page, 'measure');
  await system(page, 'box'); await open(page, 'box-energy-controls');
  await action(page, 'box-sample'); await action(page, 'box-measure'); await action(page, 'box-pin-panel');
  await page.fill('#box-seed', '19'); await action(page, 'box-reset-seed'); await action(page, 'box-measure');
  await system(page, 'oscillator');
  await checkHistories(page, [
    w => w.qubit.panels.state[0].pinned.operations[0].draw /= 2,
    w => w.box.panels.state[0].pinned.events[0].draw /= 2,
    w => {
      for (const b of [w.qubit.sessions.state.lab, w.qubit.panels.state[0].pinned]) {
        const s = b.batch.sample;
        s.distribution.find((p: any) => p.path === '+').count++;
        s.distribution.find((p: any) => p.path === '-').count--;
        s.finalPlus++; s.finalMinus--;
      }
    },
    w => {
      for (const b of [w.box.state, w.box.panels.state[0].pinned]) {
        b.batch.counts[0]++; b.batch.counts[1]--;
      }
    },
  ]);
});

function stall(v: any) {
  v.points = v.points.map((_: unknown, iteration: number) => ({ ...v.points[0], iteration }));
}

test('workspace integrity requires the first acceptable optimizer transition', async ({ page }) => {
  await start(page); await page.click('[data-lang=en]');
  await system(page, 'oscillator'); await mode(page, 'methods'); await open(page, 'osc-advanced');
  await page.fill('#osc-step', '0.4'); await action(page, 'osc-calculate-methods');
  await system(page, 'qubit');
  await checkHistories(page, [
    w => stall(w.oscillator.session.variational),
    w => w.oscillator.session.variational.step = 0.8,
  ]);
});

test('workspace integrity rejects a stalled scoped v1 and accepts convergence and clipping', async ({ page }) => {
  test.setTimeout(60000);
  const key = 'quantum-oscillator-workspace-v1';
  await start(page); await page.click('[data-lang=en]'); await system(page, 'oscillator');
  await mode(page, 'methods'); await open(page, 'osc-persistence');
  const raw = await saveBoth(page);
  const control = await nextMeasurements(page);
  await confirm(page); await action(page, 'workspace-restore');
  await expect(page.locator('#file-status')).toContainText('Restored');
  const v1 = JSON.parse(raw).oscillator.session;
  stall(v1.variational);
  await page.evaluate(([k, data]) => localStorage.setItem(k, data), [key, JSON.stringify(v1)]);
  let prompted = false;
  const unexpected = (dialog: Dialog) => { prompted = true; void dialog.dismiss(); };
  page.on('dialog', unexpected);
  await action(page, 'osc-restore-workspace');
  page.off('dialog', unexpected);
  expect(prompted).toBe(false);
  await expect(page.locator('#osc-notice')).toContainText('Check the inputs');
  expect(await file(page) === raw).toBe(true);
  expect(await saved(page) === raw).toBe(true);
  expect(await page.evaluate(k => localStorage.getItem(k), key) === JSON.stringify(v1)).toBe(true);
  expect(await nextMeasurements(page) === control).toBe(true);
  await system(page, 'oscillator'); await open(page, 'osc-advanced');
  for (const [coupling, beta, next] of [[0, 1, 1], [2, 0.05, 20], [0.2, 0.5, 3.65]]) {
    await page.fill('#osc-coupling', String(coupling)); await page.fill('#osc-beta0', String(beta));
    await page.fill('#osc-step', '2'); await action(page, 'osc-calculate-methods');
    await confirm(page); await action(page, 'osc-save-workspace');
    await confirm(page); await action(page, 'osc-restore-workspace');
    await expect(page.locator('#osc-notice')).toContainText('Restored');
    expect(JSON.parse(await file(page)).oscillator.session.variational.points[1].beta).toBeCloseTo(next, 14);
  }
});
