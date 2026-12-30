import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const v1 = 'quantum-lab-workspace-v1', slot = 'quantum-lab-workspace-v5';
const action = (p: Page, name: string) => p.locator('[data-action="' + name + '"]').first().click();
const system = (p: Page, name: string) => p.selectOption('#system-select', name);
const saved = (p: Page, key = slot) => p.evaluate(k => localStorage.getItem(k), key);
const accept = (p: Page) => p.once('dialog', d => d.accept());
async function open(p: Page, id: string) {
  if (!await p.locator('#'+id).evaluate(d => (d as HTMLDetailsElement).open))
    await p.click('#'+id+' > summary');
}
async function download(p: Page, name = 'workspace-download') {
  await open(p, 'workspace-files');
  const event = p.waitForEvent('download');
  await action(p, name);
  return readFile(await (await event).path(), 'utf8');
}
async function upload(p: Page, raw: string) {
  await open(p, 'workspace-files');
  await p.setInputFiles('#workspace-import', { name:'lab.json', mimeType:'application/json', buffer:Buffer.from(raw) });
}
const errors = new WeakMap<Page,string[]>();
test.beforeEach(async ({ page }) => {
  test.setTimeout(90000);
  const issues: string[] = [];
  errors.set(page, issues);
  page.on('pageerror', e => issues.push(e.message));
  page.on('requestfailed', r => issues.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) issues.push(r.url()); });
  const manifest = page.waitForResponse(r => r.url().endsWith('/source.json'));
  await page.goto('/?system=scattering');
  expect(await (await manifest).json()).toEqual(JSON.parse(await readFile('dist/source.json','utf8')));
  await expect(page.locator('script[src$="main.js"]')).toHaveCount(1);
  await expect(page.locator('pre code')).toBeAttached();
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

