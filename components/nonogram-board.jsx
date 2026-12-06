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

const NB_holdCss = '@keyframes NB_hold{from{transform:scale(.2);opacity:0}to{transform:scale(1);opacity:.5}}';

const NonogramBoard = React.memo(function NonogramBoard({ state, size, onFill, onMark, locked, disabled, inputRef, mode = 'fill', doubleTap = true, onPickLine = null }) {
  const { n, cell, font, rowW, colH } = NB_layout(state, size);
  const gridPx = n * cell;
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const dragRef = React.useRef(null);
  const tapRef = React.useRef(TapInput.initial());
  const timers = React.useRef({ window: null, hold: null });
  const [pending, setPending] = React.useState(null);
  const [holding, setHolding] = React.useState(null);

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
  const markNow = (idx, kind) => {
    const s = stateRef.current;
    if (s.cells[idx] !== (kind === 'mark' ? NB_UNKNOWN : NB_MARK)) return;
    const next = NonogramGame.applyMark(s, idx, Date.now());
    if (next === s) return;
    stateRef.current = next;
    onMark(idx);
  };

  // feeds one event to the pure input machine, applies its effects; true if a fill was a mistake
  const run = e => {
    const r = TapInput.step(tapRef.current, { now: Date.now(), ...e });
    tapRef.current = r.state;
    let mistake = false;
    for (const [kind, idx] of r.effects) {
      if (kind === 'commit') mistake = fillNow(idx) || mistake;
      else markNow(idx, kind);
    }
    const p = r.state.pending, press = r.state.press;
    clearTimeout(timers.current.window);
    if (p && p.until !== Infinity) timers.current.window = setTimeout(() => run({ type: 'tick', now: Math.max(Date.now(), p.until) }), p.until - Date.now());
    if (!press || press.kind !== 'fill' || press.moved) { clearTimeout(timers.current.hold); setHolding(null); }
    setPending(p ? p.idx : null);
    return mistake;
  };
  if (inputRef) inputRef.current = {
    flush: () => run({ type: 'flush' }),
    discard: () => { const had = !!tapRef.current.pending; run({ type: 'drop' }); return had; },
  };

  React.useEffect(() => { if (locked || disabled) { dragRef.current = null; run({ type: 'drop' }); } }, [locked, disabled]);
  React.useEffect(() => () => { clearTimeout(timers.current.window); clearTimeout(timers.current.hold); }, []);

  const apply = idx => {
    const d = dragRef.current;
    if (!d || d.visited.has(idx)) return;
    d.visited.add(idx);
    if (!TapInput.dragApplies(d.action, stateRef.current.cells[idx])) return;
    if (d.action !== 'fill') markNow(idx, d.action);
    else if (fillNow(idx)) dragRef.current = null;
  };

  const down = e => {
    if (locked || disabled || dragRef.current || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    const p = at(e);
    if (p.x < 0 || p.y < 0 || p.x >= gridPx || p.y >= gridPx) return;
    const r = clamp(p.y), c = clamp(p.x), idx = r * n + c;
    const tapMode = e.button === 2 ? 'x' : mode;
    const now = Date.now();
    if (!(tapMode === 'fill' && TapInput.isSecondTap(tapRef.current, idx, now))) {
      run({ type: 'flush' });
      if (blockedNow()) return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = stateRef.current.cells[idx];
    dragRef.current = { pointerId: e.pointerId, idx, r, c, x: p.x, y: p.y, axis: null, last: null, action: TapInput.dragAction(tapMode, v), visited: new Set([idx]) };
    run({ type: 'down', idx, v, mode: tapMode, doubleTap, now });
    const press = tapRef.current.press;
    if (press && press.kind === 'fill') {
      setHolding(idx);
      timers.current.hold = setTimeout(() => {
        run({ type: 'hold', now: Math.max(Date.now(), now + TapInput.LONG_PRESS_MS) });
        const d = dragRef.current, after = tapRef.current.press;
        if (d && after && after.kind === 'long') d.action = 'mark';
      }, TapInput.LONG_PRESS_MS);
    }
  };

  const move = e => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const p = at(e);
    const press = tapRef.current.press;
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (press && !press.moved && dist > TapInput.MOVE_PX) run({ type: 'move', dist });
    const r = clamp(p.y), c = clamp(p.x);
    if (!d.axis) {
      if (r === d.r && c === d.c) return;
      d.axis = Math.abs(p.x - d.x) >= Math.abs(p.y - d.y) ? 'row' : 'col';
      d.last = d.axis === 'row' ? d.c : d.r;
      if (run({ type: 'drag' }) || blockedNow()) { dragRef.current = null; return; }
      if (d.action === 'fill') { d.visited.delete(d.idx); apply(d.idx); }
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
    run({ type: 'up', released: e.type === 'pointerup' });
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
      <style>{NB_holdCss}</style>
      <div data-grid onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e => e.preventDefault()}
        style={{ position: 'relative', width: gridPx, height: gridPx, touchAction: 'none', cursor: disabled || locked ? 'default' : 'pointer', background: 'var(--paper)' }}>
        {state.cells.map((v, idx) => {
          const r = Math.floor(idx / n), c = idx % n;
          const isPending = pending === idx && v === NB_UNKNOWN;
          return (
            <div key={idx} data-idx={idx} data-v={v} data-pending={isPending ? 1 : undefined} style={{
              position: 'absolute', left: c * cell, top: r * cell, width: cell, height: cell, boxSizing: 'border-box',
              borderRight: c < n - 1 ? '1px solid var(--hairline)' : 'none', borderBottom: r < n - 1 ? '1px solid var(--hairline)' : 'none',
              background: v === NB_FILLED ? 'var(--ink)' : isPending ? 'var(--ink-mute)' : 'transparent',
            }}>
              {v > NB_FILLED && <NB_X light={v !== NB_MARK} />}
              {holding === idx && <div data-hold style={{ position: 'absolute', zIndex: 1, inset: -Math.round(cell * 0.3), borderRadius: '50%', background: 'var(--accent)', pointerEvents: 'none', animation: `NB_hold ${TapInput.LONG_PRESS_MS - 100}ms linear 100ms both` }} />}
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
const NB_hintText = { flex: 1, minWidth: 0, fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.35, color: 'var(--ink-mute)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' };
const NB_off = off => (off ? { opacity: 0.35, cursor: 'default' } : null);
const NB_modeIcon = {
  fill: <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" /></svg>,
  x: <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
};

function NB_ModeToggle({ mode, onMode }) {
  const seg = (m, label) => {
    const on = mode === m;
    return (
      <button key={m} data-mode={m} aria-pressed={on} onClick={() => onMode(m)} style={{
        ...NB_noSelect, minHeight: 44, minWidth: 44, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 6, border: 'none', borderRadius: 12,
        background: on ? 'var(--mark)' : 'transparent', color: on ? 'var(--paper)' : 'var(--ink-soft)',
        fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', cursor: 'pointer',
      }}>
        {NB_modeIcon[m]}{label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="입력 모드" data-mode-toggle style={{ display: 'flex', flexShrink: 0, borderRadius: 12, background: 'var(--paper-warm)', boxShadow: 'inset 0 0 0 1px var(--hairline)' }}>
      {seg('fill', '칠하기')}{seg('x', 'X 표시')}
    </div>
  );
}

const NB_hintFor = (mode, doubleTap) => (mode === 'x' ? 'X를 누르면 지움' : doubleTap ? '길게·두 번 누르면 X' : '길게 누르면 X');

function NB_InputSettings({ doubleTap, onDoubleTap }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{ flexShrink: 0 }}>
      <button data-tool="입력 설정" aria-label="입력 설정" aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ ...NB_button, minHeight: 44, width: 44, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M3 5h14M3 10h14M3 15h14" /><circle cx="7" cy="5" r="2" fill="var(--paper-warm)" /><circle cx="13" cy="10" r="2" fill="var(--paper-warm)" /><circle cx="8" cy="15" r="2" fill="var(--paper-warm)" />
        </svg>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 30 }} />
          <div data-popover="입력 설정" role="dialog" aria-label="입력 설정" style={{
            position: 'absolute', left: 0, bottom: 'calc(100% + 8px)', zIndex: 31, width: 'min(320px, 100%)', boxSizing: 'border-box',
            padding: 14, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--hairline)', boxShadow: '0 6px 20px color-mix(in srgb, var(--scrim) 18%, transparent)',
            fontFamily: 'var(--font-body)', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>입력 설정</div>
            <label style={{ ...NB_noSelect, display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer' }}>
              <input type="checkbox" data-setting="double-tap" checked={doubleTap} onChange={e => onDoubleTap(e.target.checked)} style={{ width: 22, height: 22, margin: 0, accentColor: 'var(--accent)' }} />
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>두 번 눌러 X</span>
                <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>끄면 한 번 누를 때 기다림 없이 바로 칠합니다</span>
              </span>
            </label>
            <div data-howto style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--ink-soft)' }}>
              한 번 누르면 칠하기, 길게 누르거나 X 표시 모드에서 누르면 X. 누른 채 끌면 같은 줄을 한 번에 칠하거나 X를 놓습니다. PC에서는 오른쪽 클릭이 X이고, X 키나 스페이스로 모드를 바꿉니다.
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function NonogramTools({ onUndo, state, now, disabled, helps = [], picking = false, onCancelPick, mode, onMode, doubleTap, onDoubleTap, roomy = true }) {
  const locked = NonogramGame.isLocked(state, now);
  const off = disabled || locked;
  const lockSec = Math.ceil(NonogramGame.lockRemainingMs(state, now) / 1000);
  const hint = <span data-hint style={NB_hintText}>{NB_hintFor(mode, doubleTap)}</span>;
  const input = (
    <>
      <NB_ModeToggle mode={mode} onMode={onMode} />
      <NB_InputSettings doubleTap={doubleTap} onDoubleTap={onDoubleTap} />
    </>
  );
  const undo = (
    <button data-tool="되돌리기" disabled={off} onClick={onUndo}
      style={{ ...NB_button, flexShrink: 0, padding: helps.length || !roomy ? '0 12px' : '0 20px', ...NB_off(off) }}>
      되돌리기
    </button>
  );
  return (
    <div style={{ position: 'relative', width: '100%', flexShrink: 0 }}>
      {helps.length === 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{undo}{input}{roomy && hint}</div>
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
            ) : <>{input}{hint}</>}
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
