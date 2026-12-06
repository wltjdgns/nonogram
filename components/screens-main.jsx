const SIZE_OPTIONS = Nonogram.SIZES.map(n => [n, `${n}×${n}`]);
const LEVEL_OPTIONS = Nonogram.LEVELS.map(l => [l, Nonogram.LEVEL_LABELS[l]]);
const DEFAULT_PUZZLE = { size: 10, level: 3 };
const puzzleLabel = ({ size, level }) => `${size}×${size} · ${Nonogram.LEVEL_LABELS[level]}`;
// rooms made before size and level were split carry config.size 's5' | 's10' | 's15'
const MS_LEGACY_ROOM_SIZES = { s5: 5, s10: 10, s15: 15 };
function roomPuzzle(config) {
  const c = config || {};
  if (MS_LEGACY_ROOM_SIZES[c.size]) return { size: MS_LEGACY_ROOM_SIZES[c.size], level: 3 };
  return {
    size: Nonogram.SIZES.includes(c.size) ? c.size : DEFAULT_PUZZLE.size,
    level: Nonogram.LEVELS.includes(c.difficulty) ? c.difficulty : DEFAULT_PUZZLE.level,
  };
}

function PrimaryButton({ children, variant = 'primary', disabled = false, onClick }) {
  const styles = {
    primary: { bg: 'var(--accent)', color: 'var(--paper)', border: 'var(--accent)' },
    secondary: { bg: 'var(--paper)', color: 'var(--ink)', border: 'var(--hairline)' },
    ghost: { bg: 'transparent', color: 'var(--ink-soft)', border: 'var(--hairline)' },
  };
  const s = styles[variant] || styles.primary;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      padding: '12px 14px', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 12, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1, minHeight: 48, width: '100%', boxSizing: 'border-box',
    }}>
      {children}
    </button>
  );
}

function ScreenPage({ width = 360, children }) {
  return (
    <div style={{
      minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box',
      background: 'var(--paper-warm)', fontFamily: 'var(--font-body)',
    }}>
      <div style={{ margin: 'auto', width: `min(${width}px, 100%)`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  );
}

const MS_input = {
  padding: 12, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', fontSize: 16,
  fontFamily: 'inherit', textAlign: 'center', background: 'var(--paper)', color: 'var(--ink)', boxSizing: 'border-box', width: '100%',
};
const MS_note = { fontSize: 14, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 };

function useCoins() {
  const [coins, setCoins] = React.useState(Coins.balance());
  React.useEffect(() => Coins.subscribe(setCoins), []);
  return coins;
}

function CoinPill() {
  const coins = useCoins();
  return (
    <span data-coins style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '3px 8px', borderRadius: 999,
      border: '1px solid var(--hairline)', background: 'var(--paper)', color: 'var(--ink)',
      fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14, lineHeight: '20px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--coin)', flexShrink: 0 }} />
      코인 {coins}
    </span>
  );
}

// Coins.lastError() belongs to the operation whose promise just resolved, so read it in the first then
const coinStatus = p => p.then(value => ({ value, ok: !Coins.lastError() }));
const CN_grants = {};
function grantCoins(key, label, run) {
  const g = CN_grants[key] || (CN_grants[key] = { lines: [], error: false, seen: {}, chain: Promise.resolve() });
  if (label && !g.seen[label]) {
    g.seen[label] = true;
    g.chain = g.chain.then(async () => {
      const { value, ok } = await run();
      if (!ok) g.error = true;
      else if (value > 0) g.lines.push([label, value]);
    });
  }
  return g.chain.then(() => ({ lines: [...g.lines], error: g.error }));
}
const earnCoins = (amount, reason) => () => coinStatus(Coins.earn(amount, reason)).then(r => ({ ok: r.ok, value: amount }));
const claimDailyCoins = () => coinStatus(Coins.claimDaily());

