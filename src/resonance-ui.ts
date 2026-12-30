import { counts, spans, field } from './double-barrier.ts';
import { bind, samples, calculate, initialResonance, panel, tools, type Binding, type Panel, type Source, type Tool, type Resonance } from './resonance-session.ts';
import { lineChart, type Series } from './plots.ts';
import type { DataExport } from './exports.ts';

let s = initialResonance(), mn = true, local = true;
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
const energy = (x: number) => String(+x.toPrecision(11));
const title = (t: Tool) => ({
  scan: L('Нэвтрэлт', 'Transmission'), field: L('Долгион', 'Scattering field'),
  potential: L('Хос саад', 'Two barriers'), phase: L('Нэвтрэлтийн фаз','Transmission phase'),
})[t];
const option = (k: string | number, v: string | number, text: string) =>
  `<option value="${k}" ${k === v ? 'selected' : ''}>${text}</option>`;
export const snapshot = () => s;
export function install(data: Resonance, migrated: boolean) {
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
  `<details class="${cls}" id="res-${id}" ${isOpen('res-' + id) ? 'open' : ''}><summary>${label}<span aria-hidden="true">⌄</span></summary>${body}</details>`;


export function summary({selected:a} = s.active) {
  return `E = ${energy(a.E)} · R = ${fmt(a.R)} · T = ${fmt(a.T)}`;
}
function applied(b: Binding) {
  return `#${b.run.id} · H = ${b.run.H} · g = ${b.run.g} · ${summary(b)}`;
}
function warning() {
  if (failure === 'accuracy') return L('Нарийвчлал хүрээгүй. Өмнөх үр дүн хэвээр.',
    'Accuracy check failed. Previous result retained.');
  if (failure) return L('Утгын хязгаарыг шалгана уу. Өмнөх үр дүн хэвээр.', 'Check the input limits. Previous result retained.');
  const { height,gap,energy } = s.draft, { H,g,E } = s.active.selected;
  if (!height || !gap || !energy || +height !== H || +gap !== g || +energy !== E)
    return L('Засварыг хэрэглээгүй. Өмнөх тооцоог харуулж байна.', 'Unapplied edits. Showing the last calculation.');
  return '';
}
function status(b: Binding) {
  const reason = {
    free: L('Чөлөөт хөдөлгөөн. T = 1, тусгаар оргилгүй.', 'Free propagation. Flat T = 1, no isolated peak.'),
    absent: L('Энэ мужид E < H үеийн батлагдсан оргилгүй.', 'No confirmed peak below H in this range.'),
    incomplete: L('Өргөн тодорхойгүй. Хагас өндрийн хоёр огтлол олдсонгүй.',
      'Width incomplete. Two isolated half-height crossings below H could not be confirmed.'),
    coarse: L('Тор сийрэг тул оргил алдагдаж болно.', 'Coarse grid. The scan can miss the peak.'),
    truncated: L('Цонхонд хоёр огтлол багтахгүй.', 'Truncated window. Both crossings are needed.'),
    resolved: L('Тор оргилын өргөнийг ялгана.', 'Grid resolves this width.'),
  }[b.view.status];
  return reason + (b.run.uncertain ? L(' Захын оргил тодорхойгүй.', ' Uncertain peak at cutoff.') : '');
}
function controls() {
  const b = s.active, { run, selected:a, view:v } = b, peak = run.peaks[v.focus];
  const input = (key: 'height' | 'gap' | 'energy', label: string, min = 0) =>
    `<label>${label}<input id="res-${key}" type="number" min="${min}" max="4" step="any" required value="${s.draft[key]}"></label>`;
  const angle = (x: number|null) => x === null ? L('тодорхойгүй','undefined') : fmt(x);
  return `<aside class="controls" aria-label="${L('Өгөгдөл', 'Inputs')}"><section class="control-section sc-fields" id="res-fields">
    <div class="sc-pair">${input('height',L('Өндөр H','Height H'))}${input('gap',L('Зай g','Gap g'))}</div>
    <div class="sc-pair">${input('energy',L('Энерги E','Energy E'),0.05)}
      <button id="res-apply" data-action="res-apply" class="primary">${L('Тооцоолох','Calculate')}</button></div>
    <div id="res-warning" role="alert">${warning()}</div>
    <div id="res-result" class="sc-result" role="status">
      <strong>R = ${fmt(a.R)}<br>T = ${fmt(a.T)}</strong>
      <div>H = ${a.H} · g = ${a.g} · E = ${energy(a.E)}</div>
    </div>
    <small>${L('Саад бүрийн өргөн','Each barrier has width')} 1 · ℏ = m = 1<br>H, g ∈ [0, 4] · E ∈ [0.05, 4]</small>
    ${peak ? `<button class="secondary full" id="res-first" data-action="res-first">${L('Эхний оргилыг харах','Inspect first peak')}</button>
      <div id="res-peak">${L('Олсон оргил','Solved peak')} ${v.focus+1} · E = ${energy(peak.center)}
      ${peak.width ? `<br>${L('Хагас өндөр дэх өргөн','Width at half height')} = ${fmt(peak.width)}
        <br>T = ½ · ${energy(peak.lower!)} / ${energy(peak.upper!)}` : ''}</div>` : ''}
    <div id="res-status" role="${run.uncertain || ['coarse','incomplete','truncated'].includes(v.status) ? 'alert' : 'status'}">${status(b)}</div>
    ${disclosure('view', L('Томруулах ба тор','Zoom & refinement'), `
      ${peak ? `<label>${L('Оргил сонгох','Inspect a peak')}<select id="res-focus">${run.peaks.map((p,i) =>
        option(i,v.focus,`${i+1} · E = ${energy(p.center)}`)).join('')}</select></label>
      <label>${L('Оргил орчмын муж','Window about peak')}<select id="res-span">${spans.filter(x=>!x||peak.width).map(x =>
        option(x,v.span,x ? '±'+x+' × '+L('өргөн','width') : L('Бүх муж','Full range'))).join('')}</select></label>` : ''}
      <label>${L('Энергийн цэг','Energy points')}<select id="res-count">${counts.map(n=>option(n,v.count,String(n))).join('')}</select></label>
      <button class="secondary full" id="res-inspect" data-action="res-inspect">${L('Энэ мужид E-г шалгах','Inspect E in this window')}</button>
      <p>ΔE = ${fmt(v.step)} · [${energy(v.lo)}, ${energy(v.hi)}]</p>
      <p>${L('Оргил сонгоход тооцсон H, g-г ашиглана. Муж өөрчлөхөд сонгосон энерги гадна үлдвэл оргил руу шилжинэ.',
        'Peak selection uses applied H and g. Changing the window moves E to the peak if outside. Calculate resets the range.')}</p>`)}
    ${disclosure('check',L('Фаз ба шалгалт','Phase & diagnostics'),`
      <p>arg t = ${angle(a.phaseT)} rad · arg r = ${angle(a.phaseR)} rad</p>
      <p>${L('Зүүн захаас баруун зах хүртэл. Чөлөөт фаз','From left to right face. Free phase')} k(2+g) = ${fmt(a.k*(2+a.g))} rad.</p>
      <p>r = (${fmt(a.r.re)}, ${fmt(a.r.im)})<br>t = (${fmt(a.t.re)}, ${fmt(a.t.im)})</p>
      <p>${L('Туссан, ойсон, нэвтэрсэн урсгал','Incident, reflected, transmitted currents')}<br>${[a.incoming,a.reflected,a.transmitted].map(fmt).join(' · ')}</p>
      <p>R + T − 1 = ${fmt(a.residual)}<br>max |j − kT| = ${fmt(a.currentError)}</p>
      <p>${L('Захын харьцуулсан зөрүү','Scaled interface jumps')}<br>ψ · ${fmt(a.jumpPsi)}<br>ψ′ · ${fmt(a.jumpSlope)}</p>
      <p>${L('Олон ойлтын өсгөлт','Round-trip amplification')} · ${fmt(a.amplification)}</p>`)}
  </section></aside>`;
}

function chart(p: Panel, b: Binding) {
  const a = b.selected, { H,g,E } = a, end = 2+g, v = b.view;
  const axis = { id: 'res-plot-' + p.id, ariaLabel: title(p.tool) + ' · ' + summary(b) };
  const teal = '#087e77', amber = '#b25418';
  if (p.tool === 'scan' || p.tool === 'phase') {
    const phase = p.tool === 'phase', data: [number,number][] = [];
    let last: number|null = null;
    for (const row of samples(b)) {
      const y = phase ? row.phaseT : row.T;
      if (phase && last !== null && y !== null && Math.abs(y-last) > Math.PI) data.push([NaN,NaN]);
      data.push([row.E,y ?? NaN]);
      last = y;
    }
    const label = phase ? 'arg t (rad)' : 'T';
    const series: Series[] = [{label,color:teal,data}];
    if (!phase) series.push({label:'½',color:'#6b8290',data:[[v.lo,0.5],[v.hi,0.5]]});
    return lineChart(series,{ ...axis,xLabel:'E',xRange:[v.lo,v.hi],cursor:E,yLabel:label,
      yRange: phase ? [-Math.PI,Math.PI] : [-0.03,1.03] });
  }
  const xRange = [-2,end+2] as const;
  if (p.tool === 'potential') {
    const data: [number,number][] = [[-2,0],[0,0],[0,H],[1,H]];
    if (g) data.push([1,0],[1+g,0],[1+g,H]);
    data.push([end,H],[end,0],[end+2,0]);
    return lineChart([{label:'V(x)',color:teal,data},{label:'E',color:amber,data:[[-2,E],[end+2,E]]}],
      {...axis,xRange,xLabel:'x',yRange:[-0.1,Math.max(E,H)*1.1],yLabel:'V, E'});
  }
  const edges = [-2,0,1,1+g,end,end+2], re: [number,number][] = [], im: [number,number][] = [];
  let limit = 1;
  for (let j=0; j<5; j++) for (let i=0; i<=96; i++) {
    const x = i === 96 ? edges[j+1] : edges[j]+(edges[j+1]-edges[j])*i/96;
    const {psi} = field(a,j,x);
    re.push([x,psi.re]); im.push([x,psi.im]);
    limit = Math.max(limit,Math.abs(psi.re),Math.abs(psi.im));
  }
  return lineChart([{label:'Re ψ',color:teal,data:re},{label:'Im ψ',color:amber,data:im}],
    {...axis,xRange,xLabel:'x',yRange:[-limit*1.1,limit*1.1],yLabel:'ψ'});
}
function display(p: Panel) {
  const b = p.pinned ?? s.active;
  const btn = (action: string, icon: string, label: string, disabled = false) =>
    `<button type="button" id="res-${action}-${p.id}" data-action="res-${action}" data-res="${p.id}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
  return `<article class="panel ${p.collapsed ? 'is-collapsed' : ''}" data-panel="res-${p.id}" id="res-panel-${p.id}">
    <header class="panel-header"><div class="panel-heading"><select class="tool-select" data-res-tool="${p.id}" id="res-tool-${p.id}" aria-label="${L('Самбар', 'Panel')} ${p.id}">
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

function caption(p: Panel,b: Binding) {
  const { selected:a,view:v } = b;
  if (p.tool === 'field') return `<small>${L('Зүүнээс тусах долгионы далайц 1.','Unit amplitude incident from the left.')}</small>`;
  if (p.tool === 'potential') return `<small>${L('Саадын муж','Barriers')} [0, 1] · [${1+a.g}, ${2+a.g}]</small>`;
  const best = samples(b).reduce((x,y) => x.T >= y.T ? x : y);
  const value = p.tool === 'phase' ? `arg t = ${a.phaseT === null ? L('тодорхойгүй','undefined') : fmt(a.phaseT)+' rad'} · [−π, π]`
    : `${L('Торны хамгийн их утга','Sampled maximum')} · T = ${fmt(best.T)} · E = ${energy(best.E)}`;
  return `<small>${value}<br>N = ${v.count} · ΔE = ${fmt(v.step)} · ${status(b)}</small>`;
}

export function render(language: string, code: (id: string, label: string) => string) {
  mn = language === 'mn';
  return `<div id="sc-layout"><div class="lab-layout">${controls()}<section class="workspace" id="sc-workspace" tabindex="-1">
    <div id="sc-results"><div class="panel-deck">${s.panels.map(display).join('')}</div></div>
    <button class="secondary" id="sc-add" data-action="res-add" ${s.panels.length === 4 ? 'disabled' : ''}>+ ${L('Самбар нэмэх', 'Add panel')}</button>
    <p>${L('Босоо тэмдэг нь сонгосон энергийг заана. E-г бичээд тооцоолбол торны цэгүүдийн хооронд ч шууд бодно.',
      'The vertical marker shows the selection. Enter E and calculate to evaluate it directly, even between samples.')}</p></section></div>
    <section class="learning">
    ${disclosure('math',L('Математик','Mathematics'),`<p>V = H, x ∈ [0,1] ∪ [1+g,2+g]. ${L('Бусад мужид','Elsewhere')} V = 0.</p>
      <p>k = √(2E) · ψₗ = exp(ikx) + r exp(−ikx) · ψᵣ = t exp(ik(x−2−g)).</p>
      <p>${L('Хоёр талын хурд ижил тул R = |r|², T = |t|². Туссан хавтгай долгионыг бүх шулуун дээр нормчлох боломжгүй. |ψ|² нь холбоост төлөвийн магадлалын нягт биш.',
        'Equal speeds give R = |r|² and T = |t|². The incident plane wave extends to infinity, so |ψ|² has no bound-state normalization.')}</p>
      <p>${L('Фазыг гадна хоёр захаар тооцно. H = 0 үед ч k(2+g) фаз хуримтлагдана. ±π заагт график тасарна. Далайцын модуль 10⁻¹¹-аас бага бол фазыг тодорхойгүй гэж үзнэ.',
        'Phase refers to the outer faces. Even at H = 0 free flight contributes k(2+g). The curve breaks at the ±π wrap. Phase is undefined for amplitudes below 10⁻¹¹.')}</p>`,'lesson')}
    ${disclosure('method',L('Арга ба код','Method and code'),`<p>q² = 2(E−H) · C = cos q · S = sin(q)/q · a = (k²+q²)S/(2k) · b = HS/k.</p>
      <p>${L('E = H үед C = S = 1, шийд шугаман. Нэг саадын t₁ = 1/(C−ia), r₁ = −ib t₁. Завсрын давтан ойлтыг нийлбэрт оруулна.',
        'At E = H the solution is linear with C = S = 1. One slab has t₁ = 1/(C−ia), r₁ = −ib t₁. Sum repeated reflections in the gap.')}</p>
      <p>t = t₁² exp(ikg)/(1 − r₁² exp(2ikg)) · C² + a² − b² = 1.</p>
      <p>${L('E < H үед kg + atan(a/C) өснө. π/2 + nπ утгыг хуваах аргаар олно. Хоёр талын T = ½ огтлол тусгаарлагдсан үед л өргөнийг өгнө.',
        'Below H, kg + atan(a/C) increases. Bisect at π/2 + nπ. Width requires isolated crossings of T = ½ on both sides in the same sub-barrier phase interval.')}</p>
      <p>${L('Хуваах алхам ≤ 60, баруун талын хайлт ≤ 512, тор ≤ 801 цэг. Өргөнд 10-аас доошгүй алхам хэрэгтэй. Урсгал ба захын зөрүүний хязгаар 10⁻⁹.',
        'At most 60 bisections, 512 right-side subdivisions per peak and 801 samples. Require 10 intervals per width. Flux and scaled matching tolerance 10⁻⁹.')}</p>
      ${code('resonance-match',L('Саадуудыг холбох','Compose the barriers'))}`,'lesson')}
    ${disclosure('exercises',L('Дасгал','Exercises'),`<p>${L(
      'H = g = 2 үед E = 1 дээр нэвтрэлт яагаад бага байхад арай бага энерги дээр бараг бүтэн нэвтэрдэг вэ? Эхний оргил дээрх долгионыг бэхлээд E = 1 үеийнхтэй харьцуул. Олон ойлтын фазуудыг бод.',
      'Why is T small at E = 1 yet nearly one at a lower energy when H = g = 2? Pin the field at the first peak and compare with E = 1. Consider the phases of repeated reflections.')}</p>`,'lesson')}
    ${disclosure('project',L('Төсөл','Projects'),`<p>P03 · ${L(
      'H = g = 4 үед эхний оргил, T = ½ болох хоёр энергийг ол. Өргөнийг хэмжиж, фазыг ажигла. Цонхыг нарийсгаж, торыг 101, 201, 401 цэгээр давт. Өргөн алхмаас бага бол оргил цэгүүдийн хооронд үлдэж болно. g-г өөрчлөөд харьцуул.',
      'For H = g = 4 locate the first peak and both half heights. Measure the width and inspect phase. Narrow the window and repeat with 101, 201 and 401 points. A peak narrower than the step can fall between samples. Vary g and compare.')}</p>`,'lesson')}
    </section></div>`;
}

export function edit(input: HTMLInputElement, app: HTMLElement) {
  if (input.id === 'res-height') s.draft.height = input.value;
  else if (input.id === 'res-gap') s.draft.gap = input.value;
  else if (input.id === 'res-energy') s.draft.energy = input.value;
  else return;
  failure = null;
  app.querySelector('#res-warning')!.textContent = warning();
}
function inspect(focus: number, span?: number) {
  const { run,selected,view } = s.active, peak = run.peaks[focus];
  const width = span ?? (peak.width ? 2 : 0);
  const E = span === undefined || (width && Math.abs(selected.E-peak.center) > width*peak.width!)
    ? peak.center : selected.E;
  s.active = bind(run,E,view.count,focus,width);
  if (span === undefined || E !== selected.E) s.draft.energy = String(E);
  failure = null;
}
export function change(input: HTMLInputElement | HTMLSelectElement) {
  const { run,selected,view } = s.active;
  if (input.id === 'res-focus') inspect(+input.value);
  else if (input.id === 'res-span') inspect(view.focus,+input.value);
  else if (input.id === 'res-count') s.active = bind(run,selected.E,+input.value,view.focus,view.span);
  else if (input.dataset.resTool) s.panels.find(p => p.id === Number(input.dataset.resTool))!.tool = input.value as Tool;
  else return false;
  return true;
}
export function click(target: HTMLButtonElement) {
  const p = s.panels.find(p => p.id === Number(target.dataset.res));
  switch (target.dataset.action) {
    case 'res-inspect': {
      const { run,view } = s.active;
      try {
        s.active = bind(run,+s.draft.energy,view.count,view.focus,view.span);
        failure = null;
      } catch (e) { failure = e instanceof RangeError ? 'inputs' : 'accuracy'; }
      break;
    }
    case 'res-first': inspect(0); break;
    case 'res-apply': {
      try {
        const {height,gap,energy} = s.draft;
        if (!height || !gap || !energy) throw new RangeError('Blank input');
        const run = calculate(+height,+gap,s.active.run.id+1,source);
        s.active = bind(run,+energy,s.active.view.count);
        failure = null;
      } catch (e) { failure = e instanceof RangeError ? 'inputs' : 'accuracy'; }
      break;
    }
    case 'res-add':
      if (s.panels.length < 4) {
        const tool = tools.find(t => !s.panels.some(q => q.tool === t && !q.pinned)) ?? 'scan';
        s.panels.push(panel(s.nextPanel++, tool));
      }
      break;
    case 'res-remove': if (p && s.panels.length > 1) s.panels = s.panels.filter(q => q !== p); break;
    case 'res-feature': if (p) s.panels = [p, ...s.panels.filter(q => q !== p)]; break;
    case 'res-collapse': if (p) p.collapsed = !p.collapsed; break;
    case 'res-pin': if (p) p.pinned = p.pinned ? null : s.active; break;
  }
}

function metadata(b: Binding) {
  const { id, method, H, g, peaks, uncertain, source } = b.run;
  return { system:'scattering', experiment:'resonance', resultId:id, method, solverSource:source,
    units:'reduced, hbar=m=1, g and x lengths, H and E energies, phases in radians',
    convention:'V=H on [0,1] and [1+g,2+g], zero elsewhere. Unit left incidence. Right wave t exp(ik(x-2-g)). Equal speeds. Wrapped phase, null below amplitude 1e-11. Gap waves at x=1.',
    H, g, peaks, uncertain, selected:b.selected, view:b.view };
}
export function setup() { return { ...metadata(s.active), draft:s.draft }; }
export function figure(id: string) {
  const p = s.panels.find(q => 'res-'+q.id === id)!;
  return { ...metadata(p.pinned ?? s.active), tool:p.tool, pinned:!!p.pinned };
}
export function csv(): DataExport {
  const b = s.active, rows = samples(b);
  if (!rows.some(x => x.E === b.selected.E)) rows.push(b.selected);
  return { metadata:metadata(b),
    columns:['E','selected','R','T','Re_r','Im_r','Re_t','Im_t','arg_r_rad','arg_t_rad','incident','reflected','transmitted','R_plus_T_minus_1','amplification'],
    rows:rows.sort((a,b)=>a.E-b.E).map(a => [a.E,Number(a.E === b.selected.E),a.R,a.T,a.r.re,a.r.im,a.t.re,a.t.im,
      a.phaseR,a.phaseT,a.incoming,a.reflected,a.transmitted,a.residual,a.amplification]) };
}
