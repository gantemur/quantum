import { layerHeight, levels, profile, type Potential } from './scattering.ts';
import { calculate, initialScattering, panel, select, tools, type Binding, type Panel, type Scattering, type Source, type Tool } from './scattering-session.ts';
import { lineChart, type Series } from './plots.ts';
import type { DataExport } from './exports.ts';

let s = initialScattering(), mn = true, error = false;
let source: Source = { revision: null, hash: null };
let local = true;
export function setSource(revision: string | null, hash: string | null) {
  source = { revision, hash };
  if (local) s.active.run.source = source;
}
const L = (a: string, b: string) => mn ? a : b;
const fmt = (x: number) => x !== 0 && Math.abs(x) < 1e-4 ? x.toExponential(3) : String(+x.toPrecision(6));
const kind = (k: Potential['kind']) => ({
  barrier: L('Саад', 'Barrier'), well: L('Нүх', 'Well'), step: L('Шат', 'Step'),
})[k];
const title = (t: Tool) => ({
  scan: L('Нэвтрэлт ба ойлт', 'Transmission & reflection'), potential: L('Потенциал', 'Potential'),
  wave: L('Долгион', 'Wave amplitude'), density: L('Харьцангуй нягт', 'Relative density'),
  current: L('Урсгал', 'Current'), complex: L('Бодит ба хуурмаг хэсэг', 'Real and imaginary parts'),
})[t];
const option = (k: string, v: string, text: string) => `<option value="${k}" ${k === v ? 'selected' : ''}>${text}</option>`;
export const snapshot = () => s;
export function install(data: Scattering, migrated: boolean) {
  local = migrated;
  if (migrated) data.active.run.source = source;
  s = data;
  error = false;
}
export function capture(app: HTMLElement) {
  s.opened = [...app.querySelectorAll<HTMLDetailsElement>('#sc-layout details[open]')].map(d => d.id);
}
export const isOpen = (id: string) => s.opened.includes(id);
const disclosure = (id: string, label: string, body: string, cls = 'advanced') =>
  `<details class="${cls}" id="sc-${id}" ${isOpen('sc-' + id) ? 'open' : ''}><summary>${label}<span aria-hidden="true">⌄</span></summary>${body}</details>`;

