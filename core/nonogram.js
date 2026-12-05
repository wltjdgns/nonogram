(function (root) {
  const SIZES = [5, 10, 15];
  const MIN_FILL = 0.45, MAX_FILL = 0.65;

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

  function solveByLines(size, clueSet) {
    const grid = new Array(size * size).fill(-1);
    const lines = [];
    for (let i = 0; i < size; i++) {
      lines.push({ clue: clueSet.rows[i], at: p => i * size + p });
      lines.push({ clue: clueSet.cols[i], at: p => p * size + i });
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const { clue, at } of lines) {
        const line = Array.from({ length: size }, (_, p) => grid[at(p)]);
        if (!line.includes(-1)) continue;
        const solved = solveLine(clue, line);
        if (!solved) return null;
        for (let p = 0; p < size; p++) {
          if (solved[p] !== line[p]) { grid[at(p)] = solved[p]; changed = true; }
        }
      }
    }
    if (grid.includes(-1)) return null;
    const solution = grid.join('');
    const normalize = set => JSON.stringify([set.rows, set.cols].map(ls => ls.map(l => (l.length ? l : [0]))));
    return normalize(clues(size, solution)) === normalize(clueSet) ? solution : null;
  }

  const solvableByLines = (size, clueSet) => solveByLines(size, clueSet) !== null;

  function generate(size, rng = Math.random) {
    for (;;) {
      const density = MIN_FILL + rng() * (MAX_FILL - MIN_FILL);
      const solution = Array.from({ length: size * size }, () => (rng() < density ? '1' : '0')).join('');
      const filled = solution.split('1').length - 1;
      if (filled < MIN_FILL * size * size || filled > MAX_FILL * size * size) continue;
      const c = clues(size, solution);
      if (c.rows.some(r => r[0] === 0) || c.cols.some(r => r[0] === 0)) continue;
      if (solveByLines(size, c) === solution) return { size, solution };
    }
  }

  const api = { SIZES, generate, clues, solveByLines, solvableByLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Nonogram = api;
})(typeof window !== 'undefined' ? window : globalThis);