function MS_Title() {
  return (
    <div style={{ textAlign: 'center', marginBottom: 16 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>노노그램</h1>
      <p style={{ ...MS_note, marginTop: 6 }}>숫자만 보고 칸을 칠해요</p>
    </div>
  );
}

// 하는 법: 두 줄 설명과 작은 그림(단서 3 1인 다섯 칸 줄)
function MS_HowTo() {
  const c = 26, w = 36, n = 5, cells = [1, 1, 1, 0, 1];
  return (
    <div data-howto style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '12px 12px 10px', borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--hairline)' }}>
      <svg width={w + n * c + 2} height={c + 2} viewBox={`0 0 ${w + n * c + 2} ${c + 2}`} style={{ flexShrink: 0 }} aria-hidden="true">
        <text x={w - 8} y={1 + c * 0.72} textAnchor="end" fontSize={17} fontWeight={700} fontFamily="var(--font-num)" fill="var(--ink)">3 1</text>
        <rect x={w + 1} y={1} width={n * c} height={c} fill="var(--paper)" />
        {cells.map((v, k) => v
          ? <rect key={k} x={w + 1 + k * c} y={1} width={c} height={c} fill="var(--ink)" />
          : <path key={k} d={`M${w + 1 + k * c + 8} 9l${c - 16} ${c - 16}m0 -${c - 16}l-${c - 16} ${c - 16}`} stroke="var(--ink-soft)" strokeWidth={1.8} strokeLinecap="round" />)}
        <path d={[1, 2, 3, 4].map(k => `M${w + 1 + k * c} 1v${c}`).join('')} stroke="var(--hairline)" strokeWidth={1} />
        <rect x={w + 1} y={1} width={n * c} height={c} fill="none" stroke="var(--ink)" strokeWidth={2} />
      </svg>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink-soft)', wordBreak: 'keep-all', textAlign: 'center' }}>
        줄마다 붙은 숫자만큼 이어 칠하고, 숫자 사이는 한 칸 이상 비워요. 비울 칸은 길게 눌러 X를 놓아요.
      </p>
    </div>
  );
}

function MS_NicknameSetup({ user, onNickname, onLogout }) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('닉네임을 입력해 주세요.');
    setBusy(true);
    let saved = false;
    try {
      if (!(await window.checkNicknameAvailable(trimmed, user.uid))) return setError('이미 쓰는 닉네임입니다.');
      saved = await window.saveGameNickname(user.uid, trimmed);
      if (!saved) setError('닉네임을 저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
    if (saved) onNickname(trimmed);
  };

  return (
    <ScreenPage>
      <MS_Title />
      <p style={MS_note}>대결에서 보일 닉네임을 정해 주세요.</p>
      <input autoFocus value={name} maxLength={12} placeholder="닉네임 (12자까지)"
        onChange={e => { setName(e.target.value); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }} style={MS_input} />
      {error && <p style={{ ...MS_note, color: 'var(--danger)' }}>{error}</p>}
      <PrimaryButton onClick={submit} disabled={busy}>{busy ? '확인 중' : '저장'}</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={onLogout}>로그아웃</PrimaryButton>
    </ScreenPage>
  );
}