export function summary(b = s.active) {
  const { E, R, T } = b.selected;
  return `E = ${fmt(E)} · R = ${fmt(R)} · T = ${fmt(T)}`;
}
function applied(b: Binding) {
  const p = b.run.potential;
  return `${kind(p.kind)} #${b.run.id} · V = ${fmt(layerHeight(p))}${p.width ? ' · a = ' + fmt(p.width) : ''} · ${summary(b)}`;
}
function warning() {
  const d = s.draft, { potential: p, count } = s.active.run;
  if (error) return L('Утгын хязгаарыг шалгана уу. Өмнөх үр дүн хэвээр.', 'Check the input limits. Previous result retained.');
  if (p.kind !== d.kind || +d.count !== count || !d.strength || +d.strength !== p.strength ||
      (p.width && +d.width !== p.width) || +d.energy !== s.active.selected.E)
    return L('Засварыг хэрэглээгүй. Өмнөх тооцоог харуулж байна.', 'Unapplied edits. Showing the last calculation.');
  return '';
}
function input(name: 'energy' | 'strength' | 'width', label: string, min: number, max: number) {
  const value = s.draft[name].replace(/[^0-9.eE+-]/g, '');
  return `<label>${label}<input id="sc-${name}" type="number" value="${value}" min="${min}" max="${max}" step="any" required></label>`;
}
function controls() {
  const d = s.draft;
  return `<aside class="controls" aria-label="${L('Өгөгдөл', 'Inputs')}"><section class="control-section sc-fields">
    <label>${L('Потенциал', 'Potential')}<select id="sc-kind">${(['barrier', 'well', 'step'] as const).map(k => option(k, d.kind, kind(k))).join('')}</select></label>
    <div class="sc-pair">${input('strength', d.kind === 'well' ? L('Гүн', 'Depth') : L('Өндөр', 'Height'), 0, 20)}
    ${d.kind === 'step' ? '' : input('width', L('Өргөн a', 'Width a'), 0.05, 30)}</div>
    ${input('energy', L('Тусах энерги E', 'Incident energy E') + ' · 0.05–10', 0.05, 10)}
    <button id="sc-apply" data-action="sc-apply" class="primary full">${L('Тооцоолох', 'Calculate')}</button>
    <div id="sc-warning" role="alert">${warning()}</div>
    <label for="sc-slider"><span>${L('Энерги сонгох', 'Inspect energy')} · <output id="sc-E">${fmt(s.active.selected.E)}</output></span></label>
    <input type="range" id="sc-slider" min="0.05" max="10" step="0.0125" value="${s.active.selected.E}" aria-valuetext="E = ${s.active.selected.E}">
    <small>${L('Зүүнээс тусна · бодит V', 'From left · real V')} · ℏ = m = 1 · Vₗ = 0</small>
    <small>${L('Зааг дээр тааруулах арга', 'Interface matching')} · ${L('өндөр / гүн', 'height / depth')} 0–20${d.kind === 'step' ? '' : ' · a 0.05–30'}</small>
    ${disclosure('refine', L('Энергийн тор', 'Scan refinement'), `<label>${L('Цэгийн тоо', 'Points')}<select id="sc-count">${levels.map(n => option(String(n), d.count, n + ' · ΔE = ' + fmt(9.95 / (n - 1)))).join('')}</select></label>`)}
  </section></aside>`;
}
const series = (label: string, data: Series['data'], color = '#087e77'): Series => ({ label, data, color });
function chart(p: Panel, b: Binding) {
  const { run, selected: a } = b, v = run.potential;
  const id = 'sc-plot-' + p.id, ariaLabel = title(p.tool) + ' · E = ' + fmt(a.E);
  const amber = '#b56222';
  if (p.tool === 'scan') {
    const samples = run.points.some(x => x.E === a.E) ? run.points : [...run.points, a].sort((x, y) => x.E - y.E);
    return lineChart([series('T', samples.map(x => [x.E, x.T])), series('R', samples.map(x => [x.E, x.R]), amber)],
      { id, ariaLabel, xRange: [0.05, 10], yRange: [0, 1], xLabel: 'E', yLabel: 'T, R', cursor: a.E });
  }
  const h = layerHeight(v), end = v.width + 4;
  const axis = { id, ariaLabel, xLabel: 'x', xRange: [-4, end] as const };
  if (p.tool === 'potential') {
    const steps: [number, number][] = [[-4, 0], [0, 0], [0, h]];
    if (v.width) steps.push([v.width, h], [v.width, 0]);
    steps.push([end, v.width ? 0 : h]);
    return lineChart([series('V(x)', steps), series('E', [[-4, a.E], [end, a.E]], amber)],
      { ...axis, yRange: [Math.min(h, 0) - 0.15, Math.max(h, a.E) * 1.12], yLabel: 'V, E' });
  }
  if (p.tool === 'current') {
    return lineChart([series('j', [[-4, a.incoming + a.reflected], [0, a.incoming + a.reflected], [0, a.transmitted], [end, a.transmitted]])],
      { ...axis, yRange: [-0.05 * a.kL, 1.1 * a.kL], yLabel: 'j' });
  }
  const data = profile(v, a.E);
  const top = Math.max(...data.map(d => d.density)) * 1.08;
  if (p.tool === 'density') return lineChart([series('|ψ|²', data.map(d => [d.x, d.density]))],
    { ...axis, yRange: [0, top], yLabel: '|ψ|²' });
  const bound = Math.sqrt(top);
  if (p.tool === 'wave') {
    // Show the total field through the layer and separate the outgoing lead components.
    const left = data.filter(d => d.x <= 0), right = data.filter(d => d.x >= v.width);
    return lineChart([
      series(L('Нийт', 'Total'), data.filter(d => d.x <= v.width).map(d => [d.x, d.re])),
      series(L('Ойсон', 'Reflected'), left.map(d => [d.x, d.re - Math.cos(a.kL * d.x)]), amber),
      series(L('Нэвтэрсэн', 'Transmitted'), right.map(d => [d.x, d.re]), '#6654a3'),
    ], { ...axis, yRange: [-bound, bound], yLabel: 'Re ψ' });
  }
  return lineChart([series('Re ψ', data.map(d => [d.x, d.re])), series('Im ψ', data.map(d => [d.x, d.im]), amber)],
    { ...axis, yRange: [-bound, bound], yLabel: 'ψ' });
}
function display(p: Panel) {
  const b = p.pinned ?? s.active;
  const btn = (action: string, icon: string, label: string, disabled = false) =>
    `<button type="button" id="sc-${action}-${p.id}" data-action="sc-${action}" data-sc="${p.id}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
  return `<article class="panel ${p.collapsed ? 'is-collapsed' : ''}" data-panel="sc-${p.id}" id="sc-panel-${p.id}">
    <header class="panel-header"><div class="panel-heading"><select class="tool-select" data-sc-tool="${p.id}" id="sc-tool-${p.id}" aria-label="${L('Самбар', 'Panel')} ${p.id}">
    ${tools.map(t => option(t, p.tool, title(t))).join('')}</select></div>
    <div class="panel-actions">
      ${btn('pin', p.pinned ? '●' : '○', p.pinned ? L('Суллах', 'Unpin') : L('Бэхлэх', 'Pin'))}
      ${btn('feature', '↖', L('Эхэнд зөөх', 'Move first'), s.panels[0] === p)}
      ${btn('collapse', p.collapsed ? '+' : '−', p.collapsed ? L('Дэлгэх', 'Expand') : L('Хураах', 'Collapse'))}
      ${btn('remove', '×', L('Хасах', 'Remove'), s.panels.length === 1)}
    </div></header>
    <div class="panel-binding">${p.pinned ? L('Бэхэлсэн', 'Pinned') + ' · ' : ''}${applied(b)}</div>
    ${p.collapsed ? '' : `<div class="panel-body">${chart(p, b)}</div>`}</article>`;
}
function diagnostics() {
  const a = s.active.selected;
  const complex = (v: typeof a.r) => fmt(v.re) + (v.im < 0 ? ' − ' : ' + ') + fmt(Math.abs(v.im)) + 'i';
  const phase = (v: number | null) => v === null ? L('тодорхойгүй', 'unavailable') : fmt(v);
  return `<p>r = ${complex(a.r)} · t = ${complex(a.t)}<br>arg r = ${phase(a.phaseR)} · arg t = ${phase(a.phaseT)} (rad)</p>
  <table><tbody>${[['kₗ', a.kL], ['kᵣ', a.kR], ['κᵣ', a.kappaR], ['|t|²', a.amplitude2], ['R', a.R], ['T', a.T],
    ['R + T − 1', a.residual], ['max |Δψ|', a.jumpPsi], ['max |Δψ′|', a.jumpSlope]]
    .map(([label, value]) => `<tr><th>${label}</th><td>${fmt(Number(value))}</td></tr>`).join('')}</tbody></table>
  <p>${L('Ойсон долгионы |r| < 10⁻¹⁴ үед фазыг харуулахгүй.', 'Reflection phase unavailable for |r| < 10⁻¹⁴.')}</p>`;
}
function result() {
  const { selected: a, run } = s.active;
  const channel = a.kR ? L('Нээлттэй суваг', 'Open channel') : a.kappaR ? L('Хаалттай · буурах долгион', 'Closed · decaying wave') : L('Босго · тогтмол шийд', 'Threshold · constant solution');
  const bad = [a, ...run.points].some(p => Math.max(Math.abs(p.residual), p.jumpPsi, p.jumpSlope) > 1e-9);
  return `<div class="sc-result"><strong>${channel} · |t|² = ${fmt(a.amplitude2)} · T = ${fmt(a.T)}</strong>
    <div>${L('Туссан', 'Incident')} j = ${fmt(a.incoming)} · ${L('Ойсон', 'Reflected')} j = ${fmt(a.reflected)} · ${L('Нэвтэрсэн', 'Transmitted')} j = ${fmt(a.transmitted)}</div>
    <small>ΔE = ${fmt(9.95 / (run.count - 1))} · ${L('Нарийн оргил торны цэгүүдийн завсар үлдэж болно.', 'A narrow peak can fall between samples.')}</small>
    ${bad ? `<p role="alert">${L('Үлдэгдэл 10⁻⁹-өөс их байна.', 'Residual exceeds 10⁻⁹.')}</p>` : ''}
    ${disclosure('flux', L('Амплитуд, урсгал ба үлдэгдэл', 'Amplitudes, flux & residuals'), diagnostics())}
    </div><div class="panel-deck">${s.panels.map(display).join('')}</div>`;
}

export function render(language: string, code: (id: string, label: string) => string) {
  mn = language === 'mn';
  return `<div id="sc-layout"><div class="lab-layout">${controls()}<section class="workspace" id="sc-workspace" tabindex="-1">
    <div id="sc-results">${result()}</div>
    <button class="secondary" id="sc-add" data-action="sc-add" ${s.panels.length === 4 ? 'disabled' : ''}>+ ${L('Самбар нэмэх', 'Add panel')}</button>
    <p>${L('Зүүн талд тусах амплитуд 1. Баруун талд гарах буюу буурах шийд авна. Нягт нь тусах долгионы нягттай харьцуулсан утга.',
      'Unit incident amplitude on the left. The right wave travels out or decays. Density is relative to incident density.')}</p></section></div>
    <section class="learning">
    ${disclosure('math', L('Математик', 'Mathematics'), `<p>ψₗ = exp(ikₗx) + r exp(−ikₗx), ψᵣ = t exp(ikᵣ(x−a)).</p>
      <p>${L('Фазын эх нь зүүн талд x = 0, баруун талд x = a. Шатанд a = 0. Нүхний дотор V сөрөг. Энерги ба уртыг ℏ = m = 1 нэгжээр илэрхийлнэ.',
      'Phase origins are x = 0 on the left and x = a on the right. For a step a = 0. The well has negative V. Energy and length use reduced units with ℏ = m = 1.')}</p>
      <p>k² = 2(E − V), j = Im(ψ* ψ′), R = |r|², T = Re(kᵣ) |t|² / kₗ.</p>
      <p>${L('Хаалттай сувагт kᵣ = iκ. Баруун талд урсгал тэг боловч долгион заагт тэг байх албагүй.',
      'A closed channel has kᵣ = iκ. The current vanishes even when the field at the interface is nonzero.')}</p>`, 'lesson')}
    ${disclosure('method', L('Арга ба код', 'Method and code'), `<p>${L('Зааг бүрд ψ, ψ′ тасралтгүй. Баруун захаас зүүн тийш бодож, буурах шийдэд exp(−κa) үржигдэхүүн хэрэглэнэ. q² = 2(E − V) тэг болоход sin(qa)/q → a.',
      'Match ψ and ψ′ at each boundary. Propagate from the right with exponential scaling exp(−κa) for evanescent layers. At q² = 2(E − V) = 0 use sin(qa)/q → a.')}</p>
      <p>${L('Торны завсрын сонгосон энергид шийдийг шууд бодно. Муруйн хэрчмүүд зөвхөн дүрслэл. Орон зайн тор тооцоонд орохгүй.',
      'Off-grid energies are matched directly. Lines connect sampled values for display. Spatial sampling only draws the field.')}</p>
      ${code('scattering-flux', L('Урсгалын тооцоо', 'Flux calculation'))}`, 'lesson')}
    ${disclosure('exercises', L('Дасгал', 'Exercises'), `<p><b>E10</b> ${L('Саад ба шатыг харьцуул. Энерги бүрд комплекс r, t болон R, T-г CSV файлаар гаргаж, R + T-г шалга. Хэзээ |t|² = T вэ?',
      'Compare a barrier and a step. Submit complex r, t and flux probabilities R, T versus energy as CSV. Check R + T. When does |t|² equal T?')}</p>
      <p>${L('Шалгах жишээ', 'Check')} · E = 2, Vᵣ = 1.5 ⇒ kₗ = 2, kᵣ = 1, r = 1/3, t = 4/3, R = 1/9, T = 8/9.
      ${L('Хурдны харьцаагаар зөрөөг тайлбарла.', 'Explain the difference using the velocity ratio.')}</p>`, 'lesson')}
    ${disclosure('project', L('Төсөл', 'Projects'), `<p>${L('Нэг саадын хувьд qa = π нөхцөлөөс оргилын энергийг ол. Торыг хоёр удаа нягтруулж харьцуул. Тохиргоо, зураг, алдааны тайлбарыг хавсарга. Хос саад ба долгионы багцын P03 төсөл дараа орно.',
      'Predict the first single-barrier peak from qa = π. Compare two refinements. Submit settings, a figure and an error discussion. Double barriers and packet comparisons for P03 are future work.')}</p>`, 'lesson')}
    </section></div>`;
}

export function edit(input: HTMLInputElement, app: HTMLElement) {
  error = false;
  if (input.id === 'sc-slider') {
    capture(app);
    s.draft.energy = input.value;
    s.active = select(s.active.run, Number(input.value));
    app.querySelector<HTMLInputElement>('#sc-energy')!.value = input.value;
    input.setAttribute('aria-valuetext', 'E = ' + input.value);
    app.querySelector('#sc-E')!.textContent = fmt(s.active.selected.E);
    app.querySelector('#sc-results')!.innerHTML = result();
  } else if (input.id === 'sc-energy') s.draft.energy = input.value;
  else if (input.id === 'sc-strength') s.draft.strength = input.value;
  else if (input.id === 'sc-width') s.draft.width = input.value;
  app.querySelector('#sc-warning')!.textContent = warning();
}
export function change(input: HTMLInputElement | HTMLSelectElement) {
  if (input.id === 'sc-kind') s.draft.kind = input.value as Potential['kind'];
  else if (input.id === 'sc-count') s.draft.count = input.value;
  else if (input.dataset.scTool) s.panels.find(p => p.id === Number(input.dataset.scTool))!.tool = input.value as Tool;
  else return false;
  return true;
}
export function click(target: HTMLButtonElement) {
  const p = s.panels.find(p => p.id === Number(target.dataset.sc));
  switch (target.dataset.action) {
    case 'sc-apply': {
      const d = s.draft;
      try {
        const potential = { kind: d.kind, strength: d.strength ? Number(d.strength) : NaN,
          width: d.kind === 'step' ? 0 : Number(d.width) };
        s.active = select(calculate(potential, Number(d.count), s.active.run.id + 1, source), Number(d.energy));
        local = true;
        error = false;
      } catch { error = true; }
      break;
    }
    case 'sc-add':
      if (s.panels.length < 4) {
        const tool = tools.find(t => !s.panels.some(q => q.tool === t))!;
        s.panels.push(panel(s.nextPanel++, tool));
      }
      break;
    case 'sc-remove': if (p && s.panels.length > 1) s.panels = s.panels.filter(q => q !== p); break;
    case 'sc-feature': if (p) s.panels = [p, ...s.panels.filter(q => q !== p)]; break;
    case 'sc-collapse': if (p) p.collapsed = !p.collapsed; break;
    case 'sc-pin': if (p) p.pinned = p.pinned ? null : s.active; break;
  }
}
function metadata(b: Binding) {
  return { system: 'scattering', experiment: 'stationary', method: 'interface matching', resultId: b.run.id,
    units: 'reduced, hbar=m=1', convention: 'unit left incidence, Vleft=0, r at 0, t at width',
    solverSource: b.run.source, potential: b.run.potential, selected: b.selected, count: b.run.count };
}
export function setup() { return { ...metadata(s.active), draft: s.draft }; }
export function figure(id: string) {
  const p = s.panels.find(q => 'sc-' + q.id === id)!;
  return { ...metadata(p.pinned ?? s.active), tool: p.tool, pinned: !!p.pinned };
}
export function csv(): DataExport {
  const b = s.active, rows = [...b.run.points];
  if (!rows.some(p => p.E === b.selected.E)) rows.push(b.selected);
  return { metadata: metadata(b),
    columns: ['E','selected','k_left','Re_k_right','Im_k_right','Re_r','Im_r','Re_t','Im_t','arg_r_rad','arg_t_rad',
      'R','T','abs_t_squared','j_incident','j_reflected','j_transmitted','R_plus_T_minus_1','jump_psi','jump_derivative'],
    rows: rows.sort((x, y) => x.E - y.E).map(a => [a.E, Number(a.E === b.selected.E), a.kL, a.kR, a.kappaR,
      a.r.re, a.r.im, a.t.re, a.t.im, a.phaseR, a.phaseT, a.R, a.T, a.amplitude2, a.incoming, a.reflected, a.transmitted,
      a.residual, a.jumpPsi, a.jumpSlope]) };
}
