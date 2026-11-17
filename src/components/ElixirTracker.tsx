import React, { useState, useEffect, useRef } from 'react';
import { MatchClock } from '../core/MatchClock';
import { ElixirEngine } from '../core/ElixirEngine';
import { EventLedger } from '../core/EventLedger';
import type { LedgerEvent } from '../core/EventLedger';

export const ElixirTracker: React.FC = () => {
  const clockRef = useRef(new MatchClock());
  const engineRef = useRef(new ElixirEngine(clockRef.current));
  const ledgerRef = useRef(new EventLedger());

  const [matchStarted, setMatchStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [matchTime, setMatchTime] = useState(0);
  const [opponentElixir, setOpponentElixir] = useState(10.0);
  const [isCapped, setIsCapped] = useState(true);
  const [trackingConflict, setTrackingConflict] = useState<number | null>(null);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [phaseName, setPhaseName] = useState<'single' | 'double' | 'triple'>('single');

  useEffect(() => {
    let animationFrameId: number;

    const updateLoop = () => {
      if (matchStarted && !isPaused) {
        const now = Date.now();
        const currentMatchTime = clockRef.current.getElapsedTime(now);
        setMatchTime(currentMatchTime);

        const phaseCfg = clockRef.current.getPhaseConfig(currentMatchTime);
        setPhaseName(phaseCfg.phase);

        const activeEvents = ledgerRef.current.getEvents();
        if (activeEvents.length > 0) {
          let baseElixir = 10.0;
          let baseTime = new Date(activeEvents[0].realTimestamp).getTime();

          for (let i = 0; i < activeEvents.length; i++) {
            const ev = activeEvents[i];
            const evTime = new Date(ev.realTimestamp).getTime();
            if (i === 0) {
              baseElixir = 10.0;
              baseTime = evTime;
            } else {
              const regen = engineRef.current.computeElixir(baseElixir, baseTime, evTime);
              baseElixir = regen.elixir;
              baseTime = evTime;

              if (ev.type === 'opponent_spend' && ev.amount) {
                const spent = engineRef.current.spendElixir(baseElixir, ev.amount);
                baseElixir = spent.newElixir;
                setTrackingConflict(spent.trackingConflict);
              }
            }
          }

          const nowRegen = engineRef.current.computeElixir(baseElixir, baseTime, now);
          setOpponentElixir(nowRegen.elixir);
          setIsCapped(nowRegen.isCapped);
        }
      }
      animationFrameId = requestAnimationFrame(updateLoop);
    };

    animationFrameId = requestAnimationFrame(updateLoop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [matchStarted, isPaused]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!matchStarted || isPaused) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 9) {
        handleSpend(num, 'keyboard');
      } else if (e.key === 'u' || e.key === 'U') {
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [matchStarted, isPaused]);

  const startMatch = () => {
    const now = Date.now();
    clockRef.current.start(now);
    ledgerRef.current.reset();
    ledgerRef.current.addEvent({
      matchTime: 0,
      type: 'match_start',
      inputMethod: 'system',
      rawInput: 'Match Started'
    });
    setMatchStarted(true);
    setIsPaused(false);
    setOpponentElixir(10.0);
    setEvents(ledgerRef.current.getEvents());
  };

  const handleSpend = (amount: number, method: 'touch' | 'keyboard') => {
    const now = Date.now();
    const currentMatchTime = clockRef.current.getElapsedTime(now);

    ledgerRef.current.addEvent({
      matchTime: currentMatchTime,
      type: 'opponent_spend',
      amount,
      inputMethod: method,
      rawInput: String(amount)
    });

    setEvents([...ledgerRef.current.getEvents()]);
  };

  const handleUndo = () => {
    ledgerRef.current.undoLast();
    setEvents([...ledgerRef.current.getEvents()]);
    setTrackingConflict(null);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div style={{ maxWidth: '480px', margin: '0 auto', padding: '16px', fontFamily: 'sans-serif', background: '#0f172a', color: '#f8fafc', minHeight: '100vh', borderRadius: '12px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ fontSize: '1.25rem', margin: 0, color: '#38bdf8' }}>🦊 foxtracker</h1>
        <div style={{ fontSize: '1.1rem', fontWeight: 'bold', background: '#1e293b', padding: '6px 12px', borderRadius: '8px' }}>
          {matchStarted ? formatTime(matchTime) : '0:00'} ({phaseName.toUpperCase()})
        </div>
      </header>

      {!matchStarted ? (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <p style={{ color: '#94a3b8', marginBottom: '24px' }}>Ready to train opponent elixir counting under game speed?</p>
          <button
            onClick={startMatch}
            style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '16px 32px', fontSize: '1.2rem', fontWeight: 'bold', borderRadius: '12px', cursor: 'pointer', width: '100%' }}
          >
            START MATCH
          </button>
        </div>
      ) : (
        <div>
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '12px', marginBottom: '20px', border: trackingConflict ? '2px solid #ef4444' : '1px solid #334155' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.9rem', color: '#94a3b8' }}>OPPONENT ELIXIR</span>
              {isCapped && <span style={{ fontSize: '0.8rem', color: '#f59e0b' }}>⚡ CAPPED / LEAKING</span>}
            </div>

            <div style={{ fontSize: '2.5rem', fontWeight: 'bold', marginBottom: '12px', color: '#f8fafc' }}>
              {opponentElixir.toFixed(1)}
            </div>

            <div style={{ background: '#0f172a', height: '16px', borderRadius: '8px', overflow: 'hidden', display: 'flex', border: '1px solid #475569' }}>
              <div
                style={{
                  width: `${(opponentElixir / 10) * 100}%`,
                  background: isCapped ? 'linear-gradient(90deg, #ec4899, #f43f5e)' : 'linear-gradient(90deg, #8b5cf6, #d946ef)',
                  transition: 'width 0.1s linear'
                }}
              />
            </div>

            {trackingConflict !== null && trackingConflict > 0 && (
              <div style={{ marginTop: '8px', color: '#ef4444', fontSize: '0.85rem' }}>
                ⚠️ Tracking Conflict: Spend exceeded estimate by {trackingConflict.toFixed(1)}
              </div>
            )}
          </div>

          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '8px' }}>OPPONENT SPENT ELIXIR:</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px', marginBottom: '8px' }}>
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  onClick={() => handleSpend(num, 'touch')}
                  style={{ background: '#334155', color: '#fff', border: 'none', padding: '16px 0', fontSize: '1.2rem', fontWeight: 'bold', borderRadius: '8px', cursor: 'pointer' }}
                >
                  {num}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              {[6, 7, 8, 9].map((num) => (
                <button
                  key={num}
                  onClick={() => handleSpend(num, 'touch')}
                  style={{ background: '#334155', color: '#fff', border: 'none', padding: '16px 0', fontSize: '1.2rem', fontWeight: 'bold', borderRadius: '8px', cursor: 'pointer' }}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <button
              onClick={handleUndo}
              style={{ flex: 1, background: '#475569', color: '#fff', border: 'none', padding: '12px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              UNDO LAST (U)
            </button>
            <button
              onClick={() => setMatchStarted(false)}
              style={{ background: '#991b1b', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              END MATCH
            </button>
          </div>

          <div style={{ background: '#1e293b', padding: '12px', borderRadius: '8px', maxHeight: '150px', overflowY: 'auto' }}>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '6px' }}>EVENT LEDGER ({events.length})</div>
            {events.slice().reverse().map((ev) => (
              <div key={ev.id} style={{ fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #334155' }}>
                <span>{ev.type} {ev.amount ? `(-${ev.amount})` : ''}</span>
                <span style={{ color: '#64748b' }}>{ev.matchTime.toFixed(1)}s</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default ElixirTracker;
