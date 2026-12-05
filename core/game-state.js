(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const Nonogram = isNode ? require('./nonogram.js') : root.Nonogram;
  if (!Nonogram) throw new Error('game-state.js: load nonogram.js before game-state.js');
  const LOCK_MS = 5000;
  const UNKNOWN = 0, FILLED = 1, MARK = 2, AUTO_X = 3;
  const MATCH_RULES = { lockMs: LOCK_MS, maxMistakes: null };
  const SOLO_RULES = { lockMs: 0, maxMistakes: 3 };

  function create(size, solution, startedAt, rules = MATCH_RULES) {
    return {
      size, solution,
      cells: new Array(size * size).fill(UNKNOWN),
      mistakes: 0, lockedUntil: 0, history: [],
      startedAt, finishedAt: null, failedAt: null, rules, helped: false,
      clues: Nonogram.clues(size, solution),
    };
  }

  const isLocked = (s, now) => now < s.lockedUntil;
  const lockRemainingMs = (s, now) => Math.max(0, s.lockedUntil - now);
  const isFailed = s => s.failedAt !== null;
  const blocked = (s, now) => s.finishedAt !== null || isFailed(s) || isLocked(s, now);
  const elapsedSeconds = (s, now) => Math.floor(((s.finishedAt ?? s.failedAt ?? now) - s.startedAt) / 1000);

  const lineIndices = (size, kind, index) =>
    Array.from({ length: size }, (_, p) => (kind === 'row' ? index * size + p : p * size + index));
  const allFilled = (s, cells, indices) => indices.every(i => s.solution[i] === '0' || cells[i] === FILLED);
  const lineDone = (s, kind, index) => allFilled(s, s.cells, lineIndices(s.size, kind, index));
  const isComplete = s => allFilled(s, s.cells, s.cells.map((_, i) => i));

  function progress(s) {
    let total = 0, filled = 0;
    for (let i = 0; i < s.cells.length; i++) {
      if (s.solution[i] !== '1') continue;
      total++;
      if (s.cells[i] === FILLED) filled++;
    }
    return total === 0 ? 100 : Math.floor((100 * filled) / total);
  }

  const withCells = (s, cells, extra) => ({ ...s, ...extra, cells, history: [...s.history, s.cells] });

  function applyFill(s, idx, now) {
    if (blocked(s, now) || s.cells[idx] !== UNKNOWN) return s;
    const cells = s.cells.slice();
    if (s.solution[idx] === '0') {
      cells[idx] = AUTO_X;
      const { lockMs, maxMistakes } = s.rules;
      const mistakes = s.mistakes + 1;
      return withCells(s, cells, {
        mistakes,
        lockedUntil: lockMs > 0 ? now + lockMs : s.lockedUntil,
        failedAt: maxMistakes && mistakes >= maxMistakes ? now : null,
      });
    }
    cells[idx] = FILLED;
    const finishedAt = settle(s, cells, [['row', Math.floor(idx / s.size)], ['col', idx % s.size]], now);
    return withCells(s, cells, { finishedAt });
  }

  // auto-X every listed line that is complete; when the whole puzzle is, X the rest and return now
  function settle(s, cells, lines, now) {
    for (const [kind, index] of lines) {
      const indices = lineIndices(s.size, kind, index);
      if (allFilled(s, cells, indices)) for (const i of indices) if (cells[i] === UNKNOWN) cells[i] = AUTO_X;
    }
    if (!allFilled(s, cells, cells.map((_, i) => i))) return null;
    for (let i = 0; i < cells.length; i++) if (cells[i] !== FILLED) cells[i] = AUTO_X;
    return now;
  }

  // not undoable: the line is also written into every history snapshot
  function revealLine(s, kind, index, now) {
    if (blocked(s, now) || lineDone(s, kind, index)) return s;
    const line = lineIndices(s.size, kind, index);
    const cross = kind === 'row' ? 'col' : 'row';
    const lines = [[kind, index], ...Array.from({ length: s.size }, (_, p) => [cross, p])];
    const reveal = from => {
      const cells = from.slice();
      for (const i of line) cells[i] = s.solution[i] === '1' ? FILLED : AUTO_X;
      return cells;
    };
    const cells = reveal(s.cells);
    const finishedAt = settle(s, cells, lines, now);
    const history = s.history.map(h => { const c = reveal(h); settle(s, c, lines, null); return c; });
    return { ...s, cells, history, finishedAt, helped: true };
  }

  function forgiveMistake(s) {
    if (s.finishedAt !== null || isFailed(s) || s.mistakes === 0) return s;
    return { ...s, mistakes: s.mistakes - 1, helped: true };
  }

  function applyMark(s, idx, now) {
    const v = s.cells[idx];
    if (blocked(s, now) || (v !== UNKNOWN && v !== MARK)) return s;
    const cells = s.cells.slice();
    cells[idx] = v === UNKNOWN ? MARK : UNKNOWN;
    return withCells(s, cells, {});
  }

  function undo(s, now) {
    if (blocked(s, now) || s.history.length === 0) return s;
    return { ...s, cells: s.history[s.history.length - 1], history: s.history.slice(0, -1) };
  }

  const api = { LOCK_MS, MATCH_RULES, SOLO_RULES, create, isFailed, isBlocked: blocked, applyFill, applyMark, undo, revealLine, forgiveMistake, isLocked, lockRemainingMs, progress, isComplete, lineDone, elapsedSeconds };
  if (isNode) module.exports = api;
  else root.NonogramGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
