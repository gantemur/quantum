import { radii, samples, spectrum } from './finite-well.js';

                                                                      
export const tools = ['levels', 'wave', 'density']         ;
                                        
export function calculate(depth        , width        , id        , source        ) {
  return { id, source, method: 'phase bisection', ...spectrum(depth, width) };
}
                                        
                                                                                      
                                                                                           
export function panel(id        , tool      )        {
  return { id, tool, collapsed: false, pinned: null };
}
export function initialWell() {
  const run = calculate(2, 2, 1, { revision: null, hash: null });
  return {
    active: { run, selected: 0, radius: 4, samples: 192 },
    draft: { depth: '2', width: '2' }, opened: []            , nextPanel: 4,
    panels: tools.map((tool, i) => panel(i + 1, tool)),
  };
}
                                                  

function check(ok         ) {
  if (!ok) throw new RangeError('Invalid finite well');
}
function shape(o        , keys        ) {
  const names = keys.split(' ');
  check(!!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === names.length
    && names.every(k => Object.hasOwn(o, k)));
}
function id(n        ) {
  check(Number.isSafeInteger(n) && n >= 1 && n < Number.MAX_SAFE_INTEGER);
}

// Reconstruct every detached run, including inactive pins. A relative check keeps
// tiny energies and amplitudes distinguishable from zero across JS math libraries.
export function validateWell(s      ) {
  shape(s, 'active draft opened nextPanel panels');
  shape(s.draft, 'depth width');
  check(Object.values(s.draft).every(x => typeof x === 'string' && x.length <= 256 && /^[0-9.eE+-]*$/.test(x)));
  const allowed = ['well-view','well-check','well-math','well-method','well-exercises','well-project','hash-well-matching'];
  check(Array.isArray(s.opened) && s.opened.length <= allowed.length &&
    new Set(s.opened).size === s.opened.length && s.opened.every(k => allowed.includes(k)));
  id(s.nextPanel);
  check(Array.isArray(s.panels) && s.panels.length >= 1 && s.panels.length <= 4);
  const seen = new Set        (), runs = new Map             ();
  function binding(b         ) {
    shape(b, 'run selected radius samples');
    check(radii.includes(b.radius) && samples.includes(b.samples));
    const r = b.run;
    shape(r, 'id source method depth width levels threshold status'); id(r.id);
    shape(r.source, 'revision hash');
    const { revision, hash } = r.source;
    check(revision === null || (typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision)));
    check(hash === null || (typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)));
    const expected = runs.get(r.id) ?? calculate(r.depth, r.width, r.id, r.source);
    check(r.depth === expected.depth && r.width === expected.width && r.method === expected.method &&
      revision === expected.source.revision && hash === expected.source.hash &&
      r.threshold === expected.threshold && r.status === expected.status);
    check(Array.isArray(r.levels) && r.levels.length === expected.levels.length);
    check(Number.isInteger(b.selected) && b.selected >= 0 && b.selected < r.levels.length);
    r.levels.forEach((l, i) => {
      const ref = expected.levels[i];
      shape(l, Object.keys(ref).join(' '));
      check(l.n === i && l.parity === ref.parity && l.b === ref.b);
      for (const k of ['energy','k','decay','amplitude','edge','outside','norm','valueJump','slopeJump']         ) {
        const scale = k === 'valueJump' || k === 'slopeJump' ? 1 : Math.abs(ref[k]);
        check(Number.isFinite(l[k]) && Math.abs(l[k] - ref[k]) <= 2e-12 * scale);
      }
    });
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