function MainScreen({ user, offline = false, onSolo, onMulti, onRecords, onLogin, onLogout, onGuest, onNickname }) {
  const [askName, setAskName] = React.useState(null);
  const [guestName, setGuestName] = React.useState('');

  if (user && !user.guest && !user.name) return <MS_NicknameSetup user={user} onNickname={onNickname} onLogout={onLogout} />;

  const startGuest = async () => {
    const next = askName;
    await onGuest(guestName);
    setAskName(null);
    if (next === 'multi') onMulti();
  };
  const multi = () => (user ? onMulti() : setAskName('multi'));

  return (
    <ScreenPage>
      <MS_Title />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: -8 }}>
        <CoinPill />
        {!Coins.persistent() && <p style={MS_note}>로그인하면 코인이 저장됩니다</p>}
      </div>
      <MS_HowTo />
      {offline && <p style={{ ...MS_note, color: 'var(--danger)' }}>서버에 연결할 수 없어 싱글플레이만 됩니다.</p>}
      <PrimaryButton onClick={onSolo}>싱글플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={multi} disabled={offline}>멀티플레이</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onRecords} disabled={offline}>기록</PrimaryButton>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
              {user.name}{user.guest && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>게스트</span>}
            </span>
            <div style={{ flexShrink: 0 }}>
              <PrimaryButton variant="ghost" onClick={onLogout}>{user.guest ? '나가기' : '로그아웃'}</PrimaryButton>
            </div>
          </div>
        ) : askName ? (
          <>
            {askName === 'multi' && <p style={MS_note}>대결하려면 닉네임이 필요합니다.</p>}
            <input autoFocus value={guestName} maxLength={12} placeholder="게스트 닉네임 (비우면 자동)"
              onChange={e => setGuestName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') startGuest(); }} style={MS_input} />
            <PrimaryButton variant="secondary" onClick={startGuest}>이 닉네임으로 시작</PrimaryButton>
            <PrimaryButton variant="ghost" onClick={onLogin}>로그인(구글)</PrimaryButton>
          </>
        ) : (
          <>
            <p style={MS_note}>로그인하면 기록이 저장됩니다.</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <PrimaryButton variant="ghost" onClick={onLogin} disabled={offline}>로그인(구글)</PrimaryButton>
              <PrimaryButton variant="ghost" onClick={() => setAskName('guest')} disabled={offline}>게스트로 시작</PrimaryButton>
            </div>
          </>
        )}
      </div>
      <AdSlot place="main" style={{ marginTop: 16 }} />
    </ScreenPage>
  );
}

const MS_label = { fontSize: 13, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 6, display: 'block' };

function MS_Choices({ label, options, value, onChange, spans }) {
  return (
    <div>
      <span style={MS_label}>{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${spans ? 6 : options.length}, 1fr)`, gap: 8 }}>
        {options.map(([v, text], i) => (
          <button key={v} data-choice={label + ':' + v} onClick={() => onChange(v)} style={{
            gridColumn: spans ? `span ${spans[i]}` : 'auto', minHeight: 44, minWidth: 0, padding: '0 4px', borderRadius: 12,
            fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap',
            border: `1px solid ${value === v ? 'var(--ink)' : 'var(--hairline)'}`,
            background: value === v ? 'var(--ink)' : 'var(--paper)', color: value === v ? 'var(--paper)' : 'var(--ink)',
          }}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function PuzzlePicker({ value, onChange }) {
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 600;
  return (
    <>
      <MS_Choices label="크기" options={SIZE_OPTIONS} value={value.size} onChange={size => onChange({ ...value, size })} />
      {value.size === 20 && narrow && <p data-note="big" style={{ ...MS_note, marginTop: -4 }}>큰 화면에서 하기를 권장합니다</p>}
      <MS_Choices label="난이도" options={LEVEL_OPTIONS} value={value.level} onChange={level => onChange({ ...value, level })} spans={[2, 2, 2, 3, 3]} />
    </>
  );
}

function DifficultyScreen({ value, onChange, onStart, onBack }) {
  return (
    <ScreenPage>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--ink)', textAlign: 'center', margin: '0 0 4px' }}>싱글플레이</h1>
      <PuzzlePicker value={value} onChange={onChange} />
      <div style={{ marginTop: 8 }}><PrimaryButton onClick={onStart}>시작</PrimaryButton></div>
      <PrimaryButton variant="ghost" onClick={onBack}>뒤로</PrimaryButton>
    </ScreenPage>
  );
}

Object.assign(window, { PrimaryButton, ScreenPage, MainScreen, CoinPill, useCoins, coinStatus, grantCoins, earnCoins, claimDailyCoins, DifficultyScreen, PuzzlePicker, SIZE_OPTIONS, LEVEL_OPTIONS, DEFAULT_PUZZLE, puzzleLabel, roomPuzzle });
