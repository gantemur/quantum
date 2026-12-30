import { initialResonance, validateResonance,                } from './resonance-session.js';
/** Whole-lab files are data. Only a completely checked, detached document may be installed. */
import { initialDouble, validateDouble,             } from './double-session.js';
import { initialWell, validateWell,           } from './well-session.js';
import { initialScattering, validateScattering,                 } from './scattering-session.js';
                                              
                                              
                                                                                 
                                                                        
import { axisVector, evolveBloch, evolveSpectral, nextRandom, norm, probabilities, protocolDistribution, rotate, spectrum,                         } from './quantum.js';
import { boxEnergy, boxEvolve, boxMoments,                                     } from './box.js';
import { anharmonicHamiltonian, oscillatorEvolve, oscillatorMoments, gaussianEnergy, gaussianGradient,                    } from './oscillator.js';

                                             
                                         
                                                       
                                                                                                                                  
                         
                                                                                                
                                                                                             
                                                                                
                                                 
  
export const MAX_BYTES = 32 * 1024 * 1024;
export class SetupOnly extends Error {}
export class TooLarge extends Error {}

function check(valid         )                {
  if (!valid) throw new RangeError('Invalid workspace');
}
function object(value         , names        ) {
  const keys = names.split(' ');
  check(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)));
}
function list(value         , min        , max = min) {
  check(Array.isArray(value) && value.length >= min && value.length <= max);
}
function one(value         , allowed        ) {
  check(typeof value === 'string' && allowed.split(' ').includes(value));
}
function number(x         , min = -Infinity, max = Infinity)                      {
  check(typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max);
}
function integer(x         , min = 1, max = Number.MAX_SAFE_INTEGER - 1)                      {
  number(x, min, max); check(Number.isInteger(x));
}
function seed(x         ) { integer(x, 0, 0xffffffff); }
// Check each record independently: the user can reset either stream between records.
function recordedDraw(before        , after        , draw         )                         {
  const step = nextRandom(before);
  check(after === step.seed && draw === step.value);
}
function text(x         ) { check(typeof x === 'string' && x.length <= 256); }
function draft(x        , names        ) { object(x, names); Object.values(x).forEach(text); }
function sections(names          , allowed        , tables           = []) {
  list(names, 0, 32); check(new Set(names).size === names.length);
  for (const name of names) if (!tables.includes(name)) one(name, allowed);
}
function near(x         , y        , tolerance = 2e-10) {
  number(x); check(Number.isFinite(y) && Math.abs(x - y) <= tolerance * Math.max(1, Math.abs(y)));
}
function equal(actual         , expected         ) {
  if (typeof expected === 'number') return near(actual, expected);
  if (expected === null || typeof expected !== 'object') return check(actual === expected);
  if (Array.isArray(expected)) list(actual, expected.length);
  else object(actual, Object.keys(expected).join(' '));
  for (const [key, value] of Object.entries(expected)) equal((actual                           )[key], value);
}
function vector(v         , h = false)                    {
  list(v, 3);
  for (const x of v            ) number(x, -5, 5);
  if (!h) check(norm(v        ) <= 1 + 1e-12);
}
function coefficients(c                    , max = 16) {
  list(c, max === 16 ? 1 : 2, max);
  for (const z of c) { object(z, 're im'); number(z.re); number(z.im); }
  near(c.reduce((sum, z) => sum + z.re ** 2 + z.im ** 2, 0), 1, 2e-12);
}
function panelId(panel                                    , ids             , next        ) {
  integer(panel.id, 1, next - 1); check(!ids.has(panel.id)); ids.add(panel.id);
  check(typeof panel.collapsed === 'boolean');
}

