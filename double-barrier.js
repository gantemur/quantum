/** Two unit barriers, reduced units. The field is referenced at the two outer faces. */
                                            

const z = (re        , im = 0)          => ({ re, im });
const mul = (a         , b         ) => z(a.re*b.re - a.im*b.im, a.re*b.im + a.im*b.re);
const scale = (a         , c        ) => z(a.re*c, a.im*c);
const add = (a         , b         ) => z(a.re + b.re, a.im + b.im);
const plane = (phase        ) => z(Math.cos(phase), Math.sin(phase));
const size = (a         ) => a.re**2 + a.im**2;
const inverse = (a         ) => scale(z(a.re,-a.im), 1/size(a));
const phase = (a         ) => size(a) < 1e-22 ? null : Math.atan2(a.im,a.re);

export const minimum = 0.05, maximum = 4;
function check(H        , g        , E        ) {
  if (![H,g,E].every(Number.isFinite) || H < 0 || H > 4 || g < 0 || g > 4 || E < minimum || E > maximum)
    throw new RangeError('Outside resonance domain');
}

// Signed distance within one slab. |q d| ≤ √8, including the linear threshold limit.
function basis(p        , distance        ) {
  const q = Math.sqrt(Math.abs(p)), u = q*distance;
  if (p < 0) return { C: Math.cosh(u), S: Math.sinh(u)/q };
  return { C: Math.cos(u), S: q ? Math.sin(u)/q : distance };
}
function slab(H        , E        ) {
  const k = Math.sqrt(2*E), p = 2*(E-H);
  const { C, S } = basis(p,1);
  return { k, p, C, a: (2*E + p)*S/(2*k), b: H*S/k };
}

// t₁ = 1/(C−ia), r₁ = −ib t₁. Sum round trips t₁² exp(iθ)/(1−r₁² exp(2iθ)).
// Factor using C²+a²−b²=1 to avoid subtracting nearly equal terms at a peak.
// @snippet resonance-match:start
export function scatter(H        , g        , E        ) {
  check(H,g,E);
  const { k, p, C, a, b } = slab(H,E);
  const turn = plane(k*g), back = z(turn.re,-turn.im);
  const { re: d, im: v } = mul(z(C,a),turn);
  const t = mul(back, inverse(z(2*d*d-1,-2*d*v)));
  const r = mul(z(0,-2*b*d),t);
  const forward = mul(mul(t,z(C,-a)),back);
  const backward = mul(mul(t,z(0,-b)),turn);
  const R = size(r), T = size(t);
  return { E, H, g, k, p, r, t, forward, backward, R, T,
    phaseT: phase(t), phaseR: phase(r), amplification: (1+b*b)*Math.sqrt(T),
    incoming: k, reflected: -k*R, transmitted: k*T, residual: R+T-1 };
}
// @snippet resonance-match:end

                                           
function waves(k        , x        , plus         , minus         ) {
  const l = mul(plus,plane(k*x)), r = mul(minus,plane(-k*x));
  return { psi: add(l,r), derivative: mul(z(0,k),add(l,scale(r,-1))) };
}
function propagate(p        , x        , {psi,derivative}                          ) {
  const { C,S } = basis(p,x);
  return { psi: add(scale(psi,C),scale(derivative,S)), derivative: add(scale(psi,-p*S),scale(derivative,C)) };
}
export function field(m          , region        , x        ) {
  const { k, p, g, r, t, forward, backward } = m;
  const edges = [-Infinity,0,1,1+g,2+g,Infinity];
  if (!Number.isFinite(x) || !(edges[region] <= x && x <= edges[region+1])) throw new RangeError('Outside region');
  const { psi, derivative } = region === 0 ? waves(k,x,z(1),r)
    : region === 1 ? propagate(p,x,waves(k,0,z(1),r))
    : region === 2 ? waves(k,x-1,forward,backward)
    : region === 3 ? propagate(p,x-(2+g),waves(k,0,t,z(0))) : waves(k,x-(2+g),t,z(0));
  return { psi, derivative, current: psi.re*derivative.im - psi.im*derivative.re };
}

