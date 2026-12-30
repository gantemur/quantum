/** Two unit-width wells, edges at ±h and ±(h+1), reduced ℏ = m = 1. */
export const samples = [64, 128, 256];
export const margins = [1, 3, 8, 32];
                                    
const sinc = (x        ) => x === 0 ? 1 : Math.sin(x) / x;
const sinhc = (x        ) => x === 0 ? 1 : Math.sinh(x) / x;
// (sinh(x)/x − 1)/x² with its finite zero limit.
const remainder = (x        ) => Math.abs(x) < 0.05
  ? 1/6 + x*x * (1/120 + x*x * (1/5040 + x*x/362880))
  : (sinhc(x) - 1) / (x*x);

// @snippet double-match:start
function propagate(q        , h        , decay        , parity        ) {
  const k = Math.sqrt((q - decay) * (q + decay));
  const u = decay * h;
  const odd = parity === 'odd';
  const inner = odd ? h * sinhc(u) : Math.cosh(u);
  const slope = odd ? Math.cosh(u) : decay * Math.sinh(u);
  const edge = inner * Math.cos(k) + slope * sinc(k);
  const derivative = slope * Math.cos(k) - inner * k * Math.sin(k);
  return { k, inner, slope, edge, derivative, residual: derivative + decay * edge };
}
// @snippet double-match:end

function root(q        , h        , parity        , zeroSlope        ) {
  function residual(decay        ) {
    const v = propagate(q,h,decay,parity);
    if (parity === 'even' || decay > 0.01) return v.residual;
    // Near odd onset expand the derivative relative to its zero-energy
    // value. Keep q−k even when k rounds to q.
    const diff = decay ** 2 / (q + v.k), mid = (q + v.k) / 2;
    const ds = 2 * Math.sin(diff / 2), u = decay * h;
    return zeroSlope + Math.sin(mid) * ds
      + h * (diff * Math.sin(v.k) + q * Math.cos(mid) * ds)
      + 2 * Math.sinh(u/2) ** 2 * Math.cos(v.k)
      - h * u*u * remainder(u) * v.k * Math.sin(v.k) + decay * v.edge;
  }
  let lo = 0, hi = q;
  if (!(residual(lo) < 0 && residual(hi) > 0)) throw new Error('Unbracketed parity');
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (residual(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function level(q        , h        , parity        , zeroSlope        ) {
  const decay = root(q,h,parity,zeroSlope);
  const { k, inner: a, slope: b, edge: c, residual } = propagate(q,h,decay,parity);
  const u = 2 * decay * h;
  // Half-line integrals before normalization. At g=0 the central region vanishes.
  const gapArea = parity === 'even' ? h * (1 + sinhc(u)) / 2 : 2 * h**3 * remainder(u);
  const wellArea = (a*a * (1 + sinc(2*k)) + (b/k)**2 * (1 - sinc(2*k))) / 2
    + a*b * sinc(k)**2;
  const tailArea = c*c / (2 * decay);
  const center = 1 / Math.sqrt(2 * (gapArea + wellArea + tailArea));
  const inner = center * a, slope = center * b, edge = center * c;
  const gapMass = 2 * center**2 * gapArea, tailMass = edge**2 / decay;
  const norm = gapMass + 2 * center**2 * wellArea + tailMass;
  const jump = center * residual;
  if (!(decay > 0 && decay < q && edge > 0 &&
      Math.max(Math.abs(norm-1), Math.abs(jump)) < 1e-9)) throw new Error('Matching accuracy');
  return { parity, h, energy: -(decay**2) / 2, decay, k, center, inner, slope, edge, gapMass, tailMass, norm, jump };
}
                                             

export function pair(depth        , gap        ) {
  if (!Number.isFinite(depth) || depth < 0.5 || depth > 4 ||
      !Number.isFinite(gap) || gap < 0 || gap > 6) throw new RangeError('Invalid dimensions');
  const q = Math.sqrt(2*depth), h = gap/2;
  // Neumann cuts isolate two unit wells, each with only one negative
  // mode since q < π. The even ground state exists for every allowed D.
  const onset = q === Math.PI/2 ? 0 : 2 / (q * Math.tan(q));
  const zeroSlope = (onset - gap) * q * Math.sin(q) / 2;
  const status = gap === onset ? 'edge' : Math.abs(zeroSlope) <= 64 * Number.EPSILON
    ? 'unresolved' : zeroSlope < 0 ? 'pair' : 'single';
  const states = [level(q,h,'even',zeroSlope)];
  if (status === 'pair') states.push(level(q,h,'odd',zeroSlope));
  const splitting = states.length === 2 ? states[1].energy - states[0].energy : null;
  if (splitting !== null && !(splitting > 0)) throw new Error('Unresolved splitting');
  return { depth, gap, status, states, splitting };
}

export function psi(s       , x        ) {
  const r = Math.abs(x), y = r - s.h, odd = s.parity === 'odd';
  const sign = odd && x < 0 ? -1 : 1;
  if (y < 0) return sign * s.center * (odd ? r * sinhc(s.decay*r) : Math.cosh(s.decay*r));
  if (y <= 1) return sign * (s.inner * Math.cos(s.k*y) + s.slope * y * sinc(s.k*y));
  return sign * s.edge * Math.exp(-s.decay*(y-1));
}

export function omitted(s       , margin        ) {
  return s.tailMass * Math.exp(-2*s.decay*margin);
}

export function profile(s       , margin        , count        ) {
  if (!margins.includes(margin) || !samples.includes(count)) throw new RangeError('Invalid sampling');
  const half = [0];
  if (s.h) for (let i=1; i<=count; i++) half.push(s.h * (i/count));
  for (let i=1; i<=count; i++) half.push(s.h + i/count);
  for (let i=1; i<=count; i++) half.push(s.h + 1 + margin * (i/count)**2);
  return [...half.slice(1).reverse().map(x=>-x), ...half].map(x => ({ x, value: psi(s,x) }));
}
