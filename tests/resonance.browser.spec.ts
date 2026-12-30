import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const v4 = 'quantum-lab-workspace-v4', slot = 'quantum-lab-workspace-v5';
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
  await page.goto('/?system=scattering&experiment=resonance');
  expect(await (await manifest).json()).toEqual(JSON.parse(await readFile('dist/source.json','utf8')));
  await expect(page.locator('script[src$="main.js"]')).toHaveCount(1);
  await expect(page.locator('pre code')).toBeAttached();
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });
const mode = (p: Page,name: string) => p.selectOption('#experiment-select',name);
async function apply(p:Page,H:number,g:number,E:number) {
  await p.fill('#res-height',String(H)); await p.fill('#res-gap',String(g));
  await p.fill('#res-energy',String(E)); await p.click('#res-apply');
}

test('direct transmission entry, full and local scans, phase and unresolved cases',async ({page},info)=>{
  const result=page.locator('#res-result'), status=page.locator('#res-status'), button=page.locator('#res-first');
  await expect(page.locator('html')).toHaveAttribute('lang','mn');
  await expect(page.locator('#experiment-select')).toHaveValue('resonance');
  await expect(page.locator('#sc-layout details[open]')).toHaveCount(0);
  await expect(result).toContainText('T = 0.01530968'); await expect(result).toBeInViewport({ratio:1});
  await expect(button).toBeInViewport({ratio:1});
  await expect(page.locator('#sc-results svg')).toHaveCount(4);
  await page.screenshot({path:info.outputPath('first-mn.png')});
  await page.click('[data-lang=en]');
  await expect(result).toBeInViewport({ratio:1}); await expect(status).toContainText('Coarse');
  await page.screenshot({path:info.outputPath('first-en.png')});
  if(info.project.use.hasTouch) await button.tap();
  else { await button.focus(); await page.keyboard.press('Enter'); await expect(button).toBeFocused(); }
  await expect(result).toContainText('T = 1');
  await expect(page.locator('#res-peak')).toContainText('0.03266824');
  await expect(status).toContainText('resolves');
  await open(page,'res-view'); await open(page,'res-check');
  await expect(page.locator('#res-check')).toContainText('arg r = undefined');
  await page.locator('#res-focus').focus();await page.keyboard.press('ArrowDown');
  await expect(page.locator('#res-focus')).toBeFocused();await expect(status).toContainText('incomplete');
  await apply(page,0,4,4); await expect(status).toContainText('Flat');
  await apply(page,4,0,1); await expect(status).toContainText('No confirmed');
  await apply(page,.15,4,.1); await expect(status).toContainText('incomplete');
  await apply(page,4,4,4); await expect(status).toContainText('Coarse');
  await button.click(); await expect(page.locator('#res-peak')).toContainText('0.00048554');
  await expect(page.locator('#res-check')).toContainText('0.4785612');
  await page.selectOption('#res-span','0.25'); await expect(status).toContainText('Truncated');
  await page.selectOption('#res-span','2');
  const before=JSON.parse(await download(page)).resonance.active;
  await page.selectOption('#res-count','801'); await page.click('[data-lang=mn]');await page.click('[data-lang=en]');
  const active=JSON.parse(await download(page)).resonance.active;
  expect(active.selected).toEqual(before.selected); expect(active.run).toEqual(before.run);
  await page.fill('#res-gap',''); await page.click('#res-apply');
  await expect(page.locator('#res-warning')).toContainText('Previous result retained');
  expect(JSON.parse(await download(page)).resonance.active).toEqual(active);
  await open(page,'res-method');
  const m=JSON.parse(await readFile('dist/source.json','utf8')), excerpt=m.snippets['resonance-match'];
  const source=await readFile('src/double-barrier.ts','utf8');
  expect(excerpt.sourceHash).toBe(createHash('sha256').update(source).digest('hex'));
  expect(excerpt.code).toBe(source.split('\n').slice(excerpt.startLine-1,excerpt.endLine).join('\n'));
  expect(await page.locator('#res-method pre code').textContent()).toBe(excerpt.code);
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBe(true);
});

