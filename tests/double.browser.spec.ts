import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const v3 = 'quantum-lab-workspace-v3', slot = 'quantum-lab-workspace-v5';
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
  await page.goto('/?system=scattering&experiment=double');
  expect(await (await manifest).json()).toEqual(JSON.parse(await readFile('dist/source.json','utf8')));
  await expect(page.locator('script[src$="main.js"]')).toHaveCount(1);
  await expect(page.locator('pre code')).toBeAttached();
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });
const mode = (p: Page,name: string) => p.selectOption('#experiment-select',name);
const state = (p: Page,i: number) => p.selectOption('#double-state',String(i));
async function apply(p: Page,d: number,g: number) {
  await p.fill('#double-depth',String(d)); await p.fill('#double-gap',String(g));
  await p.click('#double-apply');
}

test('double-well entry, parity, odd onset and a close pair',async ({page},info) => {
  const result = page.locator('#double-result'), status = page.locator('#double-status');
  await expect(page.locator('html')).toHaveAttribute('lang','mn');
  await expect(page.locator('#experiment-select')).toHaveValue('double');
  await expect(page.locator('#double-state')).toHaveValue('0');
  await expect(page.locator('#sc-layout details[open]')).toHaveCount(0);
  await expect(page.locator('#double-apply')).toBeInViewport({ratio:1});
  await expect(result).toBeInViewport({ratio:1});
  await expect(result).toContainText('ΔE = 0.3197629');
  await expect(result).toContainText('сондгой');
  await expect(page.locator('#sc-results svg')).toHaveCount(3);
  await page.screenshot({path:info.outputPath('first.png')});
  await page.click('[data-lang=en]');
  await expect(result).toBeInViewport({ratio:1});
  await page.locator('#double-state').focus(); await page.keyboard.press('ArrowDown');
  await expect(page.locator('#double-state')).toBeFocused();
  await expect(page.locator('#double-state')).toHaveValue('1');
  if (info.project.use.hasTouch) await page.tap('#double-pin-2');
  else await page.click('#double-pin-2');
  await apply(page,0.5,1);
  await expect(status).toContainText('Switched to the even state');
  await expect(page.locator('#double-state option')).toHaveCount(1);
  await expect(result).not.toContainText('ΔE');
  await expect(page.locator('#double-panel-2')).toContainText('Pinned');
  await expect(page.locator('#double-panel-2')).toContainText('odd');
  const onset = 2/Math.tan(1);
  await apply(page,0.5,onset); await expect(status).toContainText('At onset');
  await apply(page,0.5,onset+1e-15);
  await expect(page.locator('#double-status[role=alert]')).toContainText('Too close');
  await apply(page,0.5,2); await state(page,1); await expect(result).toContainText('0.1228385');
  await apply(page,4,6);
  await expect(result).toContainText('0.000003415197');
  await expect(page.locator('#double-panel-1')).toContainText('overlapping lines');
  await page.locator('#double-view > summary').focus(); await page.keyboard.press('Enter');
  const before = JSON.parse(await download(page)).double.active;
  await page.selectOption('#double-margin','8'); await page.selectOption('#double-samples','256');
  expect(JSON.parse(await download(page)).double.active).toEqual({...before,margin:8,samples:256});
  await page.fill('#double-gap','');
  await expect(page.locator('#double-warning')).toContainText('Unapplied');
  await page.click('#double-apply');
  await expect(page.locator('#double-warning')).toContainText('Previous result retained');
  await expect(result).toContainText('0.000003415197');
  await open(page,'double-method');
  const m=JSON.parse(await readFile('dist/source.json','utf8')), excerpt=m.snippets['double-match'];
  const source=await readFile('src/double-well.ts','utf8');
  expect(excerpt.sourceHash).toBe(createHash('sha256').update(source).digest('hex'));
  expect(excerpt.code).toBe(source.split('\n').slice(excerpt.startLine-1,excerpt.endLine).join('\n'));
  expect(await page.locator('#double-method pre code').textContent()).toBe(excerpt.code);
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBe(true);
});

