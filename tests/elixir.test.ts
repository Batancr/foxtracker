// Expected values are worked out by hand in the comments.
import { describe, expect, it } from 'vitest';
import {
  DEFAULTS, SEC_2V2, clockFace, elapsedFromClock, elixirAt, multiplierAt, parseClock, parseVoice, regenBetween, secondsUntil,
  type MatchEvent,
} from '../src/core/elixir';
import { EMPTY, initialState, readSavedMatch, reducer } from '../src/core/match';

const cfg = { ...DEFAULTS, startElixir: 5 };
const spend = (id: number, t: number, amount: number): MatchEvent => ({ id, t, type: 'spend', amount, via: 'tap' });

describe('phases', () => {
  it('1x for 2:00, 2x until the last minute of overtime, then 3x', () => {
    expect([0, 119.9, 120, 179.9, 180, 239.9, 240, 299].map((s) => multiplierAt(s))).toEqual([1, 1, 2, 2, 2, 2, 3, 3]);
  });
  it('regen across both boundaries', () => {
    // 119-121: 1 s at 1x + 1 s at 2x = 3/2.8.  239-241: 1 s at 2x + 1 s at 3x = 5/2.8
    expect(regenBetween(119, 121)).toBeCloseTo(3 / 2.8, 9);
    expect(regenBetween(239, 241)).toBeCloseTo(5 / 2.8, 9);
  });
  it('2v2 is slower', () => {
    expect(regenBetween(0, 3.6, { ...cfg, secPerElixir: SEC_2V2 })).toBeCloseTo(1, 9);
  });
});

describe('elixir', () => {
  it('starts at 5 and gains 1 every 2.8 s', () => {
    expect(elixirAt([], 0, cfg).elixir).toBe(5);
    expect(elixirAt([], 2.8, cfg).elixir).toBeCloseTo(6, 9);
  });
  it('the default start allows for tapping Start late', () => {
    expect(DEFAULTS.startElixir).toBeCloseTo(5 + 1.7 / 2.8, 1);
  });
  it('caps at 10 and counts the leak', () => {
    const r = elixirAt([], 16.8, cfg); // 5 + 6 = 11 -> 1 leaked
    expect(r.elixir).toBe(10);
    expect(r.leaked).toBeCloseTo(1, 9);
  });
  it('a spend comes off, then regen carries on', () => {
    // at 4 s: 5 + 4/2.8 - 4 = 2.4286, +1 by 6.8 s
    expect(elixirAt([spend(1, 4, 4)], 6.8, cfg).elixir).toBeCloseTo(5 + 4 / 2.8 - 4 + 1, 9);
  });
  it('overspending is flagged and clamped at 0', () => {
    const r = elixirAt([spend(1, 0.5, 8)], 0.5, cfg);
    expect(r.overspends).toHaveLength(1);
    expect(r.overspends[0].short).toBeCloseTo(8 - 5 - 0.5 / 2.8, 9);
    expect(r.elixir).toBe(0);
  });
  it('a tiny shortfall (tap timing) is not flagged', () => {
    expect(elixirAt([spend(1, 0, 5.1)], 0, cfg).overspends).toHaveLength(0);
  });
  it('adjust stays between 0 and 10', () => {
    expect(elixirAt([{ id: 1, t: 0, type: 'adjust', delta: -9 }], 0, cfg).elixir).toBe(0);
    expect(elixirAt([{ id: 1, t: 0, type: 'adjust', delta: 9 }], 0, cfg).elixir).toBe(10);
  });
  it('seconds until full, across the 2x boundary', () => {
    expect(secondsUntil(2, 5, 0, cfg)).toBeCloseTo(3 * 2.8, 9);
    expect(secondsUntil(0, 2, 118, cfg)).toBeCloseTo(2 + 1.8, 9);
  });
});