test('pinned comparison, off-mesh narrow resonance and browser and portable replay',async ({page},info)=>{
  await page.click('[data-lang=en]');await page.click('#res-pin-1');
  await apply(page,4,4,1);await page.click('#res-first');await open(page,'res-view');
  await page.selectOption('#res-count','401');await page.fill('#res-energy','0.2216250123');
  await page.click('#res-inspect');await open(page,'res-check');
  await page.locator('#res-fields').screenshot({path:info.outputPath('refinement.png')});
  await page.locator('#res-panel-4').screenshot({path:info.outputPath('phase.png')});
  await page.click('#res-pin-4');await page.click('#res-collapse-2');
  await open(page,'res-method');await open(page,'hash-resonance-match');await page.fill('#res-height','');
  await mode(page,'stationary');await expect(page.locator('#sc-energy')).toHaveValue('1');
  await mode(page,'bound');await expect(page.locator('#well-level')).toHaveValue('0');
  await mode(page,'double');await page.selectOption('#double-state','1');await page.click('#double-pin-2');
  await mode(page,'resonance');
  const raw=await download(page), w=JSON.parse(raw), a=w.resonance.active;
  expect(w.schemaVersion).toBe(5); expect(a.selected.E).toBe(.2216250123);
  expect(a.selected.T).toBeGreaterThan(.99);expect(a.view.status).toBe('resolved');
  expect(a.run.source.hash).toBe(w.provenance.numericalSourceHashes['src/double-barrier.ts']);
  await action(page,'workspace-save');expect(await saved(page)===raw).toBe(true);
  const svg=await download(page,'export-figure'), csv=await download(page,'export-data');
  for(const label of ['Double-barrier resonance','Pinned','Transmission','H = 2','g = 2','E = 1']) expect(svg).toContain(label);
  for(const label of ['hbar=m=1','solverSource','arg_t_rad','R_plus_T_minus_1','amplification']) expect(csv).toContain(label);
  const rows=csv.split('\n').filter(l=>/^\d/.test(l));
  expect(rows.length).toBe(402);expect(rows.filter(l=>l.startsWith('0.2216250123,1,'))).toHaveLength(1);
  await info.attach('applied.csv',{body:csv,contentType:'text/csv'});
  await info.attach('pinned.svg',{body:svg,contentType:'image/svg+xml'});
  await upload(page,await download(page,'export-setup'));await expect(page.locator('#file-status')).toContainText('setup file');
  await page.reload();await expect(page.locator('pre code')).toBeAttached();await open(page,'workspace-files');
  accept(page);await action(page,'workspace-restore');expect(await download(page)===raw).toBe(true);
  await expect(page.locator('#res-panel-1')).toContainText('Pinned');
  await mode(page,'double');await expect(page.locator('#double-state')).toHaveValue('1');
  await system(page,'box');await page.click('[data-lang=mn]');accept(page);await upload(page,raw);
  await expect(page.locator('#file-status')).toContainText('Арван нэгэн');
  await expect(page.locator('#res-height')).toHaveValue('');await expect(page.locator('#res-energy')).toHaveValue('0.2216250123');
  await expect(page.locator('#res-panel-2 svg')).toHaveCount(0);
  await expect(page.locator('#hash-resonance-match')).toHaveAttribute('open','');
  await expect(page.locator('#res-panel-4')).toContainText('Бэхэлсэн');
  expect(await download(page)===raw).toBe(true);
  await page.locator('#sc-results').screenshot({path:info.outputPath('restored.png')});
});

test('migrate v4 from browser or file with distinct double-well pins and weak binding',async({page})=>{
  await mode(page,'double');await page.selectOption('#double-state','1');await page.click('#double-pin-1');
  await page.fill('#double-depth','.5');await page.fill('#double-gap',String(2/Math.tan(1)+1e-6));
  await page.click('#double-apply');await page.click('#double-pin-2');await page.fill('#double-depth','');await open(page,'double-check');
  const old=JSON.parse(await download(page));delete old.resonance;old.schemaVersion=4;
  delete old.provenance.numericalSourceHashes['src/double-barrier.ts'];
  const raw=JSON.stringify(old);
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[v4,raw]);await mode(page,'resonance');await apply(page,4,4,3);
  let prompt='';
  page.once('dialog',d=>{prompt=d.message();return d.accept();});await action(page,'workspace-restore');
  expect(prompt).toContain('Арван нэгэн');expect(prompt).toContain('H = 2, g = 2, E = 1');
  const migrated=JSON.parse(await download(page));
  expect(migrated).toEqual({...old,schemaVersion:5,resonance:migrated.resonance});
  expect(migrated.resonance.active.selected.E).toBe(1);await action(page,'workspace-save');
  await mode(page,'resonance');accept(page);await action(page,'workspace-v4');
  expect(JSON.parse(await download(page))).toEqual(migrated);
  await page.click('[data-lang=en]');page.once('dialog',d=>{prompt=d.message();return d.accept()});await upload(page,raw);
  await expect(page.locator('#file-status')).toContainText('Restored all eleven');
  expect(prompt).toContain('double barrier');expect(prompt).not.toContain('even double-well');
  expect(JSON.parse(await download(page))).toEqual(migrated);
  expect(await saved(page,v4)===raw).toBe(true);
});

test('refuse corrupt inactive sessions and inconsistent pins without changing exports or seeded state',async({page})=>{
  await page.click('[data-lang=en]');await page.click('#res-pin-2');
  await apply(page,4,4,1);await page.click('#res-first');await page.click('#res-pin-1');
  await system(page,'qubit');await action(page,'measure');
  const raw=await download(page);await action(page,'workspace-save');
  await action(page,'measure');const next=JSON.parse(await download(page)).qubit;
  accept(page);await upload(page,raw);await expect(page.locator('#file-status')).toContainText('Restored');
  const exports=['export-data','export-setup','export-figure'], before=[];
  for (const id of exports) before.push(await download(page,id));
  let prompts=0;page.on('dialog',d=>{prompts++;return d.dismiss()});
  for (const mutate of [
    (s:any)=>s.active.selected.transmitted=-1,
    (s:any)=>s.active.run.peaks[0].width*=2,
    (s:any)=>s.active.run.peaks.pop(),
    (s:any)=>s.active.selected.E=.22,
    (s:any)=>s.active.selected.phaseT=0,
    (s:any)=>s.active.view.step*=2,
    (s:any)=>s.active.view.status='free',
    (s:any)=>s.panels[1].pinned.selected.forward.re=0,
    (s:any)=>s.panels[0].pinned.run.source.hash='f'.repeat(64),
    (s:any)=>s.panels[1].pinned.run.peaks[0].center+=.01,
  ]) {
    const bad=JSON.parse(raw); mutate(bad.resonance);
    await page.locator('#file-status').evaluate(e=>e.textContent='');
    await upload(page,JSON.stringify(bad));await expect(page.locator('#file-status')).toContainText('Invalid');
    expect(await saved(page)===raw).toBe(true);
  }
  expect(prompts).toBe(0);expect(await download(page)===raw).toBe(true);
  for(const [i,id] of exports.entries()) expect(await download(page,id)===before[i]).toBe(true);
  await action(page,'measure');expect(JSON.parse(await download(page)).qubit).toEqual(next);
});
