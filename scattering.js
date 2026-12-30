/** Stationary plane waves, ℏ = m = 1. Unit incidence from the left.
 * Reference planes for r and t are x = 0 and x = a (both zero for a step).
 */
                                            

                            
                                    
                   
                
 
                                                
export const levels = [200, 399, 797];
const z = (re        , im = 0)          => ({ re, im });
const times = (a         , b         ) => z(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const scale = (a         , c        ) => z(a.re * c, a.im * c);
const sum = (a         , b         ) => z(a.re + b.re, a.im + b.im);
const plane = (phase        ) => z(Math.cos(phase), Math.sin(phase));
const size = (a         ) => a.re ** 2 + a.im ** 2;
const phase = (a         ) => size(a) < 1e-28 ? null : Math.atan2(a.im, a.re);
const inverse = (a         ) => scale(z(a.re, -a.im), 1 / size(a));
export function checkPotential(p           ) {
  if (!['barrier', 'well', 'step'].includes(p.kind) || !Number.isFinite(p.strength)
      || p.strength < 0 || p.strength > 20 || !Number.isFinite(p.width)
      || (p.kind === 'step' ? p.width !== 0 : p.width < 0.05 || p.width > 30))
    throw new RangeError('Invalid potential');
}
export function checkEnergy(E        ) {
  if (!Number.isFinite(E) || E < 0.05 || E > 10) throw new RangeError('Invalid energy');
}
export const layerHeight = (p           ) => p.kind === 'well' ? -p.strength : p.strength;

// cos(qd), sin(qd)/q, both scaled by exp(-Im(q)d). The zero mode is linear.
function basis(q2        , d        ) {
  const q = Math.sqrt(Math.abs(q2)), u = q * d;
  if (q2 < 0) return { c: (1 + Math.exp(-2 * u)) / 2, s: -Math.expm1(-2 * u) / (2 * q) };
  return { c: Math.cos(u), s: q === 0 ? d : Math.sin(u) / q };
}

export function match(p           , E        ) {
  checkPotential(p); checkEnergy(E);
  const k = Math.sqrt(2 * E), q2 = 2 * (E - layerHeight(p));
  const decay = Math.sqrt(Math.max(0, -q2));
  if (p.kind === 'step') {
    const right = z(Math.sqrt(Math.max(0, q2)), decay);
    const reciprocal = inverse(sum(z(k), right));
    return { k, q2, decay, right, r: times(z(k - right.re, -right.im), reciprocal),
      t: scale(reciprocal, 2 * k), scaled: null };
  }
  // Propagate the outgoing boundary data (1, ik) backwards, then
  // divide by the incoming coefficient. Never construct exp(+κa).
  const { c, s } = basis(q2, p.width);
  const scaled = inverse(z(c, -(k * k + q2) * s / (2 * k)));
  return { k, q2, decay, right: z(k), scaled,
    r: times(z(0, -layerHeight(p) * s / k), scaled), t: scale(scaled, Math.exp(-decay * p.width)) };
}

// @snippet scattering-flux:start
export function flux({ k, right, r, t }                          ) {
  const R = r.re ** 2 + r.im ** 2;
  const amplitude2 = t.re ** 2 + t.im ** 2;
  const T = right.re > 0 ? right.re / k * amplitude2 : 0;
  return { R, T, amplitude2, residual: R + T - 1,
    incoming: k, reflected: -k * R, transmitted: right.re * amplitude2 };
}
// @snippet scattering-flux:end

/** Region is explicit so each interface can be evaluated from both sides. */
export function field(p           , m                          , region        , x        ) {
  const { k, r, t, right, q2, decay, scaled } = m;
  if (!Number.isFinite(x)) throw new RangeError('Invalid position');
  if (region === 'left' && x <= 0) {
    const incident = plane(k * x), reflected = times(r, plane(-k * x));
    return { psi: sum(incident, reflected), derivative: times(z(0, k), sum(incident, scale(reflected, -1))) };
  }
  if (region === 'right' && x >= p.width) {
    const d = x - p.width;
    const psi = scale(times(t, plane(right.re * d)), Math.exp(-right.im * d));
    return { psi, derivative: times(z(-right.im, right.re), psi) };
  }
  if (region !== 'layer' || !scaled || x < 0 || x > p.width) throw new RangeError('Outside region');
  const { c, s } = basis(q2, p.width - x);
  const factor = scale(scaled, Math.exp(-decay * x));
  return { psi: times(factor, z(c, -k * s)), derivative: times(factor, z(q2 * s, k * c)) };
}

export function solve(p           , E        ) {
  const m = match(p, E);
  const joins = (p.kind === 'step' ? [['left', 'right', 0]]
    : [['left', 'layer', 0], ['layer', 'right', p.width]])                              ;
  const jump = (key                      ) => Math.max(...joins.map(([l, r, x]) => {
    const a = field(p, m, l, x)[key], b = field(p, m, r, x)[key];
    return Math.hypot(a.re - b.re, a.im - b.im);
  }));
  return { E, ...flux(m), kL: m.k, kR: m.right.re, kappaR: m.right.im,
    r: m.r, t: m.t, phaseR: phase(m.r), phaseT: Math.atan2(m.t.im, m.t.re), jumpPsi: jump('psi'), jumpSlope: jump('derivative') };
}

export function scan(p           , count        ) {
  if (!levels.includes(count)) throw new RangeError('Invalid resolution');
  return Array.from({ length: count }, (_, i) => solve(p, (1 + i * 199 / (count - 1)) / 20));
}

/** Piecewise sampling includes both endpoints. The mesh never enters the solve. */
export function profile(p           , E        , span = 4, density = 36) {
  if (!(span >= 1 && span <= 8 && density >= 24 && density <= 64)) throw new RangeError('Invalid display');
  const m = match(p, E);
  const part = (region        , a        , b        ) => {
    const n = Math.max(24, Math.ceil((b - a) * density));
    return Array.from({ length: n + 1 }, (_, i) => {
      const x = i === n ? b : a + i / n * (b - a);
      const { psi } = field(p, m, region, x);
      return { x, re: psi.re, im: psi.im, density: size(psi) };
    });
  };
  return [...part('left', -span, 0), ...(p.width ? part('layer', 0, p.width) : []),
    ...part('right', p.width, p.width + span)];
}