describe('clock', () => {
  it('counts down like the game, then overtime', () => {
    expect(clockFace(0).label).toBe('3:00');
    expect(clockFace(19.2).label).toBe('2:41');
    expect(clockFace(185)).toMatchObject({ label: '1:55', overtime: true, multiplier: 2 });
    expect(clockFace(300).ended).toBe(true);
  });
  it('reads the game clock back', () => {
    expect(parseClock('2:41')).toBe(161);
    expect(parseClock('241')).toBe(161);
    expect(parseClock('2:75')).toBeNull();
    expect(elapsedFromClock(161, false)).toBeCloseTo(19.5, 9);
    expect(elapsedFromClock(115, true)).toBeCloseTo(185.5, 9);
  });
});

describe('voice', () => {
  it('numbers, digits and undo', () => {
    expect(parseVoice('four')).toEqual([{ type: 'spend', amount: 4 }]);
    expect(parseVoice('3 then 5')).toEqual([{ type: 'spend', amount: 3 }, { type: 'spend', amount: 5 }]);
    expect(parseVoice('undo')).toEqual([{ type: 'undo' }]);
    expect(parseVoice('eleven')).toEqual([]);
  });
  it('"to" / "for" only count when nothing else was said', () => {
    expect(parseVoice('for')).toEqual([{ type: 'spend', amount: 4 }]);
    expect(parseVoice('wait for it')).toEqual([]);
    expect(parseVoice('hog four')).toEqual([{ type: 'spend', amount: 4 }]);
  });
});

describe('match', () => {
  const T0 = 1_000_000;
  it('spend, remove and undo step back one action at a time', () => {
    let s = reducer(initialState(), { type: 'start', now: T0 });
    s = reducer(s, { type: 'spend', amount: 4, via: 'tap', now: T0 + 5000 });
    s = reducer(s, { type: 'spend', amount: 2, via: 'tap', now: T0 + 9000 });
    expect(s.match.events.map((e) => e.t)).toEqual([5, 9]);
    s = reducer(s, { type: 'remove', id: s.match.events[0].id });
    expect(s.match.events).toHaveLength(1);
    s = reducer(s, { type: 'undo' });
    expect(s.match.events).toHaveLength(2);
    s = reducer(s, { type: 'undo' });
    expect(s.match.events).toHaveLength(1);
  });
  it('ending can be undone', () => {
    let s = reducer(initialState(), { type: 'start', now: T0 });
    s = reducer(s, { type: 'spend', amount: 3, via: 'tap', now: T0 + 1000 });
    s = reducer(s, { type: 'end' });
    expect(s.match).toEqual(EMPTY);
    expect(reducer(s, { type: 'undo' }).match.events).toHaveLength(1);
  });
  it('spending before Start does nothing', () => {
    const s = initialState();
    expect(reducer(s, { type: 'spend', amount: 3, via: 'tap', now: T0 })).toBe(s);
  });
  it('syncing moves the start and keeps each play at its real moment', () => {
    let s = reducer(initialState(), { type: 'start', now: T0 });
    s = reducer(s, { type: 'spend', amount: 4, via: 'tap', now: T0 + 10_000 });
    s = reducer(s, { type: 'shift', seconds: 2 }); // the clock really started 2 s earlier
    expect(s.match.startEpoch).toBe(T0 - 2000);
    expect(s.match.events[0].t).toBe(12);
  });
  it('a saved match is restored, a stale or broken one is not', () => {
    const m = { startEpoch: T0, events: [{ id: 3, t: 4, type: 'spend', amount: 4, via: 'tap' }, { junk: true }], nextId: 9 };
    const back = readSavedMatch(JSON.stringify(m), T0 + 60_000, 420);
    expect(back.events).toHaveLength(1);
    expect(back.nextId).toBe(4);
    expect(readSavedMatch(JSON.stringify(m), T0 + 3_600_000, 420)).toEqual(EMPTY);
    expect(readSavedMatch('{not json', T0, 420)).toEqual(EMPTY);
  });
});
