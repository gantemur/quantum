import { margins, samples, profile, omitted,            } from './double-well.js';
import { calculate, initialDouble, panel, tools,                                                               } from './double-session.js';
import { lineChart,             } from './plots.js';
                                               

let s = initialDouble(), mn = true, local = true;
let fallback = false;
let failure                               = null;
let source         = { revision: null, hash: null };
export function setSource(revision               , hash               ) {
  source = { revision, hash };
  if (local) {
    s.active.run.source = source;
    for (const p of s.panels) if (p.pinned) p.pinned.run.source = source;
  }
}
const L = (a        , b        ) => mn ? a : b;
const fmt = (x        ) => String(+x.toPrecision(7));
const parity = (l       ) => l.parity === 'even' ? L('тэгш', 'even') : L('сондгой', 'odd');
const title = (t      ) => ({
  levels: L('Энергийн түвшин', 'Energy levels'), wave: L('Долгионы функц', 'Wavefunction'),
  density: L('Магадлалын нягт', 'Probability density'),
})[t];
const option = (k                 , v                 , text        ) =>
  `<option value="${k}" ${k === v ? 'selected' : ''}>${text}</option>`;
export const snapshot = () => s;
export function install(data        , migrated         ) {
  local = migrated;
  if (migrated) data.active.run.source = source;
  s = data;
  fallback = false;
  failure = null;
}
export function capture(app             ) {
  s.opened = [...app.querySelectorAll                    ('#sc-layout details[open]')].map(d => d.id);
}
export const isOpen = (id        ) => s.opened.includes(id);
const disclosure = (id        , label        , body        , cls = 'advanced') =>
  `<details class="${cls}" id="double-${id}" ${isOpen('double-' + id) ? 'open' : ''}><summary>${label}<span aria-hidden="true">⌄</span></summary>${body}</details>`;

const current = (b         ) => b.run.states[b.selected];
const energy = (x        ) => String(+x.toPrecision(9));
const pointCount = (b         ) => (b.run.gap ? 6 : 4) * b.samples + 1;

export function summary(b = s.active) {
  const selected = current(b);
  return `${parity(selected)} · E = ${energy(selected.energy)}` +
    (b.run.splitting === null ? '' : ' · ΔE = ' + fmt(b.run.splitting));
}
function applied(b         ) {
  return `#${b.run.id} · D = ${b.run.depth} · g = ${b.run.gap} · ${summary(b)}`;
}
function warning() {
  if (failure === 'accuracy') return L('Язгуур эсвэл нарийвчлалыг баталж чадсангүй. Өмнөх үр дүн хэвээр.',
    'Bracketing or accuracy check failed. Previous result retained.');
  if (failure) return L('Утгын хязгаарыг шалгана уу. Өмнөх үр дүн хэвээр.', 'Check the input limits. Previous result retained.');
  if (s.draft.gap === '' || +s.draft.gap !== s.active.run.gap || +s.draft.depth !== s.active.run.depth)
    return L('Засварыг хэрэглээгүй. Өмнөх тооцоог харуулж байна.', 'Unapplied edits. Showing the last calculation.');
  return '';
}
function status() {
  const kind = s.active.run.status;
  if (kind === 'pair') return '';
  const reason = kind === 'unresolved'
    ? L('Босгод хэт ойр тул сондгой төлөв байгаа эсэх нь тодорхойгүй.', 'Too close to onset to resolve the odd state.')
    : kind === 'edge' ? L('Босгон дээр E = 0 тул сондгой төлөв холбоост биш.', 'At onset the odd solution has E = 0 and does not bind.')
    : L('Зай хэт бага тул сондгой холбоост төлөв байхгүй.', 'The gap is too small to bind an odd state.');
  return reason + (fallback ? L(' Тэгш төлөвт шилжив.', ' Switched to the even state.') : '');
}

