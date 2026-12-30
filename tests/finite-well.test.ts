import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spectrum, psi, profile, omitted, samples, radii, type Level } from '../src/finite-well.ts';

test('matching anchors and branch endpoints', () => {
  const anchors = [
    [2, 0, -1.4696874658908625, 0.0976828594385604],
    [2, 1, -0.2035507418206557, 0.5483516036570330],
    [5, 2, -0.00200963122666464, 0.9400040244428768],
    [0.01, 0, -0.000194824961738647, 0.9615371902088079],
    [Math.PI ** 2 / 16, 0, -(Math.PI ** 2) / 32, 2 / (Math.PI + 4)],
  ];
  for (const [d, n, e, p] of anchors) {
    const l = spectrum(d, 2).levels[n];
    assert.ok(Math.abs(l.energy - e) < 1e-9 && Math.abs(l.outside - p) < 1e-9);
    assert.ok(Math.abs((l.energy - e) / e) < 1e-9);
    if (d === anchors.at(-1)![0]) assert.ok(Math.abs(l.k - Math.PI / 4) < 1e-12);
    console.log('anchor', JSON.stringify([d, n, l.energy, l.outside, l.energy - e, l.outside - p, (l.energy - e) / e]));
  }
  for (const n of [1, 2]) {
    const threshold = (n * Math.PI) ** 2 / 8;
    assert.equal(spectrum(threshold, 2).status, 'edge');
    assert.equal(spectrum(threshold, 2).levels.length, n);
    for (const sign of [-1, 1]) {
      const close = spectrum(threshold * (1 + sign * 1e-15), 2);
      assert.equal(close.status, 'unresolved');
      assert.equal(close.levels.length, n);
    }
    const below = spectrum(threshold - 1e-6, 2), above = spectrum(threshold + 1e-6, 2);
    assert.equal(below.levels.length, n); assert.equal(above.levels.length, n + 1);
    // Just above onset κ ≈ D − Dcrit at b = 1, with O(ΔD) relative corrections.
    assert.ok(Math.abs(above.levels[n].energy / -5e-13 - 1) < 1e-6);
  }
  for (const bad of [0, -1, NaN, Infinity, 51]) {
    assert.throws(() => spectrum(bad, 2)); assert.throws(() => spectrum(2, bad));
  }
});

// Simpson inside and two exact half-line integrals of the decaying products.
// This uses evaluated edge values, independent of the solver's norm formula.
function overlap(l: Level, r: Level) {
  const f = (x: number) => psi(l, x) * psi(r, x);
  const N = 4096, h = 2 * l.b / N;
  const edges = f(l.b) + f(-l.b);
  let sum = edges;
  for (let i = 1; i < N; i++) sum += (i % 2 ? 4 : 2) * f(i * h - l.b);
  const tails = edges / (l.decay + r.decay);
  return { total: sum * h / 3 + tails, tails };
}

test('ordered full-line states, jumps, nodes, parity, tails and orthogonality', () => {
  const worst: Record<string, number[]> = {};
  for (const [d, a] of [[2,2],[5,2],[0.01,2],[0.001,0.1],[50,6],[12.3,1.7]]) {
    const { levels } = spectrum(d, a);
    assert.equal(levels.length, Math.ceil(a * Math.sqrt(2*d) / Math.PI));
    levels.forEach((l, n) => {
      function check(key: string, error: number, m = n) {
        const e = Math.abs(error);
        assert.ok(e < 1e-9, JSON.stringify({key, e, d, a, n, m}));
        if (!worst[key] || worst[key][0] < e) worst[key] = [e,d,a,n,m];
      }
      assert.equal(l.n, n); assert.equal(l.parity, n % 2 ? 'odd' : 'even');
      assert.ok((n ? levels[n-1].energy : -d) < l.energy && l.energy < 0 && l.decay > 0);
      assert.ok(psi(l, n % 2 ? a / 100 : 0) > 0);
      const { b, amplitude: A, k, decay, edge } = l;
      check('dispersion', k * k / 2 - d - l.energy);
      for (const sign of [-1, 1]) {
        const x = sign * b, tail = (sign < 0 && n % 2 ? -1 : 1) * edge;
        const slope = A * k * (n % 2 ? Math.cos(k*x) : -Math.sin(k*x));
        check('value', (psi(l,x) - tail) / A);
        check('slope', b * (slope + sign * decay * tail) / A);
        check('decay', psi(l, x + sign / decay) / tail - 1 / Math.E);
      }
      let nodes = 0, last = 0;
      for (let i = -1024; i <= 1024; i++) {
        const x = b * (i / 1024), y = psi(l,x);
        check('parity', psi(l,-x) - (n % 2 ? -y : y));
        if (y * last < 0) nodes++;
        if (y) last = y;
      }
      assert.equal(nodes, n);
      const { total, tails } = overlap(l, l);
      check('norm', total - 1); check('outside', tails - l.outside);
      const opposite = { ...l, amplitude: -A, edge: -edge };
      check('sign', overlap(opposite, opposite).total - total);
      check('sign', overlap(opposite, opposite).tails - tails);
      for (let i = 0; i < n; i++) check('orthogonal', overlap(l,levels[i]).total, i);
    });
  }
  console.log('worst', JSON.stringify(worst));
});