function timeRun(run         , limit        ) {
  object(run, 'id initial h end method points'); integer(run.id, 1, limit);
  vector(run.initial); vector(run.h, true); one(run.method, 'spectral bloch'); number(run.end, 0.1, 100);
  const intervals = Math.max(200, Math.ceil(32 * norm(run.h) * run.end / Math.PI));
  list(run.points, intervals + 1);
  const evolve = run.method === 'spectral' ? evolveSpectral : evolveBloch;
  run.points.forEach((p, i) => {
    const t = run.end * i / intervals;
    vector(p.r); equal(p, { t, r: evolve(run.initial, run.h, t) });
  });
}
function familyRun(run           , limit        ) {
  object(run, 'id delta points'); integer(run.id, 2, limit); number(run.delta, 0, 3); list(run.points, 201);
  run.points.forEach((p, i) => {
    const lambda = (i - 100) * 0.03;
    equal(p, { lambda, data: spectrum([run.delta, 0, lambda]) });
    for (const state of [p.data.lower, p.data.upper]) if (state !== null) vector(state);
  });
}
function batchRun(b                 , limit        ) {
  if (b === null) return;
  object(b, 'id initial sample'); integer(b.id, 3, limit); vector(b.initial);
  const s = b.sample;
  object(s, 'trials axes distribution initialSeed seed finalPlus finalMinus');
  integer(s.trials, 1, 2000); list(s.axes, 1, 3); s.axes.forEach(a => one(a, 'x y z'));
  one(s.axes.join(''), 'x y z zz zxz');
  const law = protocolDistribution(b.initial, s.axes);
  list(s.distribution, law.length);
  // Tally only the paths implied by the saved inputs. No live stream or result is updated.
  const counts = new Map(law.map(p => [p.path, 0]));
  let cursor = s.initialSeed;
  for (let trial = 0; trial < s.trials; trial++) {
    let state = b.initial, path = '';
    for (const axis of s.axes) {
      const step = nextRandom(cursor), direction = axisVector(axis);
      cursor = step.seed;
      const positive = step.value < probabilities(state, direction).plus;
      path += positive ? '+' : '-';
      state = positive ? direction : [-direction[0], -direction[1], -direction[2]];
    }
    counts.set(path, counts.get(path)  + 1);
  }
  check(cursor === s.seed);
  let plus = 0, minus = 0;
  s.distribution.forEach((p, i) => {
    integer(p.count, 0, s.trials); equal(p, { ...law[i], count: p.count });
    check(p.count === counts.get(p.path));
    if (p.path.endsWith('+')) plus += p.count; else minus += p.count;
  });
  check(plus === s.finalPlus && minus === s.finalMinus && plus + minus === s.trials);
}
function operations(events                      , count        ) {
  integer(count, 0); list(events, Math.min(12, count));
  events.forEach((e, i) => {
    const common = 'index kind before state seedBefore seedAfter';
    check(e.index === count - events.length + i + 1);
    vector(e.before); vector(e.state);
    if (i) equal(e.before, events[i - 1].state);
    if (e.kind !== 'measure') { seed(e.seedBefore); check(e.seedAfter === e.seedBefore); }
    if (e.kind === 'prepare') return object(e, common);
    one(e.axis, 'x y z');
    const axis = axisVector(e.axis );
    if (e.kind === 'rotate') {
      object(e, common + ' axis angle'); number(e.angle, -360, 360);
      equal(e.state, rotate(e.before, axis, e.angle * Math.PI / 180));
    } else {
      object(e, common + ' draw axis outcome probability'); check(e.kind === 'measure');
      recordedDraw(e.seedBefore, e.seedAfter, e.draw);
      const p = probabilities(e.before, axis);
      check(e.outcome === (e.draw < p.plus ? 1 : -1));
      near(e.probability, e.outcome === 1 ? p.plus : p.minus);
      equal(e.state, axis.map(x => x * e.outcome ));
    }
  });
}
function transfer(q       , mode               ) {
  const { transfer: from, origin, lab } = q.sessions[mode];
  if (origin === 'default' || origin === 'prepared') return check(from === null);
  check(from); vector(from.state); equal(from.state, lab.prepared);
  if (origin === 'state-transfer') {
    object(from, 'experiment operation state'); check(mode === 'time' && from.experiment === 'state');
    integer(from.operation, 0, q.sessions.state.lab.operationCount);
  } else if (origin === 'time-transfer') {
    object(from, 'experiment resultId t initial h method state'); check(mode === 'state' && from.experiment === 'time');
    integer(from.resultId, 1, q.sessions.time.lab.runCount); number(from.t, 0, 100);
    vector(from.initial); vector(from.h, true); one(from.method, 'spectral bloch');
    equal(from.state, (from.method === 'spectral' ? evolveSpectral : evolveBloch)(from.initial, from.h, from.t));
  } else {
    check(origin === 'family-transfer' && mode === 'time' && from.experiment === 'family');
    object(from, 'experiment resultId lambda delta branch state h');
    integer(from.resultId, 2, q.sessions.family.lab.runCount); number(from.delta, 0, 3); number(from.lambda, -3, 3);
    one(from.branch, 'lower upper'); vector(from.h, true); equal(from.h, [from.delta, 0, from.lambda]);
    equal(from.state, spectrum(from.h)[from.branch === 'upper' ? 'upper' : 'lower']);
  }
}
function qubit(q       ) {
  object(q, 'mode nextPanel timeIndex familyIndex branch panels sessions');
  const modes = 'state time family';
  one(q.mode, modes); object(q.sessions, modes); object(q.panels, modes); integer(q.nextPanel);
  integer(q.timeIndex, 0, 200); integer(q.familyIndex, 0, 200); one(q.branch, 'lower upper');
  const ids = new Set        ();
  for (const mode of ['state', 'time', 'family']         ) {
    const s = q.sessions[mode], { lab: l, draft: d } = s;
    object(s, 'lab draft openSections codeFragment origin transfer');
    sections(s.openSections, 'prepare-section state-options rotation-options operations-section sampling-section time-controls-section math-section method-section glossary-section exercises-section project-section hint-E01 hint-E02 hint-E03 hint-T01 hint-T02 hint-F01 hint-F02 hash-probabilities hash-rotate hash-spectral hash-spectrum hash-measure');
    one(s.codeFragment, 'probabilities rotate spectral spectrum measure');
    object(d, 'theta phi length preset rotationAxis rotationAngle measurementAxis protocol trials seed hx hy hz end method delta');
    number(d.theta, 0, 180); number(d.phi, 0, 360); number(d.length, 0, 1);
    one(d.preset, 'plusZ minusZ plusX minusX plusY mixed custom'); one(d.rotationAxis, 'x y z'); one(d.measurementAxis, 'x y z');
    one(d.protocol, 'x y z zz zxz'); one(d.method, 'bloch spectral');
    for (const k of ['rotationAngle','trials','seed','hx','hy','hz','end','delta']         ) {
      // Empty number editors are represented by an empty string on the wire.
      const value          = d[k];
      if (value === '') d[k] = NaN; else number(value);
    }
    object(l, 'current prepared seed operations operationCount time family batch runCount');
    vector(l.current); vector(l.prepared); seed(l.seed); integer(l.runCount, 2);
    operations(l.operations, l.operationCount);
    equal(l.current, l.operations.at(-1)?.state ?? l.prepared);
    if (!l.operationCount) equal(l.current, [1, 0, 0]);
    const lastPrep = [...l.operations].reverse().find(e => e.kind === 'prepare');
    if (lastPrep) equal(l.prepared, lastPrep.state);
    transfer(q, mode);
    timeRun(l.time, l.runCount); familyRun(l.family, l.runCount); batchRun(l.batch, l.runCount);
    if (mode !== 'state') check(l.batch === null && l.operations.every(e => e.kind === 'prepare'));
    check((mode === 'time' || l.time.id === 1) && (mode === 'family' || l.family.id === 2));
    check(l.time.id !== l.family.id && l.batch?.id !== l.time.id && l.batch?.id !== l.family.id);
    check(l.runCount === Math.max(l.time.id, l.family.id, l.batch?.id ?? 0));
    list(q.panels[mode], 1, 4);
    for (const p of q.panels[mode]) {
      object(p, 'id tool basis gamma collapsed pinned'); panelId(p, ids, q.nextPanel);
      one(p.tool, 'bloch density probabilities amplitudes ' + ({ state: 'outcomes', time: 'trajectory', family: 'spectrum' })[mode]);
      one(p.basis, 'x y z'); integer(p.gamma, 0, 360);
      const b = p.pinned;
      if (b === null) continue;
      object(b, 'mode r time family batch operations timeIndex familyIndex branch'); check(b.mode === mode);
      integer(b.timeIndex, 0, 200); integer(b.familyIndex, 0, 200); one(b.branch, 'lower upper');
      timeRun(b.time, l.time.id); familyRun(b.family, l.family.id); batchRun(b.batch, l.batch?.id ?? 0);
      if (b.time.id === l.time.id) equal(b.time, l.time);
      if (b.family.id === l.family.id) equal(b.family, l.family);
      if (b.batch && b.batch.id === l.batch?.id) equal(b.batch, l.batch);
      if (b.batch) check(b.batch.id !== b.time.id && b.batch.id !== b.family.id);
      list(b.operations, 0, 12);
      const count = b.operations.at(-1)?.index ?? 0;
      check(count <= l.operationCount); operations(b.operations, count);
      if (count === l.operationCount) equal(b.operations, l.operations);
      if (b.r !== null) vector(b.r);
      if (mode === 'time') equal(b.r, b.time.points[Math.round(b.timeIndex * (b.time.points.length - 1) / 200)].r);
      else if (mode === 'family') equal(b.r, b.family.points[b.familyIndex].data[b.branch]);
      else equal(b.r, b.operations.at(-1)?.state ?? [1, 0, 0]);
    }
  }
}

                                                                        
function params(p               ) {
  object(p, 'length mass'); number(p.length, 0.2, 5); number(p.mass, 0.1, 5);
}
function weight(x               ) { if (x !== null) number(x, 0, 1 + 1e-10); }
function boxRun(r            , limit        ) {
  object(r, 'id initial params end maxEnergyGap phaseGap sampleCount points');
  integer(r.id, 1, limit); coefficients(r.initial); params(r.params); number(r.end, 0.0001, 100);
  integer(r.sampleCount, 201, 16385); list(r.points, r.sampleCount);
  const energies = r.initial.flatMap((z, i) => z.re || z.im ? [boxEnergy(i + 1, r.params)] : []);
  const gap = Math.max(...energies) - Math.min(...energies);
  near(r.maxEnergyGap, gap);
  const n = r.sampleCount - 1;
  check(n === Math.max(200, Math.ceil(32 * gap * r.end / (2 * Math.PI))));
  near(r.phaseGap, gap * r.end / n);
  r.points.forEach((p, i) => {
    const t = r.end * i / n;
    equal(p, { t, moments: boxMoments(boxEvolve(r.initial, t, r.params), r.params) });
    number(p.moments.varianceX, 0); number(p.moments.leftProbability, 0, 1);
  });
}
function energyIndex(weights          , total        , draw        ) {
  let cumulative = 0, last = 0;
  for (const [i, weight] of weights.entries()) {
    if (weight > 0) last = i;
    cumulative += weight;
    if (draw * total < cumulative) return i;
  }
  return last; // Same boundary roundoff fallback as the energy measurement.
}
function energyRecords(events                      , batch                     , revision        , next        ) {
  list(events, 0, 12);
  events.forEach((e, i) => {
    object(e, 'index inputRevision params before state n energy probability draw seedBefore seedAfter');
    integer(e.index, 1, revision - 1); integer(e.inputRevision, e.index, revision - 1);
    if (i) check(e.index === events[i - 1].index + 1 && e.inputRevision > events[i - 1].inputRevision);
    params(e.params); coefficients(e.before); coefficients(e.state);
    integer(e.n, 1, e.before.length);
    recordedDraw(e.seedBefore, e.seedAfter, e.draw);
    const weights = e.before.map(z => z.re ** 2 + z.im ** 2);
    const total = weights.reduce((a, b) => a + b, 0);
    check(e.n === energyIndex(weights, total, e.draw) + 1);
    const w = weights[e.n - 1];
    near(e.energy, boxEnergy(e.n, e.params)); near(e.probability, w / total);
    equal(e.state, e.before.map((z, j) => j === e.n - 1
      ? { re: z.re / Math.sqrt(w), im: z.im / Math.sqrt(w) } : { re: 0, im: 0 }));
  });
  if (batch === null) return;
  object(batch, 'id inputRevision initial params trials counts probabilities energies seedBefore seedAfter');
  integer(batch.id, 2, next - 1); integer(batch.inputRevision, 1, revision); coefficients(batch.initial); params(batch.params);
  integer(batch.trials, 1, 2000);
  list(batch.counts, batch.initial.length);
  const weights = batch.initial.map(z => z.re ** 2 + z.im ** 2);
  equal(batch.probabilities, weights);
  equal(batch.energies, batch.initial.map((_, i) => boxEnergy(i + 1, batch.params)));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const counts = weights.map(() => 0);
  let cursor = batch.seedBefore;
  for (let trial = 0; trial < batch.trials; trial++) {
    const step = nextRandom(cursor);
    cursor = step.seed;
    counts[energyIndex(weights, total, step.value)]++;
  }
  check(cursor === batch.seedAfter && counts.every((count, i) => count === batch.counts[i]));
}
function box(b     ) {
  object(b, 'mode nextPanel nextResult state time panels drafts dataKinds fragments trialDraft seedDraft opened');
  one(b.mode, 'state time'); integer(b.nextPanel); integer(b.nextResult, 2);
  text(b.seedDraft); text(b.trialDraft);
  for (const map of [b.panels, b.drafts, b.dataKinds, b.fragments, b.opened]) object(map, 'state time');
  const { state: s, time: t } = b;
  object(s, 'current params revision retainedWeight preset prepared seed eventCount events batch');
  object(t, 'input run runInputRevision cursor cursorDraft endDraft');
  const presets = 'ground pair phase localized';
  integer(s.revision); seed(s.seed); integer(s.eventCount, 0, s.revision - 1); list(s.events, Math.min(s.eventCount, 12));
  coefficients(s.current); params(s.params); weight(s.retainedWeight); one(s.preset, presets + ' custom');
  for (const p of [s.prepared, t.input]) {
    object(p, 'coeffs params retainedWeight preset revision source');
    integer(p.revision); params(p.params); coefficients(p.coeffs); weight(p.retainedWeight);
    one(p.preset, presets + ' custom'); text(p.source);
    check((p.preset === 'localized') === (p.retainedWeight !== null));
    if (p === t.input && /^state-[1-9]\d*$/.test(p.source)) integer(Number(p.source.slice(6)), 1, s.revision);
    else one(p.source, 'preset coefficients exercise reprepare');
  }
  check(s.prepared.revision <= s.revision); equal(s.params, s.prepared.params);
  energyRecords(s.events, s.batch, s.revision, b.nextResult);
  check((s.events.at(-1)?.index ?? 0) === s.eventCount);
  if (s.prepared.revision === s.revision) {
    equal(s.current, s.prepared.coeffs); check(s.preset === s.prepared.preset && s.retainedWeight === s.prepared.retainedWeight);
  } else {
    const last = s.events.at(-1);
    check(last && last.inputRevision === s.revision - 1 && s.retainedWeight === null && s.preset === 'custom');
    equal(s.current, last.state); equal(s.params, last.params);
  }
  boxRun(t.run, b.nextResult - 1); integer(t.runInputRevision, 1, t.input.revision);
  check(t.run.id !== s.batch?.id && b.nextResult === 1 + Math.max(t.run.id, s.batch?.id ?? 0));
  if (t.input.revision === t.runInputRevision) { equal(t.input.coeffs, t.run.initial); equal(t.input.params, t.run.params); }
  number(t.cursor, 0, t.run.end); text(t.cursorDraft); text(t.endDraft);
  const ids = new Set        ();
  for (const mode of ['state', 'time']         ) {
    const d = b.drafts[mode];
    object(d, 'length mass modes preset coeffs'); text(d.length); text(d.mass); text(d.modes); one(d.preset, presets);
    list(d.coeffs, 16); d.coeffs.forEach(c => draft(c, 're im'));
    one(b.dataKinds[mode], mode === 'time' ? 'history coefficients position' : s.batch ? 'batch coefficients position' : 'coefficients position');
    one(b.fragments[mode], 'box-wavefunction box-evolution box-energy-measurement');
    list(b.panels[mode], 1, 4);
    for (const p of b.panels[mode]) {
      object(p, 'id tool collapsed pinned wave coefficientView momentView yMax'); panelId(p, ids, b.nextPanel);
      one(p.tool, 'density wavefunction coefficients moments ' + (mode === 'time' ? 'trajectory' : 'outcomes'));
      one(p.wave, 'both real imaginary'); one(p.coefficientView, 'coefficients probabilities energies');
      one(p.momentView, 'meanX varianceX leftProbability'); number(p.yMax, 0.1, 36);
      const pin = p.pinned;
      if (pin === null) continue;
      object(pin, 'mode coeffs params revision time run retainedWeight batch events'); check(pin.mode === mode);
      params(pin.params); coefficients(pin.coeffs); weight(pin.retainedWeight);
      if (mode === 'state') {
        integer(pin.revision, 1, s.revision); check(pin.time === null && pin.run === null);
        energyRecords(pin.events, pin.batch, pin.revision, b.nextResult);
        check((pin.events.at(-1)?.index ?? 0) <= s.eventCount);
        if (pin.batch) {
          check(s.batch && pin.batch.id <= s.batch.id && pin.batch.id !== t.run.id);
          if (pin.batch.id === s.batch.id) equal(pin.batch, s.batch);
        }
        if (pin.revision === s.revision) { equal(pin.coeffs, s.current); equal(pin.params, s.params); equal(pin.events, s.events); }
      } else {
        check(pin.run && pin.batch === null && pin.retainedWeight === null); list(pin.events, 0);
        boxRun(pin.run, t.run.id); check(pin.revision === pin.run.id && pin.run.id !== s.batch?.id);
        if (pin.run.id === t.run.id) equal(pin.run, t.run);
        number(pin.time, 0, pin.run.end); equal(pin.params, pin.run.params);
        equal(pin.coeffs, boxEvolve(pin.run.initial, pin.time, pin.params));
      }
    }
    const tables = b.panels[mode].filter(p => p.tool === 'coefficients').map(p => `box-table-${p.id}`);
    sections(b.opened[mode], 'box-preparation-section box-coefficients box-energy-controls box-transfer-section box-time-controls box-exercises-section box-project-section box-math-section box-method-section box-glossary-section box-hint-E04 box-hint-E05 box-hash-wavefunction box-hash-evolution box-hash-energy-measurement', tables);
  }
}

