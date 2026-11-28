import { useEffect, useReducer, useRef, useState } from 'react';
import {
  DEFAULTS, SEC_1V1, SEC_2V2, clockFace, elapsedFromClock, elixirAt, matchLength, parseClock, parseVoice, secondsUntil,
  type Config,
} from './core/elixir';
import { elapsed, initialState, readSavedMatch, reducer } from './core/match';
import { useVoice } from './useVoice';
import { useWakeLock } from './useWakeLock';

const CFG_KEY = 'foxtracker.cfg';
const MATCH_KEY = 'foxtracker.match';

function loadCfg(): Config {
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) ?? '{}');
    const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
    return { ...DEFAULTS, startElixir: num(saved.startElixir, DEFAULTS.startElixir, 0, 10), secPerElixir: num(saved.secPerElixir, DEFAULTS.secPerElixir, 0.5, 10) };
  } catch {
    return DEFAULTS;
  }
}

export default function App() {
  const [cfg, setCfg] = useState<Config>(loadCfg);
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initialState(readSavedMatch(localStorage.getItem(MATCH_KEY), Date.now(), matchLength(loadCfg()) + 120)));
  const { match } = state;
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState(() => (match.startEpoch != null ? 'Match restored' : ''));
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Tick ten times a second; the numbers are recomputed from the event list.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { localStorage.setItem(MATCH_KEY, JSON.stringify(match)); }, [match]);
  useEffect(() => { localStorage.setItem(CFG_KEY, JSON.stringify({ startElixir: cfg.startElixir, secPerElixir: cfg.secPerElixir })); }, [cfg]);

  const raw = elapsed(match, now);
  const started = raw != null;
  const t = Math.min(raw ?? 0, matchLength(cfg));
  const face = clockFace(t, cfg);
  const live = started && !face.ended;
  const e = elixirAt(match.events, t, cfg);
  const fullIn = secondsUntil(e.elixir, cfg.maxElixir, t, cfg);
  useWakeLock(live);

  const spend = (amount: number, via: 'tap' | 'key' | 'voice') => {
    if (!started) { setNote('Tap Start when the match clock starts'); return; }
    const at = Date.now();
    dispatch({ type: 'spend', amount, via, now: at });
    setNow(at); // show the new value straight away, not on the next tick
    setNote('');
    navigator.vibrate?.(15);
  };
  const undo = () => { dispatch({ type: 'undo' }); setNote(state.past.length ? 'Undone' : 'Nothing to undo'); };

  const voice = useVoice((text) => {
    const actions = parseVoice(text);
    for (const a of actions) {
      if (a.type === 'undo') dispatch({ type: 'undo' });
      else spend(a.amount, 'voice');
    }
    setNote(`Heard “${text}”${actions.length ? '' : ' (no number)'}`);
  });

  // Keyboard: 1-9 spend (0 = 10), U or Backspace undo, Space starts.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLInputElement || document.querySelector('dialog[open]') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^[0-9]$/.test(ev.key)) { spend(ev.key === '0' ? 10 : Number(ev.key), 'key'); ev.preventDefault(); }
    else if (ev.key === 'u' || ev.key === 'U' || ev.key === 'Backspace') { undo(); ev.preventDefault(); }
    else if (ev.key === ' ' && !started) { dispatch({ type: 'start', now: Date.now() }); ev.preventDefault(); }
  };
  useEffect(() => { keyRef.current = onKey; });
  useEffect(() => {
    const h = (ev: KeyboardEvent) => keyRef.current(ev);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // Ending a match takes a second tap within 3 s.
  useEffect(() => {
    if (!confirmEnd) return;
    const id = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(id);
  }, [confirmEnd]);
  const end = () => {
    if (!match.events.length || confirmEnd) { dispatch({ type: 'end' }); setConfirmEnd(false); setNote('Match ended · Undo brings it back'); voice.stop(); }
    else setConfirmEnd(true);
  };

  const sync = (text: string) => {
    const ot = /ot|o\.t/i.test(text);
    const left = parseClock(text.replace(/o\.?t/i, ''));
    if (left == null || raw == null) { setNote('Type the game clock as m:ss, e.g. 2:41'); return; }
    dispatch({ type: 'shift', seconds: elapsedFromClock(left, ot, cfg) - raw });
    setNote('Synced to the game clock');
  };

  const whole = Math.floor(e.elixir + 1e-9);
  const lastOver = e.overspends.length ? e.overspends[e.overspends.length - 1] : null;

  return (
    <main className="app">
      <header className="top">
        <h1><span aria-hidden="true">🦊</span> foxtracker</h1>
        <button className="ghost" onClick={() => setSettingsOpen(true)}>Settings</button>
      </header>

      <section className="clock" aria-label="Match clock">
        <span className="big num">{!started ? '3:00' : face.ended ? 'End' : (face.overtime ? 'OT ' : '') + face.label}</span>
        <span className={`phase x${face.multiplier}`}>{face.multiplier}x</span>
        {started && <button className="ghost small" onClick={() => setSyncOpen(true)}>Sync to clock</button>}
        {started && <span className="nudge">
          <button className="ghost small num" aria-label="Match started half a second later" onClick={() => dispatch({ type: 'shift', seconds: -0.5 })}>−0.5s</button>
          <button className="ghost small num" aria-label="Match started half a second earlier" onClick={() => dispatch({ type: 'shift', seconds: 0.5 })}>+0.5s</button>
        </span>}
      </section>

      <section className={`meter${lastOver ? ' warn' : ''}`} aria-label="Opponent elixir">
        <div className="meter-head">
          <span className="label">Opponent elixir</span>
          <span className="label num">{e.elixir >= cfg.maxElixir - 1e-6 ? (started ? 'Full · leaking' : 'Full') : `full in ${Math.ceil(fullIn)}s`}</span>
        </div>
        <div className="meter-row">
          <div className="drop" aria-hidden="true"><span className="num">{whole}</span></div>
          <output className="value num" aria-live="off">{e.elixir.toFixed(1)}</output>
        </div>
        <div className="bar" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => {
            const f = Math.max(0, Math.min(1, e.elixir - i));
            return <div key={i} className={`cell${f > 0 && f < 1 ? ' part' : ''}`}><i style={{ width: `${f * 100}%` }} /></div>;
          })}
        </div>
        <div className="meta num">
          <span>Leaked {e.leaked.toFixed(1)}</span>
          <span>{match.events.filter((x) => x.type === 'spend').length} plays</span>
        </div>
        {lastOver && <p className="alert" role="alert">
          They spent {lastOver.short.toFixed(1)} more than they had{e.overspends.length > 1 ? ` (${e.overspends.length} times)` : ''}: a missed play, a wrong number, or Start was tapped late. Sync to the clock or fix the log.
        </p>}
      </section>

      {!started ? (
        <button className="start" onClick={() => { dispatch({ type: 'start', now: Date.now() }); setNote(''); }}>
          Start <small>when the match clock starts · Space</small>
        </button>
      ) : (
        <section className="pad" aria-label="Elixir they spent">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} className="num" onClick={() => spend(n, 'tap')} aria-label={`They spent ${n}`}>{n}</button>
          ))}
        </section>
      )}

      <section className="tools">
        <button onClick={undo} disabled={!state.past.length}>Undo</button>
        <button className="num" onClick={() => dispatch({ type: 'adjust', delta: -1, now: Date.now() })} disabled={!started} aria-label="Take 1 elixir off">−1</button>
        <button className="num" onClick={() => dispatch({ type: 'adjust', delta: 1, now: Date.now() })} disabled={!started} aria-label="Add 1 elixir (Collector, Elixir Golem)">+1</button>
        <button className={voice.listening ? 'on' : ''} aria-pressed={voice.listening} onClick={voice.toggle} disabled={!voice.supported}>
          <span className="dot" aria-hidden="true" />Voice
        </button>
        <button className={`danger${confirmEnd ? ' armed' : ''}`} onClick={end} disabled={!started}>{confirmEnd ? 'Tap again to end' : 'End match'}</button>
      </section>
      <p className="note" role="status">{voice.error || note}</p>

      <section className="log" aria-label="Log">
        <div className="label">Log · tap an entry to remove it</div>
        {match.events.length === 0 ? <p className="muted">Nothing yet. Tap what they spend, or use keys 1–9.</p> : (
          <ol>
            {match.events.slice().reverse().map((ev) => (
              <li key={ev.id}>
                <button onClick={() => { dispatch({ type: 'remove', id: ev.id }); setNote('Removed · Undo brings it back'); }}>
                  <span className="num muted">{clockFace(ev.t, cfg).label}</span>
                  <span>{ev.type === 'spend' ? `Spent ${ev.amount}` : `Adjust ${ev.delta > 0 ? '+' : ''}${ev.delta}`}</span>
                  <span className="muted small">{ev.type === 'spend' ? ev.via : ''}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <SyncDialog open={syncOpen} onClose={() => setSyncOpen(false)} onSync={sync} />
      <SettingsDialog open={settingsOpen} cfg={cfg} onClose={() => setSettingsOpen(false)} onChange={setCfg} />
    </main>
  );
}

function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

function SyncDialog({ open, onClose, onSync }: { open: boolean; onClose: () => void; onSync: (text: string) => void }) {
  const ref = useDialog(open);
  const [text, setText] = useState('');
  return (
    <dialog ref={ref} onClose={onClose}>
      <form onSubmit={(ev) => { ev.preventDefault(); onSync(text); setText(''); onClose(); }}>
        <label className="label" htmlFor="sync-input">What does the game clock show?</label>
        <input id="sync-input" className="num" value={text} onChange={(ev) => setText(ev.target.value)} placeholder="2:41 (add OT in overtime)" autoComplete="off" autoFocus />
        <div className="row end">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary">Sync</button>
        </div>
      </form>
    </dialog>
  );
}

function SettingsDialog({ open, cfg, onClose, onChange }: { open: boolean; cfg: Config; onClose: () => void; onChange: (c: Config) => void }) {
  const ref = useDialog(open);
  return (
    <dialog ref={ref} onClose={onClose}>
      <div className="row between"><span className="label">Settings</span><button className="ghost" onClick={onClose}>Done</button></div>
      <div className="field">
        <span>Battle type</span>
        <span className="seg">
          <button aria-pressed={cfg.secPerElixir === SEC_1V1} onClick={() => onChange({ ...cfg, secPerElixir: SEC_1V1 })}>1v1</button>
          <button aria-pressed={cfg.secPerElixir === SEC_2V2} onClick={() => onChange({ ...cfg, secPerElixir: SEC_2V2 })}>2v2</button>
        </span>
      </div>
      <label className="field">
        <span>Starting elixir<small className="muted">The game starts at 5. 5.6 allows for tapping Start ~1.7 s late.</small></span>
        <input className="num" type="number" step="0.1" min="0" max="10" defaultValue={cfg.startElixir}
          onChange={(ev) => { const v = parseFloat(ev.target.value); if (isFinite(v)) onChange({ ...cfg, startElixir: Math.min(10, Math.max(0, v)) }); }} />
      </label>
      <p className="muted small">Rates: 1 elixir per {cfg.secPerElixir} s, 2x from 1:00 left until the last minute of overtime, then 3x. Saved on this device.</p>
    </dialog>
  );
}