test('plot controls only sample the applied state', () => {
  const run = spectrum(5,2), selected = run.levels[2], saved = structuredClone(run);
  for (const r of radii) for (const n of samples) {
    const points = profile(selected,r,n);
    assert.equal(points.length, 4*n+1);
    assert.equal(points[n].x, -1); assert.equal(points[3*n].x, 1);
    assert.ok(Math.abs(omitted(selected,r) - points[0].value ** 2 / selected.decay) < 1e-12);
    assert.deepEqual(run, saved); assert.equal(selected,run.levels[2]);
  }
  assert.ok(omitted(selected,4) > 0.6);
  assert.throws(() => profile(selected,4,1e9));
});

// Independent Dirichlet Hamiltonian for b=1. h=1/m, cell averages −D/2
// on the aligned jumps. Sturm inertia of H−E I counts negative pivots.
// Eigenvalues only, so the constant h in the grid inner product cancels.
function grid(depth: number, L: number, m: number) {
  assert.ok(Number.isInteger(L) && L >= 2 && L <= 16 && [32,64,128].includes(m));
  const diagonal = Array.from({ length: 2*L*m-1 }, (_, i) => {
    const j = Math.abs(i+1-L*m);
    return m*m - (j < m ? depth : j === m ? depth/2 : 0);
  });
  function count(E: number) {
    let pivot = Infinity, negative = 0;
    for (const d of diagonal) {
      pivot = d - E - (m**4/4) / pivot;
      if (Math.abs(pivot) < 1e-24) pivot = -1e-24;
      if (pivot < 0) negative++;
    }
    return negative;
  }
  return Array.from({length: count(0)}, (_, n) => {
    let lo = -depth, hi = 0;
    for (let i = 0; i < 55; i++) {
      const mid = (hi+lo)/2;
      if (count(mid) > n) hi = mid;
      else lo = mid;
    }
    return (hi+lo)/2;
  });
}

test('separate boundary and spacing effects, and a missing diffuse state', () => {
  const exact = spectrum(2,2).levels;
  const compare = (L: number, m: number) => {
    const energies = grid(2,L,m);
    assert.equal(energies.length, 2);
    const errors = energies.map((e,n) => Math.abs(e - exact[n].energy));
    console.log('grid',JSON.stringify({L,m,energies,errors}));
    return errors;
  };
  const domains = [3,5,16].map(L => compare(L,128));
  const grids = [32,64,128].map(m => compare(16,m));
  for (const rows of [domains,grids]) for (const n of [0,1]) {
    assert.ok(rows[0][n] > rows[1][n] && rows[1][n] > rows[2][n]);
    assert.ok(rows[2][n] < 1e-3);
  }
  const truncated = grid(5,4,128);
  console.log('short',JSON.stringify(truncated));
  assert.equal(truncated.length, 2);
  assert.equal(spectrum(5,2).levels.length, 3);
});
