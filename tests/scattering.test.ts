import test from 'node:test';
import assert from 'node:assert/strict';
import { field, match, profile, scan, solve, type Potential } from '../src/scattering.ts';
import { initialScattering, validateScattering } from '../src/scattering-session.ts';

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' vs ' + b);
const layer = (height: number, width = 1): Potential =>
  ({ kind: height < 0 ? 'well' : 'barrier', strength: Math.abs(height), width });
const step: Potential = { kind: 'step', strength: 1.5, width: 0 };

// Independent textbook transmission probability, including the linear layer.
function reference(V: number, a: number, E: number) {
  const delta = E - V;
  if (delta === 0) return 1 / (1 + E * a * a / 2);
  const u = Math.sqrt(2 * Math.abs(delta)) * a;
  const f = delta < 0 ? Math.sinh(u) : Math.sin(u);
  return 1 / (1 + V ** 2 * f ** 2 / (4 * E * Math.abs(delta)));
}
test('free incidence, unequal velocities and outgoing threshold', () => {
  const free = solve(layer(0), 2);
  near(free.T, 1); near(free.R, 0); near(free.t.re, Math.cos(2)); near(free.t.im, Math.sin(2));
  assert.equal(free.phaseR, null);
  const a = solve(step, 2);
  near(a.kL, 2); near(a.kR, 1); near(a.r.re, 1/3); near(a.t.re, 4/3);
  near(a.r.im, 0); near(a.t.im, 0); near(a.R, 1/9); near(a.T, 8/9); near(a.amplitude2, 16/9);
  for (const E of [1, 1.5 - 1e-12, 1.5, 1.5 + 1e-12, 2]) {
    const b = solve(step, E), m = match(step, E);
    const v = Math.sqrt(Math.max(0, 1 - 1.5/E));
    near(b.T, 4*v/(1+v)**2);
    if (E <= 1.5) {
      assert.equal(b.T, 0); near(b.R, 1);
      const psi = field(step, m, 'right', 2).psi;
      near(Math.hypot(psi.re, psi.im), Math.sqrt(b.amplitude2) * Math.exp(-2*Math.sqrt(2*(1.5-E))));
      if (E === 1.5) { near(psi.re, 2); near(psi.im, 0); }
    } else assert.ok(b.T > 0);
  }
});
test('finite barrier limit, well, resonance and opaque transmission', () => {
  near(solve(layer(1), 1).T, 2/3);
  near(solve(layer(-2), 1).T, reference(-2, 1, 1));
  for (const V of [1, -1]) near(solve(layer(V), V + Math.PI ** 2 / 2).T, 1);
  const b = solve(layer(20, 30), 0.05);
  assert.ok(b.T > 0 && b.T < 1e-150); near(b.T / reference(20, 30, 0.05), 1, 1e-12);
  assert.ok(profile(layer(20, 30), 0.05).every(x => Object.values(x).every(Number.isFinite)));
});
test('independent current, interface and probability checks on the parameter grid', () => {
  const worst = new Map<string, { error: number; p: Potential; E: number }>();
  let cases = 0;
  for (const height of [-20, -2, -0.1, 0, 0.1, 1, 1.5, 2, 5, 10, 20]) {
    const configs = [0.05, 0.5, 1, 3, 10, 30].map(a => layer(height, a));
    if (height >= 0) configs.push({ ...step, strength: height });
    for (const p of configs) for (const E of new Set([0.05, 0.1, 0.7, 1, 1.5, 2, 4.5, 10, height-1e-12, height, height+1e-12])) {
      if (E < 0.05 || E > 10) continue;
      cases++;
      const a = solve(p, E), m = match(p, E);
      function record(name: string, difference: number) {
        const error = Math.abs(difference);
        assert.ok(error <= 1e-9, JSON.stringify({ name, error, p, E }));
        if (!worst.has(name) || error > worst.get(name)!.error) worst.set(name, { error, p, E });
      }
      const finite = (v: unknown): boolean => v === null || (typeof v === 'object' ? Object.values(v).every(finite) : Number.isFinite(v));
      assert.ok(finite(a));
      assert.ok(a.R >= 0 && a.T >= 0 && a.R <= 1+1e-12 && a.T <= 1+1e-12);
      record('balance', a.R + a.T - 1);
      const k = Math.sqrt(2*E);
      record('incident', a.incoming - k);
      record('reflected', a.reflected + k * Math.hypot(a.r.re, a.r.im)**2);
      for (const [region, x] of [['left', -1], ['layer', p.width/2], ['right', p.width+1]] as const) {
        if (region === 'layer' && !p.width) continue;
        const { psi, derivative } = field(p, m, region, x);
        record('current', psi.re * derivative.im - psi.im * derivative.re - a.transmitted);
      }
      for (const x of new Set([0, p.width])) {
        const l = field(p, m, x === 0 ? 'left' : 'layer', x);
        const r = field(p, m, x === p.width ? 'right' : 'layer', x);
        for (const key of ['psi','derivative'] as const)
          record(key, Math.hypot(l[key].re-r[key].re, l[key].im-r[key].im));
      }
      const ratio = Math.sqrt(Math.max(0, E-height)/E);
      const expected = p.width ? reference(height, p.width, E) : 4*ratio/(1+ratio)**2;
      record('reference', a.T-expected);
      if (expected > 0 && expected < 1e-8) record('relative', a.T/expected - 1);
    }
  }
  console.log('grid', cases, JSON.stringify(Object.fromEntries(worst)));
});
test('scan error versus exact peak and independent display meshes', () => {
  const p = layer(1), target = 1 + Math.PI**2/2;
  const errors = [200,399,797].map(n => {
    const peak = scan(p, n).reduce((a,b) => a.T > b.T ? a : b);
    const error = Math.abs(peak.E - target);
    assert.ok(error <= 9.95/(n-1)/2);
    console.log('peak', n, target, peak.E, error, peak.T);
    return error;
  });
  assert.ok(errors[2] < errors[0]);
  const before = solve(p, 1);
  for (const span of [1,4,8]) for (const density of [24,64]) {
    const data = profile(p, 1, span, density);
    assert.equal(data[0].x, -span); assert.equal(data.at(-1)!.x, p.width + span);
    near(data.at(-1)!.density, before.T);
    assert.deepEqual(solve(p, 1), before);
  }
});
test('invalid budgets, inconsistent records and erased tiny transmission are rejected', () => {
  for (const E of [0,-1,NaN,Infinity,10.1]) assert.throws(() => solve(step,E));
  for (const p of [layer(21), layer(1,0), layer(1,31), {...step,width:1}]) assert.throws(() => solve(p,1));
  assert.throws(() => scan(step, 1e8));
  const s = initialScattering();
  s.active.run.potential = layer(20,30);
  s.active.run.points = scan(s.active.run.potential, 200);
  s.active.selected = s.active.run.points[0];
  validateScattering(s);
  const t = s.active.selected.t;
  s.active.selected.t = { re:0, im:0 };
  assert.throws(() => validateScattering(s));
  s.active.selected.t = t;
  s.active.selected.T = 0;
  assert.throws(() => validateScattering(s));
});