export function solve(H        , g        , E        ) {
  const m = scatter(H,g,E);
  const jump = (a         ,b         ) =>
    Math.hypot(a.re-b.re,a.im-b.im)/Math.max(1,Math.sqrt(size(a)),Math.sqrt(size(b)));
  let jumpPsi = 0, jumpSlope = 0, currentError = 0;
  const edges = [0,1,1+g,2+g];
  for (const [i,x] of edges.entries()) {
    const l = field(m,i,x), r = field(m,i+1,x);
    jumpPsi = Math.max(jumpPsi,jump(l.psi,r.psi));
    jumpSlope = Math.max(jumpSlope,jump(l.derivative,r.derivative));
    currentError = Math.max(currentError,Math.abs(l.current-m.transmitted),Math.abs(r.current-m.transmitted));
  }
  if (!(Math.max(jumpPsi,jumpSlope,currentError,Math.abs(m.residual)) <= 1e-9)) throw Error('Matching failed');
  return { ...m, jumpPsi, jumpSlope, currentError };
}

function bisect(lo        , hi        , positive                        ) {
  for (let i=0; i<60; i++) {
    const mid = (lo+hi)/2;
    if (mid === lo || mid === hi) break;
    if (positive(mid)) hi = mid; else lo = mid;
  }
  return (lo+hi)/2;
}
                                                                                                  

/** Below H, a/C = (k tanh(α)/α − α tanh(α)/k)/2, α=√(−p).
 * Both terms increase with E. F = kg + atan(a/C) crosses each target once.
 * T = 1/(1 + (B cos F)²), B = 2b√(1+b²) decreases with E. */
export function resonances(H        , g        ) {
  check(H,g,minimum);
  const peaks         = [];
  let uncertain = false;
  const evaluate = (E        ) => {
    const { k,C,a,b } = slab(H,E);
    return { E, F: k*g + Math.atan2(a,C), B: 2*b*Math.hypot(1,b) };
  };
  if (H <= minimum) return { peaks, uncertain };
  const start = evaluate(minimum), end = evaluate(H);
  const at = (angle        ) => bisect(minimum,H,E => evaluate(E).F >= angle);
  // F ∈ (−π/2, 4√8 + π/2). Treat a root at a cutoff as unresolved.
  for (let i=0; i<5; i++) {
    const angle = (i+0.5)*Math.PI;
    if (Math.min(Math.abs(angle-start.F),Math.abs(angle-end.F)) < 1e-12) {
      uncertain = true;
      continue;
    }
    if (angle <= start.F || angle >= end.F) continue;
    const center = at(angle);
    const peak = solve(H,g,center);
    if (Math.abs(1-peak.T) > 1e-9) throw Error('Unresolved center');
    const left = angle-Math.PI/2 <= start.F ? minimum : at(angle-Math.PI/2);
    const right = angle+Math.PI/2 >= end.F ? H : at(angle+Math.PI/2);
    const value = (E        ) => scatter(H,g,E).T;
    // Require distinct dips on both sides within this half-period on each side.
    const lower = value(left) < 0.5-1e-11 ? bisect(left,center,E => value(E) >= 0.5) : null;
    // On the right sin(F−angle) grows but B falls. Search left first, pruning
    // by the product of the two separate maxima so a narrow dip isn't skipped.
    let budget = 512;
                                             
    function first(l       , r       , depth        )                {
      if (--budget < 0) return null;
      if (l.B*Math.sin(r.F-angle) < 1-1e-13) return null;
      if (depth === 44 || r.E-l.E <= 1e-13) {
        if (value(l.E) >= 0.5 && value(r.E) < 0.5) return bisect(l.E,r.E,E => value(E) <= 0.5);
        return null;
      }
      const mid = evaluate((l.E+r.E)/2);
      return first(l,mid,depth+1) ?? first(mid,r,depth+1);
    }
    const upper = first(evaluate(center),evaluate(right),0);
    const complete = lower !== null && upper !== null && lower > minimum && upper < H &&
      lower < center && center < upper && upper-lower > 1e-9 &&
      Math.max(Math.abs(value(lower)-0.5),Math.abs(value(upper)-0.5)) < 1e-9;
    peaks.push({ center, lower, upper, width: complete ? upper-lower : null });
  }
  return { peaks, uncertain };
}

export const counts = [101,201,401,801];
export const spans = [0,0.25,2,20]; // half-window in widths, 0 for full
export function scan(H        ,g        ,lo        ,hi        ,count        ) {
  if (!(hi > lo) || !counts.includes(count)) throw new RangeError('Invalid scan');
  return Array.from({length:count},(_,i) => scatter(H,g,i === count-1 ? hi : lo + (hi-lo)*i/(count-1)));
}
