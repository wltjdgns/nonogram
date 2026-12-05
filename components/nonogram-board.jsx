const NB_noSelect = { touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent' };
const NB_UNKNOWN = 0, NB_FILLED = 1, NB_MARK = 2;
const NB_digits = clue => clue.reduce((n, v) => n + String(v).length, 0);

const NB_font = cell => Math.min(22, Math.max(8, Math.round(cell * 0.56)));
const NB_rowGap = cell => Math.round(cell * 0.22);
const NB_colGap = cell => Math.round(cell * 0.06);

// largest cell whose clue strips, measured with the real font (which stops shrinking at 8 px), still fit
function NB_layout(state, size) {
  const n = state.size;
  const rowDigits = Math.max(...state.clues.rows.map(NB_digits));
  const rowRuns = Math.max(...state.clues.rows.map(c => c.length));
  const colRuns = Math.max(...state.clues.cols.map(c => c.length));
  for (let cell = Math.min(64, Math.floor(Math.min(size.width, size.height) / n)); ; cell--) {
    const font = NB_font(cell);
    const rowW = Math.ceil(rowDigits * font * 0.64 + (rowRuns - 1) * NB_rowGap(cell) + 4 + cell * 0.4);
    const colH = Math.ceil(colRuns * font + (colRuns - 1) * NB_colGap(cell) + 3 + cell * 0.3);
    if (cell <= 8 || (n * cell + rowW <= size.width && n * cell + colH <= size.height)) return { n, cell, font, rowW, colH };
  }
}

function NB_X({ light }) {
  return (
    <svg viewBox="0 0 10 10" style={{ position: 'absolute', inset: '18%', width: '64%', height: '64%', pointerEvents: 'none' }}>
      <path d="M1 1L9 9M9 1L1 9" stroke={light ? 'var(--ink-mute)' : 'var(--ink-soft)'} strokeOpacity={light ? 0.7 : 1} strokeWidth={light ? 1.2 : 1.8} strokeLinecap="round" />
    </svg>
  );
}

const NB_TAP_WINDOW_MS = 280;

const NonogramBoard = React.memo(function NonogramBoard({ state, size, onFill, onMark, locked, disabled, flushRef, onPickLine = null }) {
  const { n, cell, font, rowW, colH } = NB_layout(state, size);
  const gridPx = n * cell;
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const dragRef = React.useRef(null);
  const pendingRef = React.useRef(null);
  const cooldownRef = React.useRef(null);
  const [pending, setPending] = React.useState(null);

  const at = e => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const clamp = v => Math.min(n - 1, Math.max(0, Math.floor(v / cell)));
  const blockedNow = () => NonogramGame.isBlocked(stateRef.current, Date.now());

  const fillNow = idx => {
    const s = stateRef.current;
    const next = NonogramGame.applyFill(s, idx, Date.now());
    if (next === s) return false;
    stateRef.current = next;
    onFill(idx);
    return next.mistakes > s.mistakes;
  };
  const markNow = idx => {
    const s = stateRef.current;
    const next = NonogramGame.applyMark(s, idx, Date.now());
    if (next === s) return;
    stateRef.current = next;
    onMark(idx);
  };

  const takePending = () => {
    const p = pendingRef.current;
    if (!p) return null;
    clearTimeout(p.timer);
    pendingRef.current = null;
    setPending(null);
    return p.idx;
  };
  const dropPending = () => { takePending(); };
  const commitPending = () => {
    const idx = takePending();
    return idx !== null && fillNow(idx);
  };
  const armPending = () => {
    const p = pendingRef.current;
    if (!p) return;
    clearTimeout(p.timer);
    p.timer = setTimeout(commitPending, NB_TAP_WINDOW_MS);
  };
  if (flushRef) flushRef.current = commitPending;

  React.useEffect(() => { if (locked || disabled) { dragRef.current = null; dropPending(); } }, [locked, disabled]);
  React.useEffect(() => () => { const p = pendingRef.current; if (p) clearTimeout(p.timer); pendingRef.current = null; }, []);

  const apply = idx => {
    const d = dragRef.current;
    if (!d || d.visited.has(idx)) return;
    d.visited.add(idx);
    const v = stateRef.current.cells[idx];
    if (d.action === 'fill') {
      if (fillNow(idx)) dragRef.current = null;
    } else if ((d.markTo === 'set' && v === NB_UNKNOWN) || (d.markTo === 'clear' && v === NB_MARK)) {
      markNow(idx);
    }
  };

  const down = e => {
    if (locked || disabled || dragRef.current || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    const p = at(e);
    if (p.x < 0 || p.y < 0 || p.x >= gridPx || p.y >= gridPx) return;
    const r = clamp(p.y), c = clamp(p.x), idx = r * n + c;
    const action = e.button === 2 ? 'mark' : 'fill';
    const second = action === 'fill' && pendingRef.current && pendingRef.current.idx === idx;
    if (second) clearTimeout(pendingRef.current.timer);
    else {
      commitPending();
      if (blockedNow()) return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = stateRef.current.cells[idx];
    const cooling = cooldownRef.current && cooldownRef.current.idx === idx && Date.now() < cooldownRef.current.until;
    const tap = action === 'mark' ? null : second ? 'x' : v === NB_MARK ? 'clear' : v === NB_UNKNOWN && !cooling ? 'fill' : null;
    const markTo = v === NB_UNKNOWN ? 'set' : v === NB_MARK ? 'clear' : null;
    dragRef.current = { pointerId: e.pointerId, idx, r, c, x: p.x, y: p.y, axis: null, last: null, action, markTo, tap, visited: new Set() };
    if (action === 'mark') {
      if (markTo) apply(idx); else dragRef.current.visited.add(idx);
    } else if (tap === 'fill') {
      pendingRef.current = { idx, timer: null };
      setPending(idx);
    }
  };

  const move = e => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const p = at(e);
    const r = clamp(p.y), c = clamp(p.x);
    if (!d.axis) {
      if (r === d.r && c === d.c) return;
      d.axis = Math.abs(p.x - d.x) >= Math.abs(p.y - d.y) ? 'row' : 'col';
      d.last = d.axis === 'row' ? d.c : d.r;
      if (d.action === 'fill') {
        if (commitPending() || blockedNow()) { dragRef.current = null; return; }
        apply(d.idx);
      }
    }
    const target = d.axis === 'row' ? c : r;
    while (dragRef.current === d && d.last !== target) {
      d.last += target > d.last ? 1 : -1;
      apply(d.axis === 'row' ? d.r * n + d.last : d.last * n + d.c);
    }
  };

  const end = e => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    dragRef.current = null;
    if (d.axis) return;
    const released = e.type === 'pointerup';
    if (d.tap === 'fill') { if (released) armPending(); else dropPending(); }
    else if (d.tap === 'x') { if (released) { dropPending(); markNow(d.idx); } else armPending(); }
    else if (d.tap === 'clear' && released) {
      markNow(d.idx);
      cooldownRef.current = { idx: d.idx, until: Date.now() + NB_TAP_WINDOW_MS };
    }
  };

  const clueColor = done => (done ? { color: 'var(--ink-mute)', opacity: 0.6 } : { color: 'var(--ink)' });
  const pickable = (kind, i) => onPickLine && !NonogramGame.lineDone(state, kind, i)
    ? { 'data-pick': kind, onClick: () => onPickLine(kind, i), style: { cursor: 'pointer', background: 'var(--mark-light)', borderRadius: 4, boxShadow: 'inset 0 0 0 1px var(--paper)' } }
    : { style: null };
  const clueText = { fontFamily: 'var(--font-num)', fontWeight: 700, fontSize: font, lineHeight: 1, fontVariantNumeric: 'tabular-nums' };
  const lines = [];
  for (let k = 0; k <= n; k += 5) {
    const pos = k === 0 ? 0 : k === n ? gridPx - 2 : k * cell - 1;
    lines.push(<div key={'v' + k} style={{ position: 'absolute', left: pos, top: 0, width: 2, height: gridPx, background: 'var(--ink)' }} />);
    lines.push(<div key={'h' + k} style={{ position: 'absolute', top: pos, left: 0, height: 2, width: gridPx, background: 'var(--ink)' }} />);
  }

  return (
    <div data-board style={{ ...NB_noSelect, display: 'grid', gridTemplateColumns: `${rowW}px ${gridPx}px`, gridTemplateRows: `${colH}px ${gridPx}px` }}>
      <div />
      <div data-clues="cols" style={{ display: 'flex' }}>
        {state.clues.cols.map((clue, i) => {
          const { style: pick, ...tap } = pickable('col', i);
          return (
            <div key={i} data-col-done={NonogramGame.lineDone(state, 'col', i) ? 1 : 0} {...tap} style={{
              width: cell, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: NB_colGap(cell), paddingBottom: 3, boxSizing: 'border-box',
              ...clueText, ...clueColor(NonogramGame.lineDone(state, 'col', i)), ...pick,
            }}>
              {clue.map((v, k) => <span key={k}>{v}</span>)}
            </div>
          );
        })}
      </div>
      <div data-clues="rows" style={{ display: 'flex', flexDirection: 'column' }}>
        {state.clues.rows.map((clue, i) => {
          const { style: pick, ...tap } = pickable('row', i);
          return (
            <div key={i} data-row-done={NonogramGame.lineDone(state, 'row', i) ? 1 : 0} {...tap} style={{
              height: cell, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: NB_rowGap(cell), paddingRight: 4, boxSizing: 'border-box',
              ...clueText, ...clueColor(NonogramGame.lineDone(state, 'row', i)), ...pick,
            }}>
              {clue.map((v, k) => <span key={k}>{v}</span>)}
            </div>
          );
        })}
      </div>
      <div data-grid onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e => e.preventDefault()}
        style={{ position: 'relative', width: gridPx, height: gridPx, touchAction: 'none', cursor: disabled || locked ? 'default' : 'pointer', background: 'var(--paper)' }}>
        {state.cells.map((v, idx) => {
          const r = Math.floor(idx / n), c = idx % n;
          const shown = pending === idx && v === NB_UNKNOWN ? NB_FILLED : v;
          return (
            <div key={idx} data-idx={idx} data-v={v} data-pending={shown !== v ? 1 : undefined} style={{
              position: 'absolute', left: c * cell, top: r * cell, width: cell, height: cell, boxSizing: 'border-box',
              borderRight: c < n - 1 ? '1px solid var(--hairline)' : 'none', borderBottom: r < n - 1 ? '1px solid var(--hairline)' : 'none',
              background: shown === NB_FILLED ? 'var(--ink)' : 'transparent',
            }}>
              {shown > NB_FILLED && <NB_X light={shown !== NB_MARK} />}
            </div>
          );
        })}
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{lines}</div>
      </div>
    </div>
  );
});