test('stationary defaults, linked inspection, threshold, E10 and executing excerpt', async ({ page }, info) => {
  await expect(page.locator('html')).toHaveAttribute('lang','mn');
  await expect(page.locator('h1')).toContainText('Стационар');
  await expect(page.locator('#experiment-select')).toHaveValue('stationary');
  await expect(page.locator('#sc-results svg')).toHaveCount(3);
  await expect(page.locator('#sc-layout details[open]')).toHaveCount(0);
  await expect(page.locator('#current-summary')).toContainText('T = 0.210');
  await expect(page.locator('#sc-apply')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('default.png') });
  await page.locator('#sc-results').screenshot({path:info.outputPath('waves.png')});
  await expect(page.locator('#sc-panel-3 svg')).toContainText('Ойсон');
  await page.click('[data-lang=en]');
  await expect(page.locator('#sc-apply')).toBeInViewport({ratio:1});
  await page.locator('#sc-refine > summary').focus();
  await page.keyboard.press('Enter'); await page.selectOption('#sc-count','399');
  await page.selectOption('#sc-kind','step'); await expect(page.locator('#sc-width')).toHaveCount(0);
  await page.fill('#sc-strength','1.5'); await page.fill('#sc-energy','2');
  await page.locator('#sc-apply').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#sc-apply')).toBeFocused();
  await expect(page.locator('#current-summary')).toContainText('T = 0.888889');
  await expect(page.locator('.sc-result')).toContainText('|t|² = 1.77778');
  const summary = page.locator('#sc-flux > summary');
  if (info.project.name === 'narrow') await summary.tap(); else await summary.click();
  await expect(page.locator('#sc-flux')).toContainText('0.333333');
  await page.fill('#sc-slider','1.5'); await expect(page.locator('.sc-result')).toContainText('Threshold');
  await page.locator('#sc-slider').press('ArrowLeft'); await expect(page.locator('.sc-result')).toContainText('Closed');
  await expect(page.locator('#current-summary')).toContainText('T = 0');
  await page.fill('#sc-slider','2');
  await page.fill('#sc-strength','22'); await page.click('#sc-apply');
  await expect(page.locator('#sc-warning')).toContainText('Check');
  await expect(page.locator('#current-summary')).toContainText('T = 0.888889');
  await page.selectOption('#sc-tool-3','complex');
  await expect(page.locator('#sc-panel-3 svg')).toContainText('Im ψ');
  await page.selectOption('#sc-kind','well'); await page.fill('#sc-strength','1'); await page.click('#sc-apply');
  await expect(page.locator('.panel-binding').first()).toContainText('V = -1');
  await open(page,'sc-method'); await open(page,'sc-exercises');
  const m = JSON.parse(await readFile('dist/source.json','utf8')), snippet = m.snippets['scattering-flux'];
  const source = await readFile('src/scattering.ts','utf8');
  expect(snippet.sourceHash).toBe(createHash('sha256').update(source).digest('hex'));
  expect(snippet.code).toBe(source.split('\n').slice(snippet.startLine-1,snippet.endLine).join('\n'));
  expect(await page.locator('#sc-method pre code').textContent()).toBe(snippet.code);
  await expect(page.locator('#sc-exercises')).toContainText('8/9');
  await page.click('[data-lang=mn]');
  await expect(page.locator('#sc-exercises')).toContainText('E10');
  await expect(page.locator('#sc-count')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('workspace v5 with original pin, pending edits, portable restoration and applied exports', async ({ page }, info) => {
  await page.click('[data-lang=en]');
  const before = JSON.parse(await download(page));
  await page.click('#sc-pin-1');
  await page.selectOption('#sc-kind','step'); await page.fill('#sc-strength','1.5');
  await page.fill('#sc-energy','2'); await page.click('#sc-apply');
  await open(page,'sc-refine'); await open(page,'sc-flux');
  await page.click('#sc-collapse-3'); await page.click('#sc-add'); await page.selectOption('#sc-tool-4','current');
  await page.fill('#sc-energy','');
  await action(page,'workspace-save');
  const raw = await download(page), w = JSON.parse(raw);
  expect(raw === await saved(page)).toBe(true);
  expect(w.schemaVersion).toBe(5);
  for (const key of ['qubit','box','oscillator']) expect(w[key]).toEqual(before[key]);
  expect(w.scattering.panels[0].pinned).toEqual(before.scattering.active);
  expect(w.scattering.active.selected.T).toBeCloseTo(8/9,12);
  const csv = await download(page,'export-data');
  expect(csv).toContain('hbar=m=1'); expect(csv).toContain('j_transmitted');
  const selected = csv.split('\n').find(s => s.startsWith('2,1,'))!.split(',');
  expect(+selected[11]).toBeCloseTo(1/9,12); expect(+selected[12]).toBeCloseTo(8/9,12);
  const svg = await download(page,'export-figure');
  expect(svg).toContain('Stationary scattering'); expect(svg).toContain('Pinned'); expect(svg).toContain('Barrier');
  const setup = await download(page,'export-setup');
  await upload(page,setup); await expect(page.locator('#file-status')).toContainText('setup file');
  await page.reload(); await expect(page.locator('pre code')).toBeAttached();
  await open(page,'workspace-files'); accept(page); await action(page,'workspace-restore');
  await expect(page.locator('#file-status')).toContainText('Restored');
  expect(await download(page) === raw).toBe(true);
  await system(page,'qubit'); await action(page,'measure');
  accept(page); await upload(page,raw); await expect(page.locator('#file-status')).toContainText('Restored');
  expect(await download(page) === raw).toBe(true);
  await expect(page.locator('#sc-energy')).toHaveValue('');
  await expect(page.locator('#sc-warning')).toContainText('Unapplied');
  await expect(page.locator('#sc-count')).toBeVisible(); await expect(page.locator('#sc-flux table')).toBeVisible();
  await expect(page.locator('#sc-panel-3 svg')).toHaveCount(0);
  await page.locator('#sc-results').screenshot({path:info.outputPath('restored.png')});
  await page.click('#sc-feature-4'); await page.click('#sc-remove-2');
  await expect(page.locator('.panel').first()).toHaveAttribute('id','sc-panel-4');
});

test('v1 browser and portable migration preserve seeds, legacy bytes and oscillator slot', async ({page}) => {
  await page.click('[data-lang=en]'); await system(page,'qubit'); await action(page,'measure'); await action(page,'pin-panel');
  const old = JSON.parse(await download(page)); delete old.scattering; delete old.double; delete old.resonance;
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/double-barrier.ts'];
  delete old.well; delete old.potentialMode; old.schemaVersion = 1;
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/finite-well.ts'];
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/scattering.ts'];
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/double-well.ts'];
  const raw = JSON.stringify(old);
  await page.evaluate(([k,v]) => { localStorage.setItem(k,v); localStorage.setItem('quantum-oscillator-workspace-v1','untouched'); },[v1,raw]);
  await action(page,'measure'); const expected = JSON.parse(await download(page)).qubit;
  await system(page,'scattering'); await page.fill('#sc-energy','4'); await page.click('#sc-apply');
  let message = ''; page.once('dialog', d => { message = d.message(); return d.accept(); });
  await action(page,'workspace-restore');
  expect(message).toContain('default barrier');
  const migrated = JSON.parse(await download(page));
  expect(migrated.scattering.active.selected.E).toBe(1);
  expect(migrated).toEqual({...old,schemaVersion:5,resonance:migrated.resonance,double:migrated.double,scattering:migrated.scattering,potentialMode:'stationary',well:migrated.well});
  await action(page,'workspace-save');
  expect(await saved(page,v1) === raw).toBe(true);
  expect(await saved(page,'quantum-oscillator-workspace-v1')).toBe('untouched');
  await action(page,'measure'); expect(JSON.parse(await download(page)).qubit).toEqual(expected);
  accept(page); await upload(page,raw); await expect(page.locator('#file-status')).toContainText('Restored');
  expect(JSON.parse(await download(page))).toEqual(migrated);
});

test('inactive malformed scattering records fail before replacement', async ({page}) => {
  await page.click('[data-lang=en]'); await page.click('#sc-pin-1'); await system(page,'box');
  await open(page,'workspace-files'); await action(page,'workspace-save'); const raw = await download(page);
  let prompts = 0; page.on('dialog', d => { prompts++; return d.dismiss(); });
  for (const mutate of [
    (s:any) => s.active.selected.T = 0,
    (s:any) => s.active.run.points[1].r.im += 0.1,
    (s:any) => s.active.run.points.pop(),
    (s:any) => s.active.run.potential.width = 0,
    (s:any) => s.panels[0].pinned.selected.phaseT = null,
    (s:any) => s.panels[1].id = s.panels[0].id,
    (s:any) => s.opened.push('unknown'),
    (s:any) => s.active.run.count = 1000000,
  ]) {
    const w = JSON.parse(raw); mutate(w.scattering);
    await upload(page,JSON.stringify(w)); await expect(page.locator('#file-status')).toContainText('Invalid');
    expect(await download(page) === raw).toBe(true); expect(await saved(page) === raw).toBe(true);
  }
  expect(prompts).toBe(0);
});
