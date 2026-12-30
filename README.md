# Quantum laboratory · Квантын лаборатори

A Mongolian-first browser laboratory for quantum mechanics. Choose a physical system and an experiment: a qubit for preparation and measurement, a one-dimensional box for superpositions, a harmonic oscillator for dynamics and method comparisons, or a 1D potential for stationary scattering and bound states.

**Open the laboratory:** https://gantemur.github.io/quantum/

## Run locally

Use Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:4173`. The application makes no external runtime requests. The English option is in the header. Language preference is stored locally when browser storage is available. Saving or restoring experiments is always explicit.

`npm run build` produces a self-contained static site in `dist/`. It uses Node's TypeScript stripping, native browser modules, SVG, and CSS. There is no application framework or numerical runtime dependency. Serve the generated directory over HTTP; do not open the HTML using a `file:` URL.

## Explore

The **System** selector chooses the model; **Experiment** chooses an investigation with its own preparation, method settings, results, cursor, and panels. Navigation preserves each workspace during the page session. Explicit transfer buttons copy a prepared or selected state into another experiment. Editing settings leaves calculated results attached to their original inputs until you calculate again.

- **State and measurement:** prepare any Bloch-ball state using direction and length, rotate it, inspect a density matrix or pure-state amplitudes in the x/y/z basis, predict outcomes, and explicitly sample a projective measurement.
- **Repeated preparations:** run one-axis, z → z, or z → x → z protocols on independently prepared copies. Predicted joint probabilities and sampled counts remain attached to that run's input and seed.
- **Time evolution:** calculate a bounded trajectory for a fixed `H = h · sigma`, using either a spectral unitary or a Bloch rotation. The whole curve and selected states remain available as static results.
- **Spectrum and parameter:** inspect the energies and eigenstates of `H(lambda) = Delta sigma_x + lambda sigma_z`. Lambda indexes separate Hamiltonians; it does not imply a physical ramp.

- **Box state construction:** edit 1–16 complex eigenstate coefficients, normalize and apply a preparation, inspect the position wavefunction/density and energy populations, measure energy, and sample independently prepared copies. A fixed localized target makes cutoff comparisons meaningful.
- **Box evolution:** evolve an applied finite superposition analytically, inspect an exact selected time, and compare its mean-position history with conserved energy populations. Length, mass, cutoff, method, and actual result inputs remain visible.
- **Oscillator coherent motion:** choose the complex amplitude, mass, frequency, time interval, and number of modes; compare the full finite-expansion expectation values, uncertainty, classical trajectory, and exact selected-time spatial density. The reported retained weight quantifies coherent-state truncation before renormalization.
- **Anharmonic ground state:** compare a Rayleigh–Ritz calculation, a separate larger-basis reference, and a one-parameter Gaussian variational calculation with its complete algorithm-iteration history. Physical time is never confused with iteration number.

Panels have independent representation settings and can be added, removed, collapsed, featured, duplicated, or pinned to a result. Viewing and layout changes do not perform measurements or consume random draws. The learning area below the workspace contains mathematics, actual source excerpts, contextual exercises, hints, and bounded projects in Mongolian and English.

### Stationary scattering

Open `?system=scattering` for left incidence on a barrier, attractive well or step. In reduced units ℏ = m = 1, V on the left is zero. The incoming wave has amplitude one. Reference r to x = 0 and t to the right interface (also zero for a step). Compare R = |r|² and T = Re(kR)|t|²/kL. The threshold wave is constant on the right and a closed channel decays. Both carry zero transmitted current. Spatial density is relative to the incoming wave.

Calculate applies the potential and energy drafts. Inspect energy uses the applied potential. Scans cover E = 0.05–10 at 200, 399 or 797 points. The CSV also includes the selected energy if off-grid. A coarse scan can miss a resonance even when matching residuals are tiny. Matching uses scaled trigonometric or hyperbolic functions, including the linear limit at the layer threshold. Spatial samples only draw the solution. E10 compares flux with amplitude across different leads.

### Bound states in a finite well

Open `?system=scattering&experiment=bound` or choose **Finite-well bound levels** in the same 1D system. Set depth D (0.001–50) and full width a (0.1–6) in reduced units ℏ = m = 1. The well is centered at zero, with V = −D inside and V = 0 outside. Choose a level and compare its nodes and outside probability. Pin a plot to keep an earlier state visible. The two experiments retain separate inputs and results.

Each branch nπ/2 < ρ = (a/2)√(2D) contributes one level, at most 20. Bisection in the phase measured from that branch start avoids tangent poles. Equality at the computed threshold is excluded. Nonzero depth differences within 64 machine epsilons times the threshold are flagged unresolved. Relative binding energies become sensitive to input rounding as the depth difference shrinks. Normalization includes both infinite tails. Changing the displayed half-range or sample count (385–1537) leaves the spectrum and normalization unchanged. Tests independently refine a Dirichlet grid up to 4095 interior sites and 55 bisections per reference energy.

### Double-well splitting

Open `?system=scattering&experiment=double` to explore two unit-width wells in reduced units ℏ = m = 1. Set the depth D (0.5–4) and gap g (0–6). With h = g/2 the potential is −D on h < |x| < h + 1 and zero elsewhere. At g = 0 this is one well of width 2. Pin the even wave, then compare the odd state at the same gap. Increase g and read the splitting ΔE even when the lines overlap. Each calculation is stationary.

Neumann cuts bound the count by two since q = √(2D) < π. The even ground state always binds. The odd zero-energy outer slope is cos q − hq sin q. A negative slope admits an odd level. The computed onset is g = 2/(q tan q), taken as zero when q equals π/2. Equality excludes a nondecaying tail. A nonzero offset with slope magnitude within 64 machine epsilons is flagged unresolved. Close to onset the relative binding energy is sensitive to rounding of the gap and onset.

The matching solver bisects each allowed parity separately for up to 100 steps, propagating the gap solution through the right well and matching to a decaying exterior. Both tails enter the norm. The chart reports omitted probability and uses at most 1537 samples. Tests compare against a separate Dirichlet grid with up to 4095 interior nodes.

### Double-barrier resonance

Open `?system=scattering&experiment=resonance`. Two unit barriers of height H enclose a gap g (both 0–4). At H = g = 2 compare the selected E = 1 with **Inspect first peak**. Try H = g = 4 to see how a coarse energy grid misses a narrow peak. Refine the window and compare the solved center and half-height crossings with the sampled maximum. Calculate evaluates any E from 0.05 to 4 directly and returns to the full range.

The incident amplitude is one at x = 0. The outgoing wave is t exp(ik(x−2−g)). Equal lead velocities give T = |t|². Phase is wrapped in radians and the free phase is k(2+g) modulo 2π. The scan shows stationary fields in reduced units. The sub-barrier search bisects reflection zeros and reports widths only for bracketed half heights. A resolved view needs both crossings and at least ten intervals per width. Pins retain the applied solution and scan. CSV includes the selected energy even off the mesh.

### Save and resume

Open **Workspace & files** in any experiment. **Save in browser** stores a single workspace on this device and origin. **Restore from browser** reads that slot. For a portable copy use **Download workspace JSON**, then **Import workspace JSON** in a fresh browser. Both routes use `quantum-lab-workspace` version 5. Version 1 files keep their seven experiments and gain the default scattering barrier. Both v1 and v2 gain the default bound ground state at D = a = 2. Versions 1–3 gain the even double-well state at D = 2, g = 1. Versions 1–4 gain the double barrier at H = g = 2 and E = 1. Browser saves use a separate v5 slot. Restore falls back to v4, v3, v2 and then v1 if newer slots are absent. All older slots remain available separately. A restore replaces all eleven experiments after validation and confirmation. It opens paused, retaining the local language. Nothing loads automatically. Files work with storage disabled. The file limit is 32 MiB. Browser quotas may be smaller, especially with long pinned histories. A failed save leaves the old slot intact.

A workspace keeps the selected experiments, editable drafts, applied inputs, transfers, current states, last 12 individual operations per measurement experiment, latest independent batches, random streams, results, cursors, panel bindings, controls and learning disclosures. Only the history retained by the lab is included. Pins contain independent snapshots. Saved source information stays separate from the running build and its code excerpts. A workspace is a record of results, not a verification of their authorship. Focus, scrolling, temporary notices, file-picker state and incomplete keystrokes that a browser number field exposes as blank are transient. Advanced controls, diagnostic tables and code start closed.

**Setup JSON**, **Data CSV** and **Figure SVG** apply to the active experiment. Setup records cannot restore a whole lab. CSV contains the current applied result with provenance in comment lines. SVG exports the first expanded graph with its actual binding, including a pinned reference. Under oscillator methods, **Oscillator only · v1** still uses its own browser slot and replaces only those two experiments. The oscillator retains its fixed panels.

## Scientific conventions

The state is `rho = (I + r · sigma)/2`, with `|r| <= 1`. The Hamiltonian is traceless, `H = h · sigma`, in units with `hbar = 1`. Pauli measurements have outcomes ±1; physical spin components have outcomes ±hbar/2. A mixed state is represented by its density matrix, without a fictitious unique ket. At `h = 0`, the full space is degenerate and the tool does not choose an arbitrary eigenaxis.

The box is on `[0,L]`, with `hbar=1`, positive mass, and a maximum of 16 sine modes. Spectral phases and moments are analytic for the chosen finite expansion; the localized target projection uses numerical quadrature. Retained target weight is reported separately from the normalized prepared state and from left-half probability.

See [the qubit mathematical guide](docs/MATHEMATICS.md), [the box guide](docs/BOX.md), and [the oscillator guide](docs/OSCILLATOR.md) for formulas, normalization, numerical diagnostics, resource bounds, and code provenance.

## Checks

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The numerical tests include hand-checkable spin states and matrix elements, independent complex-series evolution references, phase and basis conventions, measurements, conditional protocols, and seeded batching. Orchestration tests check retained inputs, explicit RNG use, bounds, and result ownership. Browser checks exercise the actual controls and presentation invariants. Browser emulation does not establish physical-device performance.

## Source guide

| File | Responsibility |
| --- | --- |
| `src/quantum.ts` | Pure numerical functions; no UI, hidden clock, or internal RNG state |
| `src/box.ts` | Box modes, complex expansions, analytic moments, spectral histories, and energy measurement |
| `src/oscillator.ts` | Coherent-state expansions, full operator moments, Rayleigh–Ritz, and variational iteration |
| `src/oscillator-ui.ts` | Oscillator experiment controls, plots, learning area, bounded browser persistence |
| `src/box-ui.ts` | Box experiment workspaces, explicit operations, retained results, panels, and exercises |
| `src/double-barrier.ts` | Symmetric scattering, internal fields and sub-barrier resonances |
| `src/double-well.ts` | Parity matching, splitting, full-line states and penetration |
| `src/finite-well.ts` | Bound levels, normalized wavefunctions and tails |
| `src/scattering.ts` | Stationary matching, flux, interface residuals and field samples |
| `src/workspace.ts` | Bounded workspace format and detached validation |
| `src/exports.ts` | CSV formatting and portable SVG/download assembly |
| `src/lab.ts` | Explicit operations and immutable-by-convention result records |
| `src/plots.ts` | Static SVG renderers |
| `src/main.ts` | Experiment controls, linked selections, independent panels, and learning integration |
| `src/i18n.ts`, `src/lessons.ts`, `src/box-lessons.ts` | Mongolian/English interface and original teaching content |
| `scripts/build.mjs` | Type stripping, static-site assembly, and exact source-excerpt extraction |

The build attaches a SHA-256 of each numerical source file to its excerpts. A clean Git checkout or a supplied full `SOURCE_REVISION` also gives immutable source links. Local uncommitted builds are labelled as source snapshots.
