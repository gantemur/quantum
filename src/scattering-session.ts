import { checkEnergy, checkPotential, levels, scan, solve, type Potential } from './scattering.ts';

export type Tool = 'scan' | 'potential' | 'wave' | 'density' | 'current' | 'complex';
export const tools: Tool[] = ['scan', 'potential', 'wave', 'density', 'current', 'complex'];
export type Source = { revision: string | null; hash: string | null };
export function calculate(potential: Potential, count: number, id: number, source: Source = { revision: null, hash: null }) {
  return { id, source, potential, count, points: scan(potential, count) };
}
type Run = ReturnType<typeof calculate>;
export function select(run: Run, energy: number) {
  return { run, selected: run.points.find(p => p.E === energy) ?? solve(run.potential, energy) };
}
export type Binding = ReturnType<typeof select>;
export type Panel = { id: number; tool: Tool; collapsed: boolean; pinned: Binding | null };
export function panel(id: number, tool: Tool): Panel {
  return { id, tool, collapsed: false, pinned: null };
}
export function initialScattering() {
  const potential: Potential = { kind: 'barrier', strength: 2, width: 1 };
  return {
    active: select(calculate(potential, 200, 1), 1),
    draft: { kind: potential.kind as Potential['kind'], strength: '2', width: '1', energy: '1', count: '200' },
    opened: [] as string[], nextPanel: 4, panels: [panel(1, 'scan'), panel(2, 'potential'), panel(3, 'wave')],
  };
}
export type Scattering = ReturnType<typeof initialScattering>;

// Validate detached, bounded runs. In particular, never accept zero in place of a tiny T.
function requireValid(valid: boolean) {
  if (!valid) throw new RangeError('Invalid scattering session');
}
function shape(value: object, keys: string) {
  const names = keys.split(' ');
  requireValid(!!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k)));
}
function compare(actual: unknown, expected: unknown, key = '') {
  if (key === 't') {
    const t = expected as { re: number; im: number };
    const value = actual as typeof t;
    shape(value, 're im');
    requireValid(Number.isFinite(value.re) && Number.isFinite(value.im)
      && Math.hypot(value.re - t.re, value.im - t.im) <= 2e-12 * Math.hypot(t.re, t.im));
  } else if (typeof expected === 'number') {
    const floor = ['T', 'amplitude2', 'transmitted', 'kR', 'kappaR'].includes(key) ? 0 : 1;
    requireValid(typeof actual === 'number' && Number.isFinite(actual)
      && Math.abs(actual - expected) <= 2e-12 * Math.max(floor, Math.abs(expected)));
  } else if (expected && typeof expected === 'object') {
    shape(actual as object, Object.keys(expected).join(' '));
    for (const [k, v] of Object.entries(expected)) compare((actual as Record<string, unknown>)[k], v, k);
  } else requireValid(actual === expected);
}
function id(n: number) { requireValid(Number.isSafeInteger(n) && n >= 1 && n < Number.MAX_SAFE_INTEGER); }
export function validateScattering(s: Scattering) {
  shape(s, 'active draft opened nextPanel panels');
  shape(s.draft, 'kind strength width energy count');
  requireValid(Object.values(s.draft).every(v => typeof v === 'string' && v.length <= 256));
  requireValid(['barrier', 'well', 'step'].includes(s.draft.kind) && levels.map(String).includes(s.draft.count));
  const allowed = ['sc-refine', 'sc-flux', 'sc-math', 'sc-method', 'sc-exercises', 'sc-project', 'hash-scattering-flux'];
  requireValid(Array.isArray(s.opened) && s.opened.length <= allowed.length && new Set(s.opened).size === s.opened.length
    && s.opened.every(k => allowed.includes(k)));
  id(s.nextPanel);
  requireValid(Array.isArray(s.panels) && s.panels.length >= 1 && s.panels.length <= 4);
  const seen = new Set<number>(), runs = new Map<number, Run>();
  function binding(b: Binding) {
    shape(b, 'run selected');
    const r = b.run;
    shape(r, 'id source potential count points'); id(r.id);
    shape(r.source, 'revision hash');
    const { revision, hash } = r.source;
    requireValid(revision === null || (typeof revision === 'string' && /^[0-9a-f]{40}$/.test(revision)));
    requireValid(hash === null || (typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)));
    shape(r.potential, 'kind strength width'); checkPotential(r.potential);
    requireValid(levels.includes(r.count) && Array.isArray(r.points) && r.points.length === r.count);
    const previous = runs.get(r.id);
    if (previous) {
      requireValid(r.count === previous.count); compare(r.source, previous.source);
      requireValid(r.potential.kind === previous.potential.kind && r.potential.width === previous.potential.width
        && r.potential.strength === previous.potential.strength);
    }
    const expected = previous?.points ?? scan(r.potential, r.count);
    r.points.forEach((point, i) => {
      requireValid(point.E === expected[i].E);
      compare(point, expected[i]);
    });
    checkEnergy(b.selected.E); compare(b.selected, solve(r.potential, b.selected.E));
    runs.set(r.id, r);
  }
  binding(s.active);
  for (const p of s.panels) {
    shape(p, 'id tool collapsed pinned'); id(p.id);
    requireValid(p.id < s.nextPanel && !seen.has(p.id) && typeof p.collapsed === 'boolean' && tools.includes(p.tool));
    seen.add(p.id);
    if (p.pinned !== null) {
      binding(p.pinned);
      requireValid(p.pinned.run.id <= s.active.run.id);
    }
  }
}
