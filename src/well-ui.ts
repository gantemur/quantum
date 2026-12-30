import { radii, samples, profile, omitted, type Level } from './finite-well.ts';
import { calculate, initialWell, panel, tools, type Binding, type Panel, type Source, type Tool, type Well } from './well-session.ts';
import { lineChart, type Series } from './plots.ts';
import type { DataExport } from './exports.ts';

let s = initialWell(), mn = true, local = true;
let failure: 'inputs' | 'accuracy' | null = null;
let source: Source = { revision: null, hash: null };
export function setSource(revision: string | null, hash: string | null) {
  source = { revision, hash };
  if (local) {
    s.active.run.source = source;
    for (const p of s.panels) if (p.pinned) p.pinned.run.source = source;
  }
}
const L = (a: string, b: string) => mn ? a : b;
const fmt = (x: number) => String(+x.toPrecision(7));
const parity = (l: Level) => l.parity === 'even' ? L('тэгш', 'even') : L('сондгой', 'odd');
const title = (t: Tool) => ({
  levels: L('Энергийн түвшин', 'Energy levels'), wave: L('Долгионы функц', 'Wavefunction'),
  density: L('Магадлалын нягт', 'Probability density'),
})[t];
const option = (k: string | number, v: string | number, text: string) =>
  `<option value="${k}" ${k === v ? 'selected' : ''}>${text}</option>`;
export const snapshot = () => s;
export function install(data: Well, migrated: boolean) {
  local = migrated;
  if (migrated) data.active.run.source = source;
  s = data;
  failure = null;
}
export function capture(app: HTMLElement) {
  s.opened = [...app.querySelectorAll<HTMLDetailsElement>('#sc-layout details[open]')].map(d => d.id);
}
export const isOpen = (id: string) => s.opened.includes(id);
const disclosure = (id: string, label: string, body: string, cls = 'advanced') =>
  `<details class="${cls}" id="well-${id}" ${isOpen('well-' + id) ? 'open' : ''}><summary>${label}<span aria-hidden="true">⌄</span></summary>${body}</details>`;

const current = (b: Binding) => b.run.levels[b.selected];
export function summary(b = s.active) {
  const l = current(b);
  return `n = ${l.n} · ${parity(l)} · E = ${fmt(l.energy)}`;
}
function applied(b: Binding) {
  return `#${b.run.id} · D = ${b.run.depth} · a = ${b.run.width} · ${summary(b)}`;
}
function warning() {
  if (failure === 'accuracy') return L('Язгуурын завсар эсвэл нарийвчлалыг баталж чадсангүй. Өмнөх үр дүн хэвээр.',
    'Bracketing or accuracy check failed. Previous result retained.');
  if (failure) return L('Утгын хязгаарыг шалгана уу. Өмнөх үр дүн хэвээр.', 'Check the input limits. Previous result retained.');
  if (+s.draft.depth !== s.active.run.depth || +s.draft.width !== s.active.run.width)
    return L('Засварыг хэрэглээгүй. Өмнөх тооцоог харуулж байна.', 'Unapplied edits. Showing the last calculation.');
  return '';
}
function controls() {
  const { run, selected, radius, samples: count } = s.active, l = current(s.active);
  const input = (key: 'depth' | 'width', label: string, min: number, max: number) =>
    `<label>${label}<input id="well-${key}" type="number" min="${min}" max="${max}" step="any" required value="${s.draft[key]}"></label>`;
  const unresolved = run.status === 'unresolved';
  const gap = run.depth - run.threshold;
  const threshold = unresolved ? L('Босгод хэт ойр тул дараагийн түвшнийг ялгах боломжгүй.', 'Too close to threshold to resolve the next level.')
    : run.status === 'edge' ? L('Яг босгон дээр E = 0 нь холбоост төлөв биш.', 'At threshold E = 0 is excluded.')
    : L('Дараагийн түвшин', 'Next level') + ' · D > ' + run.threshold;
  return `<aside class="controls" aria-label="${L('Өгөгдөл', 'Inputs')}"><section class="control-section sc-fields">
    <div class="sc-pair">${input('depth', L('Гүн D', 'Depth D'), 0.001, 50)}${input('width', L('Бүтэн өргөн a', 'Full width a'), 0.1, 6)}</div>
    <button id="well-apply" data-action="well-apply" class="primary full">${L('Тооцоолох', 'Calculate')}</button>
    <div id="well-warning" role="alert">${warning()}</div>
    <label>${L('Түвшин сонгох', 'Select level')}<select id="well-level">${run.levels.map(x =>
      option(x.n, selected, `n = ${x.n} · ${parity(x)}`)).join('')}</select></label>
    <div id="well-result" class="sc-result" role="status">
      <strong>${L('Түвшний тоо', 'Levels')} · ${run.levels.length}${unresolved ? ' + ?' : ''}</strong><br>E = ${fmt(l.energy)}<br>
      ${L('Нүхний гаднах магадлал', 'Outside probability')}<br><strong>${fmt(l.outside * 100)}%</strong> · ${L('Зангилаа', 'Nodes')} ${l.n}
    </div>
    <div id="well-threshold" ${unresolved ? 'role="alert"' : ''}>${threshold}${gap && fmt(run.depth) === fmt(run.threshold) ? ' · ΔD = ' + fmt(gap) : ''}</div>
    <small>ℏ = m = 1 · D 0.001–50 · a 0.1–6</small>
    ${disclosure('view', L('Зургийн муж ба нарийвчлал', 'Plot range & sampling'), `
      <label>${L('Хагас муж', 'Half-range')} L<select id="well-radius">${radii.map(r => option(r, radius, r + ' b')).join('')}</select></label>
      <label>${L('Цэгийн тоо', 'Samples')}<select id="well-samples">${samples.map(n => option(n, count, String(4*n+1))).join('')}</select></label>`)}
    ${disclosure('check', L('Тоон шалгалт', 'Diagnostics'), `<p>k = ${fmt(l.k)} · κ = ${fmt(l.decay)} · A = ${fmt(l.amplitude)}</p>
      <p>∫ |ψ|² dx = ${fmt(l.norm)} · P(|x| > b) = ${fmt(l.outside)}</p>
      <p>${L('Хоёр зах дахь хэмжээсгүй зөрүү', 'Scaled jumps at both edges')}<br>
      |Δψ|/A = ${fmt(Math.abs(l.valueJump))}<br>b|Δψ′|/A = ${fmt(Math.abs(l.slopeJump))}</p>`)}
  </section></aside>`;
}

