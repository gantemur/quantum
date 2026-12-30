/** V = −depth on |x| < width/2. Reduced units, ℏ = m = 1. */
export const samples = [96, 192, 384];
export const radii = [2, 4, 8, 16, 64]; // multiples of the half-width

// @snippet well-matching:start
function matchPhase(rho: number, excess: number) {
  // φ = kb − nπ/2. Both parities give kb = ρ cos φ.
  // Use 1 − cos φ = 2 sin²(φ/2) to preserve weak binding.
  const residual = (phi: number) => phi + 2 * rho * Math.sin(phi / 2) ** 2 - excess;
  let lo = 0, hi = Math.PI / 2;
  if (!(residual(lo) < 0 && residual(hi) > 0)) throw new Error('Unbracketed level');
  for (let step = 0; step < 100; step++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (residual(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
// @snippet well-matching:end

function level(n: number, depth: number, b: number, phi: number) {
  const odd = n % 2 === 1, parity = odd ? 'odd' : 'even';
  const z = n * Math.PI / 2 + phi, k = z / b;
  const energy = -depth * Math.sin(phi) ** 2, decay = Math.sqrt(-2 * energy);
  const boundary = (Math.floor(n / 2) % 2 ? -1 : 1) * Math.cos(phi);
  const inside = b * (1 + Math.sin(2 * phi) / (2 * z));
  const tails = boundary ** 2 / decay;
  const amplitude = 1 / Math.sqrt(inside + tails);
  const edge = amplitude * boundary, outside = edge ** 2 / decay;
  // Jumps at +b in units A and A/b. Parity fixes their magnitudes at −b.
  const valueJump = (odd ? Math.sin(z) : Math.cos(z)) - boundary;
  const slopeJump = z * (odd ? Math.cos(z) : -Math.sin(z)) + b * decay * boundary;
  const norm = inside * amplitude ** 2 + outside;
  if (!(energy < 0 && energy > -depth && outside > 0 && outside < 1
    && Math.max(Math.abs(valueJump), Math.abs(slopeJump), Math.abs(norm - 1)) < 1e-9))
    throw new Error('Unresolved matching or normalization');
  return { n, parity, b, energy, k, decay, amplitude, edge, outside, norm, valueJump, slopeJump };
}
export type Level = ReturnType<typeof level>;

export function spectrum(depth: number, width: number) {
  if (!Number.isFinite(depth) || depth < 0.001 || depth > 50 ||
      !Number.isFinite(width) || width < 0.1 || width > 6) throw new RangeError('Invalid well dimensions');
  const b = width / 2, rho = b * Math.sqrt(2 * depth);
  const levels: Level[] = [];
  // ρ ≤ 30, so n ≤ 19. Never interpret an endpoint as a normalizable state.
  for (let n = 0; n <= 20; n++) {
    const start = n * Math.PI / 2;
    const threshold = start ** 2 / (2 * b ** 2);
    const gap = depth - threshold;
    if (gap === 0 || gap < -64 * Number.EPSILON * threshold)
      return { depth, width, levels, threshold, status: gap === 0 ? 'edge' : 'below' };
    if (Math.abs(gap) <= 64 * Number.EPSILON * threshold)
      return { depth, width, levels, threshold, status: 'unresolved' };
    // Rationalize ρ − nπ/2 before solving on the continuous phase branch.
    const excess = 2 * b ** 2 * gap / (rho + start);
    levels.push(level(n, depth, b, matchPhase(rho, excess)));
  }
  throw new Error('Level limit exceeded');
}

export function psi(l: Level, x: number) {
  if (Math.abs(x) <= l.b)
    return l.amplitude * (l.parity === 'even' ? Math.cos(l.k * x) : Math.sin(l.k * x));
  const sign = x < 0 && l.parity === 'odd' ? -1 : 1;
  return sign * l.edge * Math.exp(-l.decay * (Math.abs(x) - l.b));
}

export function omitted(l: Level, radius: number) {
  return l.outside * Math.exp(-2 * l.decay * l.b * (radius - 1));
}

export function profile(l: Level, radius: number, count: number) {
  if (!radii.includes(radius) || !samples.includes(count)) throw new RangeError('Invalid window');
  // Align ±b exactly and cluster tail samples at the interfaces even on wide plots.
  const half = Array.from({ length: count + 1 }, (_, i) => l.b * (i / count));
  for (let i = 1; i <= count; i++) half.push(l.b * (1 + (radius - 1) * (i / count) ** 2));
  return [...half.slice(1).reverse().map(x => -x), ...half].map(x => ({ x, value: psi(l, x) }));
}
