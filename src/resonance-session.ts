import { counts, spans, minimum, maximum, resonances, scan, solve } from './double-barrier.ts';

export type Source = { revision: string | null; hash: string | null };
export const tools = ['scan','potential','field','phase'] as const;
export type Tool = typeof tools[number];
export function calculate(H: number, g: number, id: number, source: Source) {
  return { id, source, method: 'symmetric composition v1', H, g, ...resonances(H,g) };
}
type Run = ReturnType<typeof calculate>;
export function bind(run: Run, E: number, count: number, focus = 0, span = 0) {
  const { H,g,peaks } = run;
  const selected = solve(H,g,E), peak = peaks[focus];
  if (!counts.includes(count) || !spans.includes(span) || !Number.isInteger(focus) ||
      (focus !== 0 && !peak) || (span && !peak?.width)) throw new RangeError('Invalid refinement');
  const half = (peak?.width ?? 0)*span;
  const lo = half ? Math.max(minimum,peak.center-half) : minimum;
  const hi = half ? Math.min(maximum,peak.center+half) : maximum;
  if (E < lo || E > hi) throw new RangeError('Selection outside scan');
  const step = (hi-lo)/(count-1);
  const status = !peak ? H === 0 ? 'free' : 'absent'
    : !peak.width ? 'incomplete'
    : peak.lower! < lo || peak.upper! > hi ? 'truncated'
    : step*10 > peak.width ? 'coarse' : 'resolved';
  return { run, selected, view: { focus, span, lo, hi, count, step, status } };
}
export type Binding = ReturnType<typeof bind>;
export function samples({run,view}: Binding) {
  return scan(run.H,run.g,view.lo,view.hi,view.count);
}
export type Panel = { id: number; tool: Tool; collapsed: boolean; pinned: Binding | null };
export function panel(id: number, tool: Tool): Panel {
  return { id, tool, collapsed: false, pinned: null };
}
export function initialResonance() {
  const run = calculate(2,2,1,{revision:null,hash:null});
  return {
    active: bind(run,1,201),
    draft: { height:'2', gap:'2', energy:'1' }, opened: [] as string[], nextPanel: 5,
    panels: tools.map((tool, i) => panel(i + 1, tool)),
  };
}
export type Resonance = ReturnType<typeof initialResonance>;

function check(ok: boolean) {
  if (!ok) throw new RangeError('Invalid resonance');
}
function shape(o: object, names: string[]) {
  check(!!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === names.length
    && names.every(k => Object.hasOwn(o,k)));
}
function id(n: number) {
  check(Number.isSafeInteger(n) && n >= 1 && n < Number.MAX_SAFE_INTEGER);
}
// Visit only the bounded structure of a fresh solution, never arbitrary input trees.
function compare(actual: any, expected: any, key = '') {
  if (expected === null || typeof expected !== 'object') {
    if (typeof expected !== 'number' || ['id','E','H','g','focus','count','span'].includes(key))
      return check(actual === expected);
    const delta = actual-expected;
    const error = key.startsWith('phase') ? Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))) : Math.abs(delta);
    const tolerance = ['width','step','T','transmitted'].includes(key) ? 2e-10*Math.abs(expected) : 5e-12;
    check(Number.isFinite(actual) && error <= tolerance && (!key.startsWith('phase') || Math.abs(actual) <= Math.PI));
  } else if (Array.isArray(expected)) {
    check(Array.isArray(actual) && actual.length === expected.length);
    expected.forEach((x,i) => compare(actual[i],x));
  } else {
    shape(actual,Object.keys(expected));
    for (const k of Object.keys(expected)) compare(actual[k],expected[k],k);
  }
}

export function validateResonance(s: Resonance) {
  shape(s,['active','draft','opened','nextPanel','panels']);
  shape(s.draft,['height','gap','energy']);
  check(Object.values(s.draft).every(x => typeof x === 'string' && x.length <= 256 && /^[0-9.eE+-]*$/.test(x)));
  const allowed = ['res-view','res-check','res-math','res-method','res-exercises','res-project','hash-resonance-match'];
  check(Array.isArray(s.opened) && s.opened.length <= allowed.length &&
    new Set(s.opened).size === s.opened.length && s.opened.every(k => allowed.includes(k)));
  id(s.nextPanel);
  check(Array.isArray(s.panels) && s.panels.length >= 1 && s.panels.length <= 4);
  const seen = new Set<number>(), runs = new Map<number,Run>();
  function binding(b: Binding) {
    const {run:r,view,selected} = b;
    id(r.id);
    shape(r.source,['revision','hash']);
    const {revision,hash} = r.source;
    check(revision === null || (typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision)));
    check(hash === null || (typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)));
    check(revision === null || hash !== null);
    const run = runs.get(r.id) ?? calculate(r.H,r.g,r.id,r.source);
    const expected = bind(run,selected.E,view.count,view.focus,view.span);
    compare(b,expected);
    runs.set(r.id,run);
  }
  binding(s.active);
  for (const p of s.panels) {
    shape(p,['id','tool','collapsed','pinned']); id(p.id);
    check(!seen.has(p.id) && p.id < s.nextPanel && tools.includes(p.tool) && typeof p.collapsed === 'boolean');
    seen.add(p.id);
    if (p.pinned !== null) {
      binding(p.pinned);
      check(p.pinned.run.id <= s.active.run.id);
    }
  }
}