function chart(p: Panel, b: Binding) {
  const l = current(b), edge = l.b, limit = edge * b.radius;
  const axis = { id: 'well-plot-' + p.id, ariaLabel: title(p.tool) + ' · ' + summary(b), xLabel: 'x' };
  const teal = '#087e77', amber = '#b25418', muted = '#6b8290';
  const sep: [number, number] = [NaN,NaN]; // pen up between disjoint segments
  if (p.tool === 'levels') {
    const D = b.run.depth, span = edge * 1.8;
    const segment = (e: number): Series['data'] => [[-edge,e],[edge,e]];
    const other = b.run.levels.filter(a => a !== l).flatMap(a => [...segment(a.energy), sep]);
    const lines: Series[] = [
      { label: 'V(x)', color: teal, data: [[-span,0],[-edge,0],[-edge,-D],[edge,-D],[edge,0],[span,0]] },
      { label: 'E = 0', color: muted, data: segment(0) },
    ];
    if (other.length) lines.push({ label: L('Бусад', 'Others'), color: muted, data: other });
    lines.push({ label: 'n = ' + l.n, color: amber, data: segment(l.energy) });
    return lineChart(lines, { ...axis, xRange: [-span,span], yRange: [-D*1.1,D*0.15], yLabel: 'E, V' });
  }
  const density = p.tool === 'density', label = density ? '|ψ|²' : 'ψ';
  const max = 1.15 * (density ? l.amplitude ** 2 : l.amplitude);
  const min = density ? 0 : -max;
  const data = profile(l,b.radius,b.samples);
  return lineChart([
    { label, color: teal, data: data.map(({x,value}) => [x, density ? value ** 2 : value]) },
    { label: '±b', color: amber, data: [[-edge,min],[-edge,max],sep,[edge,min],[edge,max]] },
  ], { ...axis, xRange: [-limit,limit], yRange: [min,max], yLabel: label });
}
function display(p: Panel) {
  const b = p.pinned ?? s.active;
  const btn = (action: string, icon: string, label: string, disabled = false) =>
    `<button type="button" id="well-${action}-${p.id}" data-action="well-${action}" data-well="${p.id}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
  return `<article class="panel ${p.collapsed ? 'is-collapsed' : ''}" data-panel="well-${p.id}" id="well-panel-${p.id}">
    <header class="panel-header"><div class="panel-heading"><select class="tool-select" data-well-tool="${p.id}" id="well-tool-${p.id}" aria-label="${L('Самбар', 'Panel')} ${p.id}">
    ${tools.map(t => option(t, p.tool, title(t))).join('')}</select></div>
    <div class="panel-actions">
      ${btn('pin', p.pinned ? '●' : '○', p.pinned ? L('Суллах', 'Unpin') : L('Бэхлэх', 'Pin'))}
      ${btn('feature', '↖', L('Эхэнд зөөх', 'Move first'), s.panels[0] === p)}
      ${btn('collapse', p.collapsed ? '+' : '−', p.collapsed ? L('Дэлгэх', 'Expand') : L('Хураах', 'Collapse'))}
      ${btn('remove', '×', L('Хасах', 'Remove'), s.panels.length === 1)}
    </div></header>
    <div class="panel-binding">${p.pinned ? L('Бэхэлсэн', 'Pinned') + ' · ' : ''}${applied(b)}</div>
    ${p.collapsed ? '' : `<div class="panel-body">${chart(p, b)}${caption(p, b)}</div>`}</article>`;
}

function caption(p: Panel, b: Binding) {
  const l = current(b);
  if (p.tool === 'levels') return `<small>${L('Тасралтгүй спектрийн зах', 'Continuum edge')} E = 0 · ${L('Сонгосон түвшин', 'Selected level')} n = ${l.n}</small>`;
  return `<small>${L('Зургийн гаднах магадлал', 'Probability beyond plot')} · P(|x| > ${fmt(l.b*b.radius)}) = ${fmt(omitted(l,b.radius))}</small>`;
}

export function render(language: string, code: (id: string, label: string) => string) {
  mn = language === 'mn';
  return `<div id="sc-layout"><div class="lab-layout">${controls()}<section class="workspace" id="sc-workspace" tabindex="-1">
    <div id="sc-results"><div class="panel-deck">${s.panels.map(display).join('')}</div></div>
    <button class="secondary" id="sc-add" data-action="well-add" ${s.panels.length === 4 ? 'disabled' : ''}>+ ${L('Самбар нэмэх', 'Add panel')}</button>
    <p>${L('Тэгш төлөвт ψ(0) > 0, сондгой төлөвт ψ′(0) > 0. Нормыг бүх шулуун дээр тооцно.',
      'Even states have ψ(0) > 0 and odd states have ψ′(0) > 0. Normalization covers the whole line.')}</p></section></div>
    <section class="learning">
    ${disclosure('math', L('Математик', 'Mathematics'), `<p>b = a/2 · V(|x| &lt; b) = −D · V(|x| ≥ b) = 0.</p>
      <p>${L('Сарнилын [0,a] мужийг зүүн тийш b зайд шилжүүлэв. −D < E < 0 үед түвшин дискрет, гадна талд ψ экспоненциалаар буурна. E > 0 үед сарнилын энерги тасралтгүй.',
        'Shift the scattering interval [0,a] left by b. Discrete levels have −D < E < 0 and exponential tails. Positive energies form the scattering continuum.')}</p>
      <p>k = √(2(E+D)), κ = √(−2E), z = kb, ρ = b√(2D).</p>
      <p>${L('Тэгш', 'Even')} · A cos(kx), k tan z = κ. ${L('Сондгой', 'Odd')} · A sin(kx), −k cot z = κ.</p>
      <p>ψ(±(b+s)) = ψ(±b) exp(−κs), s ≥ 0. P(|x| > b) = |ψ(b)|²/κ.</p>`, 'lesson')}
    ${disclosure('method', L('Арга ба код', 'Method and code'), `<p>${L(
      'nπ/2 < ρ үед нэг шийд байна. φ = z − nπ/2 өнцгийг (0, π/2) завсарт хуваах аргаар олно. Босготой тэнцвэл түвшин үүсэхгүй. Маш ойр утгад анхааруулга өгнө.',
      'Each branch with nπ/2 < ρ has one root. Bisect φ = z − nπ/2 on (0, π/2). Equality excludes the level. Nearby unresolved cases carry a warning.')}</p>
      <p>E = −D sin²φ · A⁻² = b(1 + sin(2φ)/(2z)) + cos²φ/κ.</p>
      <p>${L('Дээд хязгаар нь 20 түвшин, нэг зурагт 1537 цэг. Зургийн муж нормд нөлөөлөхгүй.',
        'At most 20 levels and 1537 samples per plot. The plot range leaves the norm unchanged.')}</p>
      ${code('well-matching', L('Язгуур олох', 'Root search'))}`, 'lesson')}
    ${disclosure('exercises', L('Дасгал', 'Exercises'), `<p>${L(
      'D = a = 2 үед n = 0 төлөвийн нягтыг бэхэл. n = 1 төлөвийг сонгоод нягтын самбар нэм. Зангилааны тоо болон гаднах магадлалыг харьцуул. Аль нь илүү хол тархах вэ?',
      'At D = a = 2 pin the n = 0 density, select n = 1 and add a density panel. Compare nodes and outside probabilities. Which state extends farther?')}</p>
      <p>${L('a = 2 хэвээр байг. D = π²/2 орчимд түвшний тоог таамагла. D = 4.93 ба 5 дээр тооцоод шинэ төлөвийн тэгш хэмийг шалга.',
        'Keep a = 2. Predict the count near D = π²/2. Calculate at 4.93 and 5 and check the parity of the new state.')}</p>`, 'lesson')}
    ${disclosure('project', L('Төсөл', 'Projects'), `<p>${L(
      'D = 5, a = 2, n = 2 үед зургийн мужийг тэл. Гадна үлдсэн магадлалын хүснэгт гаргаж, энергийг яагаад өөрчлөхгүйг тайлбарла.',
      'For D = 5, a = 2 and n = 2 widen the plot. Tabulate omitted probability and explain why the energy stays fixed.')}</p>`, 'lesson')}
    </section></div>`;
}

export function edit(input: HTMLInputElement, app: HTMLElement) {
  if (input.id === 'well-depth') s.draft.depth = input.value;
  else if (input.id === 'well-width') s.draft.width = input.value;
  else return;
  failure = null;
  app.querySelector('#well-warning')!.textContent = warning();
}
export function change(input: HTMLInputElement | HTMLSelectElement) {
  if (input.id === 'well-level') s.active = { ...s.active, selected: +input.value };
  else if (input.id === 'well-radius') s.active = { ...s.active, radius: +input.value };
  else if (input.id === 'well-samples') s.active = { ...s.active, samples: +input.value };
  else if (input.dataset.wellTool) s.panels.find(p => p.id === Number(input.dataset.wellTool))!.tool = input.value as Tool;
  else return false;
  return true;
}
export function click(target: HTMLButtonElement) {
  const p = s.panels.find(p => p.id === Number(target.dataset.well));
  switch (target.dataset.action) {
    case 'well-apply': {
      try {
        const run = calculate(+s.draft.depth, +s.draft.width, s.active.run.id + 1, source);
        s.active = { ...s.active, run, selected: Math.min(s.active.selected, run.levels.length - 1) };
        failure = null;
      } catch (e) { failure = e instanceof RangeError ? 'inputs' : 'accuracy'; }
      break;
    }
    case 'well-add':
      if (s.panels.length < 4) {
        const tool = tools.find(t => !s.panels.some(q => q.tool === t && !q.pinned)) ?? 'density';
        s.panels.push(panel(s.nextPanel++, tool));
      }
      break;
    case 'well-remove': if (p && s.panels.length > 1) s.panels = s.panels.filter(q => q !== p); break;
    case 'well-feature': if (p) s.panels = [p, ...s.panels.filter(q => q !== p)]; break;
    case 'well-collapse': if (p) p.collapsed = !p.collapsed; break;
    case 'well-pin': if (p) p.pinned = p.pinned ? null : s.active; break;
  }
}

function metadata(b: Binding) {
  const { id, method, depth, width, threshold, status, source } = b.run;
  return { system: 'scattering', experiment: 'bound', resultId: id, method, solverSource: source,
    units: 'reduced, hbar=m=1, a and x in length units, D and E in energy units',
    convention: 'V=-D for |x|<a/2, zero outside. Real even psi(0)>0, odd slope(0)>0. Full-line norm.',
    depth, width, threshold, status, selected: current(b), halfRange: current(b).b*b.radius,
    samples: 4*b.samples+1, omitted: omitted(current(b), b.radius) };
}
export function setup() { return { ...metadata(s.active), draft: s.draft }; }
export function figure(id: string) {
  const p = s.panels.find(q => 'well-' + q.id === id)!;
  return { ...metadata(p.pinned ?? s.active), tool: p.tool, pinned: !!p.pinned };
}
export function csv(): DataExport {
  const b = s.active;
  return { metadata: metadata(b),
    columns: ['n','selected','parity','E','k','kappa','A','psi_b','nodes','P_outside','norm','jump_psi_over_A','b_jump_slope_over_A','P_omitted'],
    rows: b.run.levels.map(l => [l.n, Number(l.n === b.selected), l.parity, l.energy, l.k, l.decay,
      l.amplitude, l.edge, l.n, l.outside, l.norm, l.valueJump, l.slopeJump, omitted(l,b.radius)]) };
}