const NB_button = {
  ...NB_noSelect, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer', padding: '0 8px', minWidth: 0,
};
const NB_hintText = { flex: 1, minWidth: 0, fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.35, color: 'var(--ink-mute)' };
const NB_off = off => (off ? { opacity: 0.35, cursor: 'default' } : null);
function NonogramTools({ onUndo, state, now, disabled, helps = [], picking = false, onCancelPick }) {
  const locked = NonogramGame.isLocked(state, now);
  const off = disabled || locked;
  const lockSec = Math.ceil(NonogramGame.lockRemainingMs(state, now) / 1000);
  const hint = <span data-hint style={NB_hintText}>한 번 누르면 칠하기, 두 번 누르면 X</span>;
  const undo = (
    <button data-tool="되돌리기" disabled={off} onClick={onUndo}
      style={{ ...NB_button, flexShrink: 0, padding: helps.length ? '0 12px' : '0 20px', ...NB_off(off) }}>
      되돌리기
    </button>
  );
  return (
    <div style={{ position: 'relative', width: '100%', flexShrink: 0 }}>
      {helps.length === 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{undo}{hint}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {undo}
            {helps.map(h => {
              const hOff = disabled || h.disabled;
              return (
                <button key={h.label} data-help={h.label} disabled={hOff} onClick={h.onClick}
                  style={{ ...NB_button, flex: '1 1 auto', padding: '0 10px', whiteSpace: 'nowrap', ...NB_off(hOff) }}>
                  {h.label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
            {picking ? (
              <>
                <span data-hint="pick" style={{ ...NB_hintText, fontWeight: 700, color: 'var(--accent-deep)' }}>공개할 줄의 숫자를 누르세요</span>
                <button data-tool="취소" onClick={onCancelPick} style={{ ...NB_button, minHeight: 44, flexShrink: 0, padding: '0 16px' }}>취소</button>
              </>
            ) : hint}
          </div>
        </div>
      )}
      {locked && (
        <div data-pad="lock" style={{
          position: 'absolute', inset: 0, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 16, color: 'var(--danger)',
        }}>
          <span style={{ background: 'var(--paper)', border: '1px solid var(--danger)', borderRadius: 12, padding: '6px 12px' }}>
            {lockSec}초 동안 입력이 잠겨요
          </span>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { NonogramBoard, NonogramTools });