test('independent potential sessions, comparison pins and v5 browser and portable replay', async ({page},info)=>{
  await page.click('[data-lang=en]'); await mode(page,'stationary');
  await page.selectOption('#sc-kind','step'); await page.fill('#sc-strength','1.5');
  await page.fill('#sc-energy','2'); await page.click('#sc-apply');
  await mode(page,'bound'); await page.fill('#well-depth','5'); await page.click('#well-apply');
  await page.selectOption('#well-level','2');
  await mode(page,'double'); await page.click('#double-pin-2'); await page.click('#double-feature-2');
  await state(page,1); await page.click('#sc-add'); await page.selectOption('#double-tool-4','wave');
  await page.locator('#sc-results').screenshot({path:info.outputPath('comparison.png')});
  await apply(page,2,2); await page.click('#double-collapse-3');
  await open(page,'double-check'); await open(page,'double-method'); await open(page,'hash-double-match');
  await page.fill('#double-depth','');
  await mode(page,'stationary'); await expect(page.locator('#current-summary')).toContainText('0.888889');
  await mode(page,'bound'); await expect(page.locator('#well-level')).toHaveValue('2');
  await mode(page,'double'); await system(page,'qubit'); await system(page,'scattering');
  await expect(page.locator('#double-state')).toHaveValue('1');
  const raw=await download(page), w=JSON.parse(raw);
  expect(w.schemaVersion).toBe(5);
  expect(w.double.panels[0].pinned.selected).toBe(0);
  expect(w.double.active.run.source.hash).toBe(w.provenance.numericalSourceHashes['src/double-well.ts']);
  await action(page,'workspace-save'); expect(await saved(page)===raw).toBe(true);
  const svg=await download(page,'export-figure'), csv=await download(page,'export-data');
  for (const text of ['Double-well splitting','Pinned','Wavefunction','g = 1','even']) expect(svg).toContain(text);
  for (const text of ['hbar=m=1','Full-line norm','solverSource','odd_minus_even','P_gap','P_omitted']) expect(csv).toContain(text);
  const row=csv.split('\n').find(line=>line.startsWith('odd,1,'))!.split(',');
  expect(+row[3]).toBeCloseTo(0.080642625267048,12); expect(+row[5]).toBe(2);
  await upload(page,await download(page,'export-setup'));
  await expect(page.locator('#file-status')).toContainText('setup file');
  await page.reload(); await expect(page.locator('pre code')).toBeAttached();
  await open(page,'workspace-files'); accept(page); await action(page,'workspace-restore');
  expect(await download(page)===raw).toBe(true);
  await system(page,'box'); await page.click('[data-lang=mn]');
  accept(page); await upload(page,raw); await expect(page.locator('#file-status')).toContainText('Арван');
  await expect(page.locator('#double-depth')).toHaveValue('');
  await expect(page.locator('#double-panel-3 svg')).toHaveCount(0);
  await expect(page.locator('#double-check')).toHaveAttribute('open','');
  await expect(page.locator('#hash-double-match')).toHaveAttribute('open','');
  expect(await download(page)===raw).toBe(true);
  await page.locator('#sc-results').screenshot({path:info.outputPath('restored.png')});
});

test('migrate a v3 browser slot or file with near-onset pins and a blank draft',async({page})=>{
  await mode(page,'bound'); await page.fill('#well-depth',String(Math.PI**2/2+1e-10));
  await page.click('#well-apply');await page.selectOption('#well-level','2');await page.click('#well-pin-2');
  await page.fill('#well-width','');
  const old=JSON.parse(await download(page));delete old.double; delete old.resonance;
  if (old.provenance.numericalSourceHashes) delete old.provenance.numericalSourceHashes['src/double-barrier.ts'];
  old.schemaVersion=3;
  delete old.provenance.numericalSourceHashes['src/double-well.ts'];
  const raw=JSON.stringify(old);
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[v3,raw]);
  await mode(page,'double'); await apply(page,4,6);
  let prompt='';
  page.once('dialog',d=>{prompt=d.message();return d.accept();});
  await action(page,'workspace-restore');
  expect(prompt).toContain('Арван');expect(prompt).toContain('D = 2, g = 1');
  const migrated=JSON.parse(await download(page));
  expect(migrated).toEqual({...old,schemaVersion:5,resonance:migrated.resonance,double:migrated.double});
  expect(migrated.double.active.run.gap).toBe(1);
  await action(page,'workspace-save');await mode(page,'double');await apply(page,4,6);
  accept(page);await action(page,'workspace-v3');expect(JSON.parse(await download(page))).toEqual(migrated);
  await page.click('[data-lang=en]'); accept(page);await upload(page,raw);
  await expect(page.locator('#file-status')).toContainText('Restored all eleven');
  expect(JSON.parse(await download(page))).toEqual(migrated);
  expect(await saved(page,v3)===raw).toBe(true);
});

test('refuse corrupt inactive sessions and inconsistent pins without changing exports or seeded state',async({page})=>{
  await page.click('[data-lang=en]');await page.click('#double-pin-2');
  await apply(page,4,6);await state(page,1);await page.click('#double-pin-1');
  await system(page,'qubit');await action(page,'measure');
  const raw=await download(page);await action(page,'workspace-save');
  await action(page,'measure');const next=JSON.parse(await download(page)).qubit;
  accept(page);await upload(page,raw);await expect(page.locator('#file-status')).toContainText('Restored');
  const exports=['export-data','export-setup','export-figure'], before=[];
  for (const id of exports) before.push(await download(page,id));
  let prompts=0;page.on('dialog',d=>{prompts++;return d.dismiss()});
  for (const mutate of [
    (s:any)=>s.active.run.states.pop(),
    (s:any)=>s.active.run.splitting=0,
    (s:any)=>s.active.run.states[1].parity='even',
    (s:any)=>s.active.run.states[0].norm=0.9,
    (s:any)=>s.active.run.states[1].tailMass*=2,
    (s:any)=>s.active.selected=2,
    (s:any)=>s.panels[1].pinned.run.states[1].edge=0,
    (s:any)=>s.panels[1].pinned.run.states[1].decay=1,
    (s:any)=>s.panels[0].pinned.run.source.hash='f'.repeat(64),
    (s:any)=>s.panels[1].pinned.selected=-1,
  ]) {
    const bad=JSON.parse(raw); mutate(bad.double);
    await page.locator('#file-status').evaluate(e=>e.textContent='');
    await upload(page,JSON.stringify(bad));await expect(page.locator('#file-status')).toContainText('Invalid');
    expect(await saved(page)===raw).toBe(true);
  }
  expect(prompts).toBe(0);expect(await download(page)===raw).toBe(true);
  for(const [i,id] of exports.entries()) expect(await download(page,id)===before[i]).toBe(true);
  await action(page,'measure');expect(JSON.parse(await download(page)).qubit).toEqual(next);
});