function controls() {
  const { run, selected, margin, samples: count } = s.active, l = current(s.active);
  const input = (key                 , label        , min        , max        ) =>
    `<label>${label}<input id="double-${key}" type="number" min="${min}" max="${max}" step="any" required value="${s.draft[key]}"></label>`;
  return `<aside class="controls" aria-label="${L('Өгөгдөл', 'Inputs')}"><section class="control-section sc-fields" id="double-fields">
    <div class="sc-pair">${input('depth', L('Гүн D', 'Depth D'), 0.5, 4)}${input('gap', L('Зай g', 'Gap g'), 0, 6)}</div>
    <small>${L('Нүх бүрийн өргөн', 'Each well has width')} 1 · ℏ = m = 1</small>
    <button id="double-apply" data-action="double-apply" class="primary full">${L('Тооцоолох', 'Calculate')}</button>
    <div id="double-warning" role="alert">${warning()}</div>
    <label>${L('Төлөв сонгох', 'Select state')}<select id="double-state">${run.states.map((x,i) =>
      option(i, selected, parity(x) + ' · ' + L('Зангилаа', 'Nodes') + ' ' + i)).join('')}</select></label>
    <div id="double-result" class="sc-result" role="status">
      ${run.splitting === null ? '' : `<strong>ΔE = ${fmt(run.splitting)}</strong>`}
      ${run.states.map((x,i) => `<div aria-current="${i===selected}"><span>${i===selected?'▸ ':''}${parity(x)}</span><span>E = ${energy(x.energy)}</span></div>`).join('')}
    </div>
    <div id="double-status" role="${run.status === 'unresolved' ? 'alert' : 'status'}">${status()}</div>
    <small>${L('Завсрын магадлал', 'Gap probability')} · ${fmt(l.gapMass)}<br>D 0.5–4 · g 0–6</small>
    ${disclosure('view', L('Зургийн муж ба нарийвчлал', 'Plot range & sampling'), `
      <label>${L('Захын нэмэлт зай', 'Beyond each outer edge')}<select id="double-margin">${margins.map(r => option(r, margin, String(r))).join('')}</select></label>
      <label>${L('Цэгийн тоо', 'Samples')}<select id="double-samples">${samples.map(n => option(n, count, String(pointCount({ ...s.active, samples:n })))).join('')}</select></label>`)}
    ${disclosure('check', L('Тоон шалгалт', 'Diagnostics'), `<p>k = ${fmt(l.k)} · κ = ${fmt(l.decay)}</p>
      <p>∫ |ψ|² dx = ${fmt(l.norm)} · P(|x| > 1 + g/2) = ${fmt(l.tailMass)}</p>
      <p>${L('Гадна зах дахь уламжлалын зөрүү, сонгосон нэгжээр', 'Outer derivative jump in reduced units')} · |Δψ′| = ${fmt(Math.abs(l.jump))}</p>`)}
  </section></aside>`;
}

