import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const v2 = 'quantum-lab-workspace-v2', slot = 'quantum-lab-workspace-v5';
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
  await page.goto('/?system=scattering&experiment=bound');
  expect(await (await manifest).json()).toEqual(JSON.parse(await readFile('dist/source.json','utf8')));
  await expect(page.locator('script[src$="main.js"]')).toHaveCount(1);
  await expect(page.locator('pre code')).toBeAttached();
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

const mode = (p: Page, name: string) => p.selectOption('#experiment-select',name);
const level = (p: Page, n: number) => p.selectOption('#well-level',String(n));
async function depth(p: Page, D: number) {
  await p.fill('#well-depth',String(D));
  await p.click('#well-apply');
}

test('finite well entry, two states, onset and executing source', async ({ page }, info) => {
  const result = page.locator('#well-result');
  await expect(page.locator('html')).toHaveAttribute('lang','mn');
  await expect(page.locator('#experiment-select')).toHaveValue('bound');
  await expect(page.locator('#sc-layout details[open]')).toHaveCount(0);
  await expect(page.locator('#well-apply')).toBeInViewport({ ratio: 1 });
  await expect(result).toBeInViewport({ ratio: 1 });
  await expect(result).toContainText('Түвшний тоо · 2');
  await expect(result).toContainText('9.768286%');
  await expect(page.locator('#sc-results svg')).toHaveCount(3);
  await page.screenshot({path: info.outputPath('default.png')});
  await page.click('[data-lang=en]');
  await expect(result).toBeInViewport({ratio:1});
  await page.locator('#well-level').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#well-level')).toBeFocused();
  await expect(result).toContainText('54.83516%');
  await expect(result).toContainText('Nodes 1');
  for (const text of await page.locator('.panel-binding').allTextContents()) expect(text).toContain('odd');
  if (info.project.use.hasTouch) await page.tap('#well-pin-3');
  else await page.click('#well-pin-3');
  await depth(page, Math.PI**2/2);
  await expect(page.locator('#well-threshold')).toContainText('excluded');
  await expect(result).toContainText('Levels · 2');
  await depth(page, Math.PI**2/2 + 1e-14);
  await expect(page.locator('#well-threshold[role=alert]')).toContainText('Too close');
  await depth(page,5); await level(page,2);
  await expect(result).toContainText('94.0004%');
  await expect(page.locator('#well-panel-3')).toContainText('Pinned');
  await expect(page.locator('#well-panel-2')).toContainText('Probability beyond plot');
  await page.locator('#well-view > summary').focus(); await page.keyboard.press('Enter');
  const before = JSON.parse(await download(page)).well.active;
  await page.selectOption('#well-radius','16'); await page.selectOption('#well-samples','384');
  expect(JSON.parse(await download(page)).well.active).toEqual({...before,radius:16,samples:384});
  await page.locator('#sc-results').screenshot({path: info.outputPath('tails.png')});
  await page.fill('#well-depth','');
  await expect(page.locator('#well-warning')).toContainText('Unapplied');
  await page.click('#well-apply');
  await expect(page.locator('#well-warning')).toContainText('Previous result retained');
  await expect(result).toContainText('94.0004%');
  await open(page,'well-method');
  const m = JSON.parse(await readFile('dist/source.json','utf8')), excerpt = m.snippets['well-matching'];
  const source = await readFile('src/finite-well.ts','utf8');
  expect(excerpt.sourceHash).toBe(createHash('sha256').update(source).digest('hex'));
  expect(excerpt.code).toBe(source.split('\n').slice(excerpt.startLine-1,excerpt.endLine).join('\n'));
  expect(await page.locator('#well-method pre code').textContent()).toBe(excerpt.code);
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test('separate applied results, pins, portable file, language and labelled exports', async ({page},info) => {
  await page.click('[data-lang=en]'); await mode(page,'stationary');
  await page.fill('#sc-energy','2.5'); await page.click('#sc-apply'); await page.click('#sc-pin-1');
  await mode(page,'bound'); await level(page,1); await page.click('#well-pin-2');
  await page.click('#well-feature-2'); await page.click('#well-collapse-3');
  await page.click('#sc-add'); await page.selectOption('#well-tool-4','density');
  await depth(page,5); await level(page,2); await open(page,'well-check'); await open(page,'well-method');
  await open(page,'hash-well-matching'); await page.fill('#well-width','');
  await mode(page,'stationary'); await expect(page.locator('#sc-energy')).toHaveValue('2.5');
  await mode(page,'bound'); await system(page,'box'); await system(page,'scattering');
  await expect(page.locator('#well-level')).toHaveValue('2');
  const raw = await download(page), w = JSON.parse(raw);
  expect(w.schemaVersion).toBe(5); expect(w.well.panels[0].pinned.selected).toBe(1);
  expect(w.well.active.run.source.hash).toBe(w.provenance.numericalSourceHashes['src/finite-well.ts']);
  await action(page,'workspace-save'); expect(await saved(page) === raw).toBe(true);
  const svg = await download(page,'export-figure'), csv = await download(page,'export-data');
  for (const label of ['Finite-well bound levels','Pinned','Wavefunction','D = 2','odd']) expect(svg).toContain(label);
  for (const label of ['hbar=m=1','length units','psi(0)>0','P_outside','P_omitted']) expect(csv).toContain(label);
  expect(+csv.split('\n').find(x=>x.startsWith('2,1,even,'))!.split(',')[9]).toBeCloseTo(0.94000402444,10);
  await upload(page,await download(page,'export-setup'));
  await expect(page.locator('#file-status')).toContainText('setup file');
  await page.reload(); await expect(page.locator('pre code')).toBeAttached();
  await open(page,'workspace-files'); accept(page); await action(page,'workspace-restore');
  expect(await download(page) === raw).toBe(true);
  await page.click('[data-lang=mn]'); await system(page,'qubit');
  accept(page); await upload(page,raw);
  await expect(page.locator('#file-status')).toContainText('Арван');
  await expect(page.locator('html')).toHaveAttribute('lang','mn');
  await expect(page.locator('#well-width')).toHaveValue('');
  await expect(page.locator('#well-panel-3 svg')).toHaveCount(0);
  await expect(page.locator('#well-check')).toHaveAttribute('open','');
  await expect(page.locator('#hash-well-matching')).toHaveAttribute('open','');
  expect(await download(page) === raw).toBe(true);
  await page.locator('#sc-results').screenshot({path:info.outputPath('restored.png')});
  await page.click('#well-remove-4'); await expect(page.locator('.panel')).toHaveCount(3);
});

test('v2 browser slot and file retain the independent scattering session',async ({page}) => {
  await page.click('[data-lang=en]'); await mode(page,'stationary'); await page.click('#sc-pin-1');
  await page.fill('#sc-energy','3'); await page.click('#sc-apply'); await page.fill('#sc-energy','');
  const old = JSON.parse(await download(page)); delete old.double; delete old.resonance;
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/double-barrier.ts'];
  delete old.well; delete old.potentialMode;
  old.schemaVersion = 2; delete old.provenance.numericalSourceHashes['src/finite-well.ts'];
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/double-well.ts'];
  const raw = JSON.stringify(old);
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[v2,raw]);
  await mode(page,'bound'); await depth(page,5);
  let prompt = '';
  page.once('dialog', d => { prompt=d.message(); return d.accept(); });
  await action(page,'workspace-restore');
  expect(prompt).toContain('well ground state'); expect(prompt).toContain('eleven experiments');
  const migrated = JSON.parse(await download(page));
  expect(migrated.well.active.run.depth).toBe(2);
  expect(migrated).toEqual({...old,schemaVersion:5,resonance:migrated.resonance,double:migrated.double,potentialMode:'stationary',well:migrated.well});
  await action(page,'workspace-save'); await mode(page,'bound'); await depth(page,5);
  accept(page); await action(page,'workspace-v2'); expect(JSON.parse(await download(page))).toEqual(migrated);
  accept(page); await upload(page,raw); await expect(page.locator('#file-status')).toContainText('Restored');
  expect(JSON.parse(await download(page))).toEqual(migrated);
  expect(await saved(page,v2) === raw).toBe(true);
});

test('reject corrupt inactive levels and pins before replacing or consuming a seed',async ({page}) => {
  await page.click('[data-lang=en]'); await page.click('#well-pin-1'); await level(page,1);
  await system(page,'qubit'); await action(page,'measure');
  const raw = await download(page); await action(page,'workspace-save');
  await action(page,'measure'); const next = JSON.parse(await download(page)).qubit;
  accept(page); await upload(page,raw); await expect(page.locator('#file-status')).toContainText('Restored');
  // A legitimate restore adds restoredFrom. Compare like-for-like around refusal.
  const csv = await download(page,'export-data'), setup = await download(page,'export-setup');
  const figure = await download(page,'export-figure');
  let dialogs = 0;
  page.on('dialog',d => {dialogs++;return d.dismiss();});
  for (const mutate of [
    (s:any)=>s.active.run.levels.pop(),
    (s:any)=>s.active.run.levels[0].parity='odd',
    (s:any)=>s.active.run.levels[1].energy=0,
    (s:any)=>s.active.run.levels[1].amplitude*=-1,
    (s:any)=>s.active.run.levels[0].edge=0,
    (s:any)=>s.active.run.levels[1].norm=0.5,
    (s:any)=>s.active.selected=2,
    (s:any)=>s.panels[0].pinned.selected=-1,
    (s:any)=>s.panels[0].pinned.run.source.hash='f'.repeat(64),
    (s:any)=>s.panels[0].pinned.run.levels[0].outside=0,
  ]) {
    const bad = JSON.parse(raw); mutate(bad.well);
    await page.evaluate(()=>{document.querySelector('#file-status')!.textContent='';});
    await upload(page,JSON.stringify(bad)); await expect(page.locator('#file-status')).toContainText('Invalid');
    expect(await saved(page) === raw).toBe(true);
  }
  expect(dialogs).toBe(0);
  expect(await download(page) === raw).toBe(true);
  expect(await download(page,'export-data') === csv).toBe(true);
  expect(await download(page,'export-setup') === setup).toBe(true);
  expect(await download(page,'export-figure') === figure).toBe(true);
  await action(page,'measure'); expect(JSON.parse(await download(page)).qubit).toEqual(next);
});
