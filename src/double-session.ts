import { margins, samples, pair } from './double-well.ts';

export type Source = { revision: string | null; hash: string | null };
export const tools = ['levels', 'wave', 'density'] as const;
export type Tool = typeof tools[number];
export function calculate(depth: number, gap: number, id: number, source: Source) {
  return { id, source, method: 'parity matching v1', ...pair(depth, gap) };
}
type Run = ReturnType<typeof calculate>;
export type Binding = { run: Run; selected: number; margin: number; samples: number };
export type Panel = { id: number; tool: Tool; collapsed: boolean; pinned: Binding | null };
export function panel(id: number, tool: Tool): Panel {
  return { id, tool, collapsed: false, pinned: null };
}
export function initialDouble() {
  const run = calculate(2, 1, 1, { revision: null, hash: null });
  return {
    active: { run, selected: 0, margin: 3, samples: 128 },
    draft: { depth: '2', gap: '1' }, opened: [] as string[], nextPanel: 4,
    panels: tools.map((tool, i) => panel(i + 1, tool)),
  };
}
export type Double = ReturnType<typeof initialDouble>;

function check(ok: boolean) {
  if (!ok) throw new RangeError('Invalid double well');
}
function shape(o: object, keys: string) {
  const names = keys.split(' ');
  check(!!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === names.length
    && names.every(k => Object.hasOwn(o, k)));
}
function id(n: number) {
  check(Number.isSafeInteger(n) && n >= 1 && n < Number.MAX_SAFE_INTEGER);
}

// Reconstruct every detached run, including inactive pins. A relative check keeps
// tiny energies and amplitudes distinguishable from zero across JS math libraries.
export function validateDouble(s: Double) {
  shape(s, 'active draft opened nextPanel panels');
  shape(s.draft, 'depth gap');
  check(Object.values(s.draft).every(x => typeof x === 'string' && x.length <= 256 && /^[0-9.eE+-]*$/.test(x)));
  const allowed = ['double-view','double-check','double-math','double-method','double-exercises','double-project','hash-double-match'];
  check(Array.isArray(s.opened) && s.opened.length <= allowed.length &&
    new Set(s.opened).size === s.opened.length && s.opened.every(k => allowed.includes(k)));
  id(s.nextPanel);
  check(Array.isArray(s.panels) && s.panels.length >= 1 && s.panels.length <= 4);
  const seen = new Set<number>(), runs = new Map<number, Run>();
  function binding(b: Binding) {
    shape(b, 'run selected margin samples');
    check(margins.includes(b.margin) && samples.includes(b.samples));
    const r = b.run;
    shape(r, 'id source method depth gap states splitting status'); id(r.id);
    shape(r.source, 'revision hash');
    const { revision, hash } = r.source;
    check(revision === null || (typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision)));
    check(hash === null || (typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)));
    const expected = runs.get(r.id) ?? calculate(r.depth, r.gap, r.id, r.source);
    check(r.depth === expected.depth && r.gap === expected.gap && r.method === expected.method &&
      revision === expected.source.revision && hash === expected.source.hash &&
      r.status === expected.status);
    check(Array.isArray(r.states) && r.states.length === expected.states.length);
    check(Number.isInteger(b.selected) && b.selected >= 0 && b.selected < r.states.length);
    r.states.forEach((l, i) => {
      const ref = expected.states[i];
      shape(l, Object.keys(ref).join(' '));
      check(l.parity === ref.parity && l.h === ref.h);
      for (const k of ['energy','k','decay','center','inner','slope','edge','gapMass','tailMass','norm','jump'] as const) {
        const scale = k === 'jump' ? 1 : Math.abs(ref[k]);
        check(Number.isFinite(l[k]) && Math.abs(l[k] - ref[k]) <= 2e-12 * scale);
      }
    });
    // Subtract the stored energies to avoid imposing the local math library's
    // last bit on a file created by another engine.
    check(r.splitting === (r.states.length === 2 ? r.states[1].energy - r.states[0].energy : null));
    runs.set(r.id, expected);
  }
  binding(s.active);
  for (const p of s.panels) {
    shape(p, 'id tool collapsed pinned'); id(p.id);
    check(!seen.has(p.id) && p.id < s.nextPanel && tools.includes(p.tool) && typeof p.collapsed === 'boolean');
    seen.add(p.id);
    if (p.pinned !== null) {
      binding(p.pinned);
      check(p.pinned.run.id <= s.active.run.id);
    }
  }
}