function ritz(r               , coupling        ) {
  object(r, 'coupling basisSize energy vector residual x2'); check(r.coupling === coupling);
  integer(r.basisSize, 2, 32); list(r.vector, r.basisSize);
  r.vector.forEach(x => number(x)); near(Math.hypot(...r.vector), 1, 2e-12);
  number(r.energy, 0.49, 2.01); number(r.residual, 0, 1e-8);
  const h = anharmonicHamiltonian(r.basisSize, r.coupling);
  const residual = h.map((row, i) => row.reduce((s, x, j) => s + x * r.vector[j], 0) - r.energy * r.vector[i]);
  near(r.residual, Math.hypot(...residual), 1e-11);
  const m = oscillatorMoments(r.vector.map(re => ({ re, im: 0 })), { mass: 1, omega: 1 });
  near(r.x2, m.varianceX + m.meanX ** 2);
}

/** Shared with the scoped v1 reader. Never changes the optimizer, RNG, or live editors. */
export function decodeOscillator(value         )                      {
  const w = value                       ;
  object(w, 'schema schemaVersion mode motionDraft methodDraft motionRun direct refined variational timeCursor iterationCursor');
  check(w.schema === 'quantum-oscillator-workspace' && w.schemaVersion === 1);
  one(w.mode, 'motion methods'); draft(w.motionDraft, 'alphaRe alphaIm modes end mass omega');
  draft(w.methodDraft, 'coupling basis beta0 step iterations');
  const { motionRun: r, direct, refined, variational: v } = w;
  object(r, 'initial params end points sampleCount retainedWeight'); coefficients(r.initial, 32);
  object(r.params, 'mass omega'); number(r.params.mass, 0.1, 5); number(r.params.omega, 0.1, 5);
  number(r.end, 0.001, 100); number(w.timeCursor, 0, r.end);
  integer(r.sampleCount, 201, 16385); list(r.points, r.sampleCount);
  const { mass, omega } = r.params;
  check(r.sampleCount === Math.max(201, Math.ceil(64 * omega * r.end / (2 * Math.PI)) + 1));
  // The old file retains the applied coherent amplitude in c1 / c0, independently of the draft.
  const c0 = r.initial[0]; check(c0.re > 0 && c0.im === 0);
  const a = r.initial[1].re / c0.re, b = r.initial[1].im / c0.re;
  check(a * a + b * b <= 25 + 1e-12);
  number(r.retainedWeight, 0, 1 + 1e-10);
  near(r.retainedWeight, Math.exp(-a * a - b * b) / (c0.re ** 2), 1e-12);
  r.initial.slice(1).forEach((z, i) => {
    const prev = r.initial[i], scale = Math.sqrt(i + 1);
    near(z.re, (prev.re * a - prev.im * b) / scale);
    near(z.im, (prev.re * b + prev.im * a) / scale);
  });
  r.points.forEach((p, i) => {
    const t = r.end * i / (r.sampleCount - 1), cos = Math.cos(omega * t), sin = Math.sin(omega * t);
    const moments = oscillatorMoments(oscillatorEvolve(r.initial, t, r.params), r.params);
    equal(p, { t, ...moments, classicalX: Math.sqrt(2 / (mass * omega)) * (a * cos + b * sin),
      classicalP: Math.sqrt(2 * mass * omega) * (b * cos - a * sin) });
    number(p.varianceX, 0); number(p.varianceP, 0);
  });
  object(v, 'coupling beta0 step iterations points'); number(v.coupling, 0, 2);
  number(v.beta0, 0.05, 20); number(v.step, 0.001, 2); integer(v.iterations, 1, 500);
  list(v.points, v.iterations + 1); integer(w.iterationCursor, 0, v.iterations);
  ritz(direct, v.coupling); ritz(refined, v.coupling);
  check(direct.basisSize <= 24 && refined.energy <= direct.energy + 1e-10);
  // The original unedited 12-mode example shipped with a separate 28-mode reference.
  check(refined.basisSize === Math.max(24, direct.basisSize + 8)
    || (direct.basisSize === 12 && v.coupling === 0.2 && refined.basisSize === 28));
  v.points.forEach((p, i) => {
    number(p.beta, 0.05, 20); check(p.iteration === i);
    equal(p, { iteration: i, beta: p.beta, energy: gaussianEnergy(p.beta, v.coupling), gradient: gaussianGradient(p.beta, v.coupling) });
    if (!i) return check(p.beta === v.beta0);
    // Validate one recorded transition, including the order of bounded backtracking.
    const beta = v.points[i - 1].beta;
    const energy = gaussianEnergy(beta, v.coupling), gradient = gaussianGradient(beta, v.coupling);
    for (let n = 0; n < 12; n++) {
      const candidate = Math.max(0.05, Math.min(20, beta - (v.step / 2 ** n) * gradient));
      if (gaussianEnergy(candidate, v.coupling) <= energy) return check(p.beta === candidate);
    }
    check(p.beta === beta); // All attempts exhausted.
  });
  return w;
}

