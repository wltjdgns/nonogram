(function (root) {
  function merge(prev, time, mistakes, helped = false) {
    const num = v => (Number.isFinite(v) ? v : 0);
    const p = prev || {};
    const best = Number.isFinite(p.bestTime) ? p.bestTime : null;
    return {
      playCount: num(p.playCount) + 1,
      bestTime: helped ? best : best === null ? time : Math.min(best, time),
      totalTime: num(p.totalTime) + time,
      totalMistakes: num(p.totalMistakes) + mistakes,
    };
  }

  const recordKey = (size, level) => size + '-' + level;
  const LEGACY_KEYS = { s5: recordKey(5, 3), s10: recordKey(10, 3), s15: recordKey(15, 3) };

  function combine(a, b) {
    if (!a) return b;
    const num = v => (Number.isFinite(v) ? v : 0);
    const bests = [a.bestTime, b.bestTime].filter(Number.isFinite);
    return {
      playCount: num(a.playCount) + num(b.playCount),
      bestTime: bests.length ? Math.min(...bests) : null,
      totalTime: num(a.totalTime) + num(b.totalTime),
      totalMistakes: num(a.totalMistakes) + num(b.totalMistakes),
    };
  }

  // old size-only keys become "<size>-3"; returns the new map and which legacy keys were folded in
  function migrateLegacy(records) {
    const out = { ...(records || {}) };
    const legacy = Object.keys(LEGACY_KEYS).filter(k => out[k]);
    for (const k of legacy) {
      out[LEGACY_KEYS[k]] = combine(out[LEGACY_KEYS[k]], out[k]);
      delete out[k];
    }
    return { records: out, legacy, touched: legacy.map(k => LEGACY_KEYS[k]) };
  }

  const api = { merge, recordKey, migrateLegacy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GameRecords = api;
})(typeof window !== 'undefined' ? window : globalThis);
