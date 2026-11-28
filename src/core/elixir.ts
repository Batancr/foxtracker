// Opponent elixir maths. Pure functions, no React, so the tests can run them.
//
// The match is a list of events, each stamped with the match time it happened
// at. Elixir is replayed from that list whenever it is shown, so undo is just
// "drop an event" and nothing can drift out of step.

// Normal 1v1 battle, checked against the Clash Royale wiki (Elixir and Basics
// of Battle pages) on 28 Nov 2026:
//   start 5, cap 10, 1 elixir every 2.8 s.
//   2x (1.4 s) from 2:00 elapsed: the last minute of regular time AND the first
//   minute of overtime. 3x (~0.93 s) only in the last minute of overtime.
//   Overtime lasts 2 minutes and only happens when crowns are tied.
//   2v2 is about 30% slower: 3.6 s at 1x.
export interface Config {
  startElixir: number;
  maxElixir: number;
  secPerElixir: number;
  regularS: number;    // 180: length of regular time
  doubleAtS: number;   // 120: 2x starts
  overtimeS: number;   // 120: overtime length
  tripleLastS: number; // 60: 3x for the last minute of overtime
}

export const DEFAULTS: Config = {
  // The game starts you on 5. The default is 5.6 because Start is usually
  // tapped ~1.7 s after the clock really starts (0.6 elixir at 1x). Using
  // "Sync to clock" instead is more exact; then set this back to 5.
  startElixir: 5.6,
  maxElixir: 10,
  secPerElixir: 2.8,
  regularS: 180,
  doubleAtS: 120,
  overtimeS: 120,
  tripleLastS: 60,
};
export const SEC_1V1 = 2.8;
export const SEC_2V2 = 3.6;

export type MatchEvent =
  | { id: number; t: number; type: 'spend'; amount: number; via: 'tap' | 'key' | 'voice' }
  | { id: number; t: number; type: 'adjust'; delta: number };

export const matchLength = (cfg: Config) => cfg.regularS + cfg.overtimeS;

export function multiplierAt(s: number, cfg: Config = DEFAULTS): 1 | 2 | 3 {
  if (s < cfg.doubleAtS) return 1;
  if (s < matchLength(cfg) - cfg.tripleLastS) return 2;
  return 3;
}

const breakpoints = (cfg: Config) => [cfg.doubleAtS, matchLength(cfg) - cfg.tripleLastS, Infinity];

// Elixir generated between t0 and t1 seconds, ignoring the cap.
export function regenBetween(t0: number, t1: number, cfg: Config = DEFAULTS): number {
  let total = 0;
  let a = t0;
  for (const b of breakpoints(cfg)) {
    if (a >= t1) break;
    if (b <= a) continue;
    const end = Math.min(b, t1);
    total += ((end - a) * multiplierAt(a, cfg)) / cfg.secPerElixir;
    a = end;
  }
  return total;
}

export interface ElixirState {
  elixir: number;
  leaked: number;                               // wasted sitting at 10
  overspends: { t: number; short: number }[];   // spends they could not have afforded
}

// Opponent elixir at match time t.
export function elixirAt(events: MatchEvent[], t: number, cfg: Config = DEFAULTS): ElixirState {
  let value = cfg.startElixir;
  let at = 0;
  let leaked = 0;
  const overspends: ElixirState['overspends'] = [];
  const advance = (to: number) => {
    const gain = regenBetween(at, to, cfg);
    const room = Math.max(0, cfg.maxElixir - value);
    if (gain > room) { leaked += gain - room; value = Math.max(value, cfg.maxElixir); }
    else value += gain;
    at = to;
  };
  for (const ev of events) {
    if (ev.t > t) break;
    advance(Math.max(ev.t, at));
    if (ev.type === 'adjust') { value = Math.max(0, Math.min(cfg.maxElixir, value + ev.delta)); continue; }
    value -= ev.amount;
    // A small shortfall is tap timing; more than that means a missed or wrong entry.
    if (value < -0.15) overspends.push({ t: ev.t, short: -value });
    if (value < 0) value = 0;
  }
  advance(Math.max(t, at));
  return { elixir: value, leaked, overspends };
}

// Seconds until they reach `target`, from `current` at match time t.
export function secondsUntil(current: number, target: number, t: number, cfg: Config = DEFAULTS): number {
  if (current >= target) return 0;
  let need = target - current;
  let s = 0;
  let now = t;
  for (const b of breakpoints(cfg)) {
    if (b <= now) continue;
    const rate = multiplierAt(now, cfg) / cfg.secPerElixir;
    if ((b - now) * rate >= need) return s + need / rate;
    need -= (b - now) * rate;
    s += b - now;
    now = b;
  }
  return s;
}

// What the in-game clock shows at `elapsed` seconds. It counts down 3:00 to
// 0:00, then overtime counts down its own 2:00.
export function clockFace(elapsed: number, cfg: Config = DEFAULTS) {
  const overtime = elapsed >= cfg.regularS;
  const left = overtime ? matchLength(cfg) - elapsed : cfg.regularS - elapsed;
  const shown = Math.max(0, Math.ceil(left - 1e-9));
  return {
    label: `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, '0')}`,
    overtime,
    ended: elapsed >= matchLength(cfg),
    multiplier: multiplierAt(elapsed, cfg),
  };
}

// "2:41" -> 161 seconds left. Accepts 2:41, 2.41 or 241.
export function parseClock(text: string): number | null {
  const m = /^\s*(\d{1,2})[:.]?(\d{2})\s*$/.exec(text);
  if (!m || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// Clock reading -> elapsed seconds. The clock shows whole seconds and (I assume)
// rounds up, so "2:41" means 160-161 s left: take the middle.
export function elapsedFromClock(remaining: number, overtime: boolean, cfg: Config = DEFAULTS): number {
  const left = Math.max(0, remaining - 0.5);
  return overtime ? matchLength(cfg) - left : cfg.regularS - left;
}

// ---------- voice ----------
// Turns what the speech recogniser heard into actions: a number is elixir
// spent, "undo" takes the last entry back. Card names are not known here, so
// "hog four" is just 4.
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
// The recogniser often writes these instead of a number. They only count when
// the whole phrase is numbers, so "go to" is not a 2.
const SOUND_ALIKES: Record<string, number> = { won: 1, to: 2, too: 2, for: 4, fore: 4, ate: 8 };

export type VoiceAction = { type: 'spend'; amount: number } | { type: 'undo' };

export function parseVoice(text: string): VoiceAction[] {
  const words = text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const isNum = (w: string) => /^\d+$/.test(w) || w in NUMBER_WORDS || w in SOUND_ALIKES;
  const allNumbers = words.every((w) => isNum(w) || w === 'and' || w === 'then');
  const out: VoiceAction[] = [];
  for (const w of words) {
    if (w === 'undo' || w === 'cancel') { out.push({ type: 'undo' }); continue; }
    const n = /^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w] ?? (allNumbers ? SOUND_ALIKES[w] : undefined);
    if (n !== undefined && n >= 1 && n <= 10) out.push({ type: 'spend', amount: n });
  }
  return out;
}