export function parseBounded(raw        )          {
  if (raw.length > MAX_BYTES || new TextEncoder().encode(raw).length > MAX_BYTES) throw new TooLarge();
  // Bound nesting and token counts before allocating object graphs, including unknown fields.
  let quoted = false, depth = 0, records = 0, items = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quoted && c === '\\') { i++; continue; }
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '{' || c === '[') check(++depth <= 24 && ++records <= 400000);
    if (c === '}' || c === ']') check(--depth >= 0);
    if (c === ',') check(++items <= 1800000);
  }
  return JSON.parse(raw);
}
export function decode(raw        )                                            {
  const w = parseBounded(raw)             ;
  if ((w                         )?.kind === 'quantum-lab-setup') throw new SetupOnly();
  const version = (w                              ).schemaVersion;
  check(typeof version === 'number' && [1,2,3,4,5].includes(version));
  const legacy = version === 1;
  const fields = 'kind schemaVersion system provenance qubit box oscillator';
  object(w, fields + (legacy ? '' : ' scattering') + (version >= 3 ? ' potentialMode well' : '')
    + (version >= 4 ? ' double' : '') + (version === 5 ? ' resonance' : ''));
  check(w.kind === 'quantum-lab-workspace');
  one(w.system, legacy ? 'qubit box oscillator' : 'qubit box oscillator scattering');
  const p = w.provenance;
  object(p, 'version sourceRevision numericalSourceHashes'); text(p.version);
  check(/^\d+\.\d+\.\d+$/.test(p.version));
  check(p.sourceRevision === null || (typeof p.sourceRevision === 'string' && /^[a-f0-9]{40}$/.test(p.sourceRevision)));
  if (p.numericalSourceHashes !== null) {
    let files = 'src/quantum.ts src/box.ts src/oscillator.ts';
    // A migrated save retains its original build provenance.
    if (!legacy && Object.hasOwn(p.numericalSourceHashes, 'src/scattering.ts')) {
      files += ' src/scattering.ts';
      if (version >= 3 && Object.hasOwn(p.numericalSourceHashes, 'src/finite-well.ts')) {
        files += ' src/finite-well.ts';
        if (version >= 4 && Object.hasOwn(p.numericalSourceHashes, 'src/double-well.ts')) {
          files += ' src/double-well.ts';
          if (version === 5 && Object.hasOwn(p.numericalSourceHashes, 'src/double-barrier.ts')) files += ' src/double-barrier.ts';
        }
      }
    }
    object(p.numericalSourceHashes, files);
    for (const hash of Object.values(p.numericalSourceHashes)) check(typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash));
  }
  qubit(w.qubit); box(w.box);
  object(w.oscillator, 'session opened appliedAlpha'); object(w.oscillator.opened, 'motion methods');
  for (const names of Object.values(w.oscillator.opened))
    sections(names, 'osc-motion-controls osc-method-controls osc-advanced osc-persistence osc-math osc-method osc-exercises osc-diagnostics osc-hash-coherent osc-hash-ritz osc-hash-variational');
  decodeOscillator(w.oscillator.session);
  const [c0, c1] = w.oscillator.session.motionRun.initial;
  equal(w.oscillator.appliedAlpha, { re: c1.re / c0.re, im: c1.im / c0.re });
  if (legacy) w.scattering = initialScattering();
  else validateScattering(w.scattering);
  if (version < 3) {
    w.potentialMode = 'stationary';
    w.well = initialWell();
  } else {
    one(w.potentialMode, version === 3 ? 'stationary bound' : version === 4 ? 'stationary bound double' : 'stationary bound double resonance');
    validateWell(w.well);
  }
  if (version < 4) {
    w.double = initialDouble();
  } else validateDouble(w.double);
  if (version < 5) {
    w.schemaVersion = 5;
    w.resonance = initialResonance();
  } else validateResonance(w.resonance);
  return { candidate: w, version };
}
export function encode(w           )         {
  const raw = JSON.stringify(w, (_, x) => Number.isNaN(x) ? '' : x);
  decode(raw); // Validate before the single atomic storage write, including size and incomplete drafts.
  return raw;
}
