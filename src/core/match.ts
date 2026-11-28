// Match state as a reducer, so every change is one action and undo can step
// back through them. No React here either.
import type { MatchEvent } from './elixir';

export interface Match {
  startEpoch: number | null;   // Date.now() at match time 0, or null before Start
  events: MatchEvent[];
  nextId: number;
}
export interface State {
  match: Match;
  past: Match[];               // for Undo, newest last
}

export type Action =
  | { type: 'start'; now: number }
  | { type: 'end' }
  | { type: 'spend'; amount: number; via: 'tap' | 'key' | 'voice'; now: number }
  | { type: 'adjust'; delta: number; now: number }
  | { type: 'remove'; id: number }
  | { type: 'shift'; seconds: number }     // move the start: + means the match started earlier
  | { type: 'undo' };

export const EMPTY: Match = { startEpoch: null, events: [], nextId: 1 };
export const initialState = (match: Match = EMPTY): State => ({ match, past: [] });

export const elapsed = (m: Match, now: number) => (m.startEpoch == null ? null : Math.max(0, (now - m.startEpoch) / 1000));

const UNDO_DEPTH = 100;
const push = (s: State, match: Match): State => ({ match, past: [...s.past.slice(-UNDO_DEPTH + 1), s.match] });

export function reducer(s: State, a: Action): State {
  const m = s.match;
  switch (a.type) {
    case 'start':
      return push(s, { startEpoch: a.now, events: [], nextId: 1 });
    case 'end':
      return m.startEpoch == null ? s : push(s, EMPTY);
    case 'spend':
    case 'adjust': {
      const t = elapsed(m, a.now);
      if (t == null) return s;
      const ev: MatchEvent = a.type === 'spend'
        ? { id: m.nextId, t, type: 'spend', amount: a.amount, via: a.via }
        : { id: m.nextId, t, type: 'adjust', delta: a.delta };
      return push(s, { ...m, events: [...m.events, ev], nextId: m.nextId + 1 });
    }
    case 'remove':
      if (!m.events.some((e) => e.id === a.id)) return s;
      return push(s, { ...m, events: m.events.filter((e) => e.id !== a.id) });
    case 'shift': {
      if (m.startEpoch == null) return s;
      // Events keep their wall-clock moment, so their match times move with the start.
      const events = m.events.map((e) => ({ ...e, t: Math.max(0, e.t + a.seconds) }));
      return push(s, { ...m, startEpoch: m.startEpoch - a.seconds * 1000, events });
    }
    case 'undo':
      if (!s.past.length) return s;
      return { match: s.past[s.past.length - 1], past: s.past.slice(0, -1) };
  }
}

// Saved match, read back on load. Anything malformed is dropped rather than trusted.
export function readSavedMatch(raw: string | null, now: number, maxAgeS: number): Match {
  try {
    const m = JSON.parse(raw ?? 'null');
    if (!m || typeof m.startEpoch !== 'number' || !Array.isArray(m.events)) return EMPTY;
    if ((now - m.startEpoch) / 1000 > maxAgeS) return EMPTY;
    const events = m.events.filter((e: MatchEvent) => e && typeof e.t === 'number' && typeof e.id === 'number'
      && ((e.type === 'spend' && typeof e.amount === 'number') || (e.type === 'adjust' && typeof e.delta === 'number')));
    return { startEpoch: m.startEpoch, events, nextId: Math.max(0, ...events.map((e: MatchEvent) => e.id)) + 1 };
  } catch {
    return EMPTY;
  }
}