function chart(p       , b         ) {
  const l = current(b), h = l.h, w = h+1, limit = w + b.margin;
  const axis = { id: 'double-plot-' + p.id, ariaLabel: title(p.tool) + ' · ' + summary(b), xLabel: 'x' };
  const teal = '#087e77', amber = '#b25418', muted = '#6b8290';
  const sep                  = [NaN,NaN];
  if (p.tool === 'levels') {
    const D = b.run.depth, span = w + 1;
    const segment = (e        )                 => [[-w,e],[w,e]];
    const potential                    = [[-span,0],[-w,0],[-w,-D]];
    if (h) potential.push([-h,-D],[-h,0],[h,0],[h,-D]);
    potential.push([w,-D],[w,0],[span,0]);
    const lines           = [
      { label: 'V(x)', color: teal, data: potential },
      { label: 'E = 0', color: muted, data: segment(0) },
    ];
    const other = b.run.states[1-b.selected];
    if (other) lines.push({ label: parity(other), color: muted, data: segment(other.energy) });
    lines.push({ label: '▸ ' + parity(l), color: amber, data: segment(l.energy) });
    return lineChart(lines, { ...axis, xRange: [-span,span], yRange: [-D*1.1,D*0.15], yLabel: 'E, V' });
  }
  const density = p.tool === 'density', label = density ? '|ψ|²' : 'ψ';
  const data = profile(l,b.margin,b.samples);
  const peak = Math.max(...data.map(z=>Math.abs(z.value)));
  const max = 1.15 * (density ? peak**2 : peak), min = density ? 0 : -max;
  const edges = h ? [-w,-h,h,w] : [-w,w];
  return lineChart([
    { label, color: teal, data: data.map(({x,value}) => [x, density ? value ** 2 : value]) },
    { label: L('Нүхний зах', 'Well edges'), color: amber,
      data: edges.flatMap((x)                    => [[x,min],[x,max],sep]) },
  ], { ...axis, xRange: [-limit,limit], yRange: [min,max], yLabel: label });
}
function display(p       ) {
  const b = p.pinned ?? s.active;
  const btn = (action        , icon        , label        , disabled = false) =>
    `<button type="button" id="double-${action}-${p.id}" data-action="double-${action}" data-double="${p.id}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
  return `<article class="panel ${p.collapsed ? 'is-collapsed' : ''}" data-panel="double-${p.id}" id="double-panel-${p.id}">
    <header class="panel-header"><div class="panel-heading"><select class="tool-select" data-double-tool="${p.id}" id="double-tool-${p.id}" aria-label="${L('Самбар', 'Panel')} ${p.id}">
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

function caption(p       , b         ) {
  const l = current(b);
  if (p.tool === 'levels') return `<small>${L('Тасралтгүй спектрийн зах E = 0. Шугам давхцвал дээрх энергийн утгуудыг харна уу.',
    'Continuum edge E = 0. For overlapping lines read the energies above.')}</small>`;
  return `<small>${L('Зургийн гаднах магадлал', 'Probability beyond plot')} · P(|x| > ${fmt(l.h+1+b.margin)}) = ${fmt(omitted(l,b.margin))}</small>`;
}

export function render(language        , code                                       ) {
  mn = language === 'mn';
  return `<div id="sc-layout"><div class="lab-layout">${controls()}<section class="workspace" id="sc-workspace" tabindex="-1">
    <div id="sc-results"><div class="panel-deck">${s.panels.map(display).join('')}</div></div>
    <button class="secondary" id="sc-add" data-action="double-add" ${s.panels.length === 4 ? 'disabled' : ''}>+ ${L('Самбар нэмэх', 'Add panel')}</button>
    <p>${L('Тэгш төлөвт ψ(0) > 0, сондгой төлөвт ψ′(0) > 0. Нормыг бүх шулуун дээр тооцно.',
      'Even states have ψ(0) > 0 and odd states have ψ′(0) > 0. Normalization covers the whole line.')}</p></section></div>
    <section class="learning">
    ${disclosure('math', L('Математик', 'Mathematics'), `<p>h = g/2 · V(h &lt; |x| &lt; h + 1) = −D.</p>
      <p>${L('Бусад мужид V = 0. g = 0 бол өргөн нь 2 нэг нүх болно. −D < E < 0 үед хоёр талд ψ экспоненциалаар буурна.',
        'Elsewhere V = 0. At g = 0 the wells join into one of width 2. For −D < E < 0 both tails decay exponentially.')}</p>
      <p>q = √(2D), κ = √(−2E), k = √(q² − κ²).</p>
      <p>${L('Захуудад Нейманы нөхцөл тавибал q < π учир нүх бүрт ганц сөрөг түвшин байна. Иймд нийлбэр тоо хоёроос хэтрэхгүй. Тэгш үндсэн төлөв үргэлж байна.',
        'Neumann cuts lower the energies. Each unit well then has one negative level since q < π, giving an upper bound of two. The attractive potential always binds an even ground state.')}</p>
      <p>${L('Сондгой шийдийн E = 0 үеийн гадна захын налуу cos q − hq sin q сөрөг бол сондгой төлөв үүснэ. Тэгтэй тэнцвэл сүүл нь буурахгүй.',
        'The odd state binds when its zero-energy outer slope cos q − hq sin q is negative. At equality the tail does not decay.')}</p>
      <p>ΔE = E${L(' сондгой', ' odd')} − E${L(' тэгш', ' even')}.</p>`, 'lesson')}
    ${disclosure('method', L('Арга ба код', 'Method and code'), `<p>${L(
      'Завсарт тэгш шийд cosh(κx), сондгой шийд sinh(κx)/κ. ψ ба ψ′-ийг нүхээр дамжуулж, баруун захад ψ′ + κψ = 0 нөхцөлийг тэгш хэм тус бүрд (0,q) завсарт хуваах аргаар бодно.',
      'In the gap use cosh(κx) for even and sinh(κx)/κ for odd. Propagate ψ and ψ′ through the right well. Bisect ψ′ + κψ = 0 separately in (0,q) for each allowed parity.')}</p>
      <p>${L('Завсар, хоёр нүх ба хоёр сүүлээр интегралчилж нормчилно. Сүүлүүдийн нийлбэр магадлал |ψ(h+1)|²/κ. Босгод хэт ойр бол анхааруулна.',
        'Normalize across the gap, both wells and both infinite tails. The tails contribute |ψ(h+1)|²/κ. A warning marks unresolved onset.')}</p>
      <p>${L('Дээд хязгаар нь 100 алхам, нэг зурагт 1537 цэг.', 'At most 100 bisections per state and 1537 points per curve.')}</p>
      ${code('double-match', L('Захын нөхцөл тааруулах', 'Parity matching'))}`, 'lesson')}
    ${disclosure('exercises', L('Дасгал', 'Exercises'), `<p>${L(
      'D = 2 үед g = 0, 1, 2 утгад ΔE-г харьцуул. g = 1 үеийн долгионыг бэхэл. Аль төлөв төвдөө зангилаатай вэ? Төлөв сольж шалга.',
      'Compare ΔE at g = 0, 1 and 2 with D = 2. Pin the wave at g = 1. Predict which parity has a central node and switch states to check.')}</p>
      <p>${L('D = 0.5 үед босго нь g = 2 cot(1). g = 1 ба 2 үед сондгой төлөв байх эсэхийг таамаглаад шалга.',
        'At D = 0.5 the odd onset is g = 2 cot(1). Predict and check whether the odd state binds at g = 1 and 2.')}</p>`, 'lesson')}
    ${disclosure('project', L('Төсөл', 'Projects'), `<p>${L(
      'D = 2 үед g-г 6 хүртэл ихэсгэ. Энергиуд дан нүхний −0.90750633 утгад хоёр талаас нь хэрхэн дөхөхийг хүснэгтээр үзүүл. Параметр өөрчлөх нь хугацааны хувьсал биш.',
      'Increase g to 6 at D = 2. Tabulate how the levels approach the isolated energy −0.90750633 from opposite sides. Each gap defines a separate stationary problem. No physical time elapses.')}</p>`, 'lesson')}
    </section></div>`;
}

export function edit(input                  , app             ) {
  if (input.id === 'double-depth') s.draft.depth = input.value;
  else if (input.id === 'double-gap') s.draft.gap = input.value;
  else return;
  failure = null;
  app.querySelector('#double-warning') .textContent = warning();
}
export function change(input                                      ) {
  if (input.id === 'double-state') s.active = { ...s.active, selected: +input.value };
  else if (input.id === 'double-margin') s.active = { ...s.active, margin: +input.value };
  else if (input.id === 'double-samples') s.active = { ...s.active, samples: +input.value };
  else if (input.dataset.doubleTool) s.panels.find(p => p.id === Number(input.dataset.doubleTool)) .tool = input.value        ;
  else return false;
  return true;
}
export function click(target                   ) {
  const p = s.panels.find(p => p.id === Number(target.dataset.double));
  switch (target.dataset.action) {
    case 'double-apply': {
      try {
        const run = calculate(+s.draft.depth, s.draft.gap ? +s.draft.gap : NaN, s.active.run.id + 1, source);
        fallback = s.active.selected >= run.states.length;
        s.active = { ...s.active, run, selected: Math.min(s.active.selected, run.states.length - 1) };
        failure = null;
      } catch (e) { failure = e instanceof RangeError ? 'inputs' : 'accuracy'; }
      break;
    }
    case 'double-add':
      if (s.panels.length < 4) {
        const tool = tools.find(t => !s.panels.some(q => q.tool === t && !q.pinned)) ?? 'density';
        s.panels.push(panel(s.nextPanel++, tool));
      }
      break;
    case 'double-remove': if (p && s.panels.length > 1) s.panels = s.panels.filter(q => q !== p); break;
    case 'double-feature': if (p) s.panels = [p, ...s.panels.filter(q => q !== p)]; break;
    case 'double-collapse': if (p) p.collapsed = !p.collapsed; break;
    case 'double-pin': if (p) p.pinned = p.pinned ? null : s.active; break;
  }
}

function metadata(b         ) {
  const { id, method, depth, gap, splitting, status, source } = b.run;
  return { system: 'scattering', experiment: 'double', resultId: id, method, solverSource: source,
    units: 'reduced, hbar=m=1, gap and x in length units, D and E in energy units',
    convention: 'Unit wells at g/2 < |x| < g/2+1, V=-D inside and 0 outside. Full-line norm. Even psi(0)>0, odd slope(0)>0. Splitting is odd minus even.',
    depth, gap, status, splitting, selected: current(b), halfRange: current(b).h+1+b.margin,
    samples: pointCount(b), omitted: omitted(current(b), b.margin) };
}
export function setup() { return { ...metadata(s.active), draft: s.draft }; }
export function figure(id        ) {
  const p = s.panels.find(q => 'double-' + q.id === id) ;
  return { ...metadata(p.pinned ?? s.active), tool: p.tool, pinned: !!p.pinned };
}
export function csv()             {
  const b = s.active;
  return { metadata: metadata(b),
    columns: ['parity','selected','E','odd_minus_even','D','gap','k','kappa','psi_outer','nodes','P_gap','P_tails','norm','slope_jump','P_omitted'],
    rows: b.run.states.map((l,i) => [l.parity, Number(i === b.selected), l.energy, b.run.splitting,
      b.run.depth, b.run.gap, l.k, l.decay, l.edge, i, l.gapMass, l.tailMass, l.norm, l.jump, omitted(l,b.margin)]) };
}
