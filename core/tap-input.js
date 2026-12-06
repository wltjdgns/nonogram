(function (root) {
  const WINDOW_MS = 280, LONG_PRESS_MS = 350, MOVE_PX = 8;
  const UNKNOWN = 0, MARK = 2;

  const initial = () => ({ pending: null, press: null, cooldown: null });

  // what a drag starting on a cell does to the rest of its line
  function dragAction(mode, v) {
    if (mode === 'fill') return 'fill';
    return v === UNKNOWN ? 'mark' : v === MARK ? 'unmark' : null;
  }
  const dragApplies = (action, v) => (action === 'unmark' ? v === MARK : (action === 'fill' || action === 'mark') && v === UNKNOWN);

  const isSecondTap = (st, idx, now) => !!st.pending && st.pending.idx === idx && now < st.pending.until;

  // events: down {idx, v, mode ('fill'|'x'), doubleTap, now}, move {dist}, hold {now}, drag, up {now, released}, tick {now}, flush, drop
  // effects: ['commit', idx] (judge a fill), ['mark', idx], ['unmark', idx]
  function step(st, e) {
    const fx = [];
    const commit = () => { if (st.pending) fx.push(['commit', st.pending.idx]); st = { ...st, pending: null }; };
    const p = st.press;
    switch (e.type) {
      case 'down': {
        if (e.mode === 'fill' && isSecondTap(st, e.idx, e.now)) {
          st = { ...st, pending: { idx: e.idx, until: Infinity }, press: { idx: e.idx, kind: 'x', downAt: e.now, moved: false } };
          break;
        }
        commit();
        const cooling = st.cooldown && st.cooldown.idx === e.idx && e.now < st.cooldown.until;
        let kind = null;
        if (e.mode !== 'fill') kind = e.v === UNKNOWN ? 'mark' : e.v === MARK ? 'unmark' : null;
        else if (e.v === MARK) kind = 'clear';
        else if (e.v === UNKNOWN && !cooling) kind = 'fill';
        if (kind === 'mark' || kind === 'unmark') fx.push([kind, e.idx]);
        if (kind === 'fill') st = { ...st, pending: { idx: e.idx, until: Infinity } };
        st = { ...st, press: { idx: e.idx, kind, downAt: e.now, moved: false, windowMs: e.doubleTap ? WINDOW_MS : 0 } };
        break;
      }
      case 'move':
        if (p && e.dist > MOVE_PX) st = { ...st, press: { ...p, moved: true } };
        break;
      case 'hold':
        if (p && p.kind === 'fill' && !p.moved && e.now - p.downAt >= LONG_PRESS_MS) {
          st = { ...st, pending: null, press: { ...p, kind: 'long' } };
          fx.push(['mark', p.idx]);
        }
        break;
      case 'drag':
        if (p && (p.kind === 'fill' || p.kind === 'x' || p.kind === 'clear')) commit();
        st = { ...st, press: null };
        break;
      case 'up':
        if (!p) break;
        st = { ...st, press: null };
        if (p.kind === 'fill') {
          if (!e.released || !st.pending) st = { ...st, pending: null };
          else if (p.windowMs === 0) commit();
          else st = { ...st, pending: { idx: p.idx, until: e.now + p.windowMs } };
        } else if (p.kind === 'x') {
          if (e.released) { st = { ...st, pending: null }; fx.push(['mark', p.idx]); }
          else st = { ...st, pending: { idx: p.idx, until: e.now + WINDOW_MS } };
        } else if (p.kind === 'clear' && e.released) {
          fx.push(['unmark', p.idx]);
          st = { ...st, cooldown: { idx: p.idx, until: e.now + WINDOW_MS } };
        }
        break;
      case 'tick':
        if (st.pending && e.now >= st.pending.until) commit();
        break;
      case 'flush':
        commit();
        break;
      case 'drop':
        st = { ...st, pending: null, press: null };
        break;
    }
    return { state: st, effects: fx };
  }

  const api = { WINDOW_MS, LONG_PRESS_MS, MOVE_PX, initial, step, isSecondTap, dragAction, dragApplies };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TapInput = api;
})(typeof window !== 'undefined' ? window : globalThis);
