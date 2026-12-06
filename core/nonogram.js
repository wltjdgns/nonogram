(function (root) {
  const SIZES = [5, 10, 15, 20];
  const LEVELS = [1, 2, 3, 4, 5];
  const LEVEL_LABELS = { 1: '아주 쉬움', 2: '쉬움', 3: '보통', 4: '어려움', 5: '아주 어려움' };
  const MIN_FILL = 0.35, MAX_FILL = 0.70;
  // fill drawn per level; below these lower ends random grids almost never land on the level, so drawing there only wastes time.
  // Level 1 grids are smoothed noise this dense, so runs are long and most lines overlap on the empty board
  const LEVEL_FILL = { 1: [0.65, 0.85], 2: [0.55, 0.70], 3: [0.55, 0.70], 4: [0.50, 0.70], 5: [0.45, 0.70] };
  // effort quintiles over line-solvable random candidates (20000 / 10000 / 5000 / 5000 samples for 5 / 10 / 15 / 20, seeded);
  // re-measure with `node tests/tools/measure-effort.cjs`. Levels map onto them as
  // 1 = below CUTS[0] and easy shape (easyShape), 2 = below CUTS[0], 3 = CUTS[0]..mid(CUTS[0], CUTS[1]),
  // 4 = that mid..CUTS[2], 5 = CUTS[2]..CUTS[3] (generate never goes past CUTS[3])
  const CUTS = {
    5: [12.7, 14.5, 16.5, 19.8],
    10: [32.5, 38.5, 44.9, 53.9],
    15: [57.77, 67.37, 78.97, 94.37],
    20: [86.55, 100.45, 117.25, 142.55],
  };

  function runs(cells) {
    const out = [];
    let run = 0;
    for (const v of cells) {
      if (v) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  }

  const rowOf = (size, grid, r) => Array.from({ length: size }, (_, c) => grid[r * size + c]);
  const colOf = (size, grid, c) => Array.from({ length: size }, (_, r) => grid[r * size + c]);

  function clues(size, solution) {
    const bits = Array.from(solution, Number);
    const lines = get => Array.from({ length: size }, (_, i) => runs(get(size, bits, i)));
    return { rows: lines(rowOf), cols: lines(colOf) };
  }

  // line: -1 unknown, 0 empty, 1 filled. Returns the refined line, or null on contradiction.
  function solveLine(clue, line) {
    const blocks = clue[0] === 0 ? [] : clue;
    const n = line.length, k = blocks.length, m = n + 1;
    const cell = i => (i < n ? line[i] : 0);
    const emptyBefore = new Int32Array(m + 1);
    for (let i = 0; i < m; i++) emptyBefore[i + 1] = emptyBefore[i] + (cell(i) === 0 ? 1 : 0);
    const fits = (s, len) => s + len < m && emptyBefore[s + len] === emptyBefore[s] && cell(s + len) !== 1;

    const idx = (i, j) => i * (k + 1) + j;
    const fwd = new Uint8Array((m + 1) * (k + 1));
    const bwd = new Uint8Array((m + 1) * (k + 1));
    fwd[idx(0, 0)] = 1;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j <= k; j++) {
        if (!fwd[idx(i, j)]) continue;
        if (cell(i) !== 1) fwd[idx(i + 1, j)] = 1;
        if (j < k && fits(i, blocks[j])) fwd[idx(i + blocks[j] + 1, j + 1)] = 1;
      }
    }
    if (!fwd[idx(m, k)]) return null;

    bwd[idx(m, k)] = 1;
    for (let i = m - 1; i >= 0; i--) {
      for (let j = k; j >= 0; j--) {
        bwd[idx(i, j)] =
          (cell(i) !== 1 && bwd[idx(i + 1, j)]) ||
          (j < k && fits(i, blocks[j]) && bwd[idx(i + blocks[j] + 1, j + 1)]) ? 1 : 0;
      }
    }

    const canEmpty = new Uint8Array(n);
    const fillDiff = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= k; j++) {
        if (!fwd[idx(i, j)]) continue;
        if (cell(i) !== 1 && bwd[idx(i + 1, j)]) canEmpty[i] = 1;
        if (j < k && fits(i, blocks[j]) && bwd[idx(i + blocks[j] + 1, j + 1)]) {
          fillDiff[i]++;
          fillDiff[i + blocks[j]]--;
          if (i + blocks[j] < n) canEmpty[i + blocks[j]] = 1;
        }
      }
    }
    const out = line.slice();
    let canFill = 0;
    for (let i = 0; i < n; i++) {
      canFill += fillDiff[i];
      if (canFill > 0 && !canEmpty[i]) out[i] = 1;
      else if (canFill === 0 && canEmpty[i]) out[i] = 0;
    }
    return out;
  }

  // sweeps rows then columns until nothing changes; counts what a human would have to do
  function runSolver(size, clueSet) {
    const grid = new Array(size * size).fill(-1);
    const lines = [];
    for (let i = 0; i < size; i++) lines.push({ clue: clueSet.rows[i], idx: Array.from({ length: size }, (_, p) => i * size + p) });
    for (let i = 0; i < size; i++) lines.push({ clue: clueSet.cols[i], idx: Array.from({ length: size }, (_, p) => p * size + i) });
    let visits = 0, sweeps = 0, firstSweep = 0, changed = true;
    while (changed) {
      changed = false;
      sweeps++;
      for (const { clue, idx } of lines) {
        const line = idx.map(i => grid[i]);
        if (!line.includes(-1)) continue;
        const solved = solveLine(clue, line);
        if (!solved) return null;
        let found = 0;
        for (let p = 0; p < size; p++) if (solved[p] !== line[p]) { grid[idx[p]] = solved[p]; found++; }
        if (found) { visits++; changed = true; if (sweeps === 1) firstSweep += found; }
      }
    }
    if (grid.includes(-1)) return null;
    const solution = grid.join('');
    const normalize = set => JSON.stringify([set.rows, set.cols].map(ls => ls.map(l => (l.length ? l : [0]))));
    if (normalize(clues(size, solution)) !== normalize(clueSet)) return null;
    return { solution, visits, sweeps, firstShare: firstSweep / (size * size) };
  }

  function solveByLines(size, clueSet) {
    const r = runSolver(size, clueSet);
    return r && r.solution;
  }

  // progressing line visits + sweeps (the last sweep only confirms) + a term for how little the first sweep gives
  const effortOf = (size, r) => r.visits + r.sweeps - 1 + 2 * size * (1 - r.firstShare);

  function effort(size, clueSet) {
    const r = runSolver(size, clueSet);
    return r && effortOf(size, r);
  }

  const solvableByLines = (size, clueSet) => solveByLines(size, clueSet) !== null;

  // 3x3 box blur of the noise, thresholded at the density quantile: same fill, long runs instead of speckle
  function smoothGrid(size, noise, density) {
    const at = (y, x) => (y < 0 || x < 0 || y >= size || x >= size ? null : noise[y * size + x]);
    const blurred = noise.map((_, i) => {
      const y = Math.floor(i / size), x = i % size, near = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = at(y + dy, x + dx); if (v !== null) near.push(v); }
      return near.reduce((a, b) => a + b, 0) / near.length;
    });
    const cut = [...blurred].sort((a, b) => a - b)[Math.ceil(density * size * size)] ?? Infinity;
    return blurred.map(v => (v < cut ? '1' : '0')).join('');
  }

  // one random grid (smoothed when `smooth`); null when a row or column would be empty
  function candidate(size, rng, [lo, hi] = [MIN_FILL, MAX_FILL], smooth = false) {
    const density = lo + rng() * (hi - lo);
    const noise = Array.from({ length: size * size }, () => rng());
    const solution = smooth ? smoothGrid(size, noise, density) : noise.map(v => (v < density ? '1' : '0')).join('');
    const filled = solution.split('1').length - 1;
    if (filled < lo * size * size || filled > hi * size * size) return null;
    const c = clues(size, solution);
    if (c.rows.some(r => r[0] === 0) || c.cols.some(r => r[0] === 0)) return null;
    return { solution, clues: c };
  }

  // beginner shape: dense, few runs per line, and three quarters of the lines give cells on the empty board
  function easyShape(size, clueSet) {
    const lines = [...clueSet.rows, ...clueSet.cols];
    const blank = new Array(size).fill(-1);
    const filled = clueSet.rows.flat().reduce((a, b) => a + b, 0);
    const startable = lines.filter(l => solveLine(l, blank).some(v => v !== -1)).length;
    const runsPerLine = lines.reduce((a, l) => a + l.length, 0) / lines.length;
    return filled >= LEVEL_FILL[1][0] * size * size && startable >= 0.75 * lines.length && runsPerLine <= 1 + 0.08 * size;
  }

  function levelOf(size, e, clueSet) {
    const [c0, c1, c2] = CUTS[size];
    const level = 2 + [c0, (c0 + c1) / 2, c2].filter(cut => e >= cut).length;
    return level === 2 && easyShape(size, clueSet) ? 1 : level;
  }

  // 5 also covers anything harder than the level-5 band
  function rate(size, clueSet) {
    const e = effort(size, clueSet);
    return e === null ? null : levelOf(size, e, clueSet);
  }

  // level 1 draws smoothed dense grids, the others plain random grids;
  // rejection keeps whichever grid rates as the requested level (and stays below CUTS[3])
  function generate(size, level, rng = Math.random) {
    if (!CUTS[size] || !LEVELS.includes(level)) throw new Error('bad size or level: ' + size + ' ' + level);
    for (;;) {
      const c = candidate(size, rng, LEVEL_FILL[level], level === 1);
      if (!c) continue;
      const r = runSolver(size, c.clues);
      if (!r || r.solution !== c.solution) continue;
      const e = effortOf(size, r);
      if (e < CUTS[size][3] && levelOf(size, e, c.clues) === level) return { size, level, solution: c.solution };
    }
  }

  const api = { SIZES, LEVELS, LEVEL_LABELS, CUTS, LEVEL_FILL, generate, candidate, clues, solveByLines, solvableByLines, effort, rate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Nonogram = api;
})(typeof window !== 'undefined' ? window : globalThis);
