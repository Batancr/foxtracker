import { useEffect, useRef, useState } from 'react';

// Browser speech recognition, listening until switched off. Only final results
// are acted on: interim guesses would log the same number two or three times.
// In Chrome the audio is sent to Google to be turned into text.

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined =
  (window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition;

export function useVoice(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recRef = useRef<Recognition | null>(null);
  const wantRef = useRef(false);
  const cbRef = useRef(onFinal);
  useEffect(() => { cbRef.current = onFinal; });

  const stop = () => {
    wantRef.current = false;
    setListening(false);
    try { recRef.current?.stop(); } catch { /* already stopped */ }
  };

  const start = () => {
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbRef.current(r[0].transcript.trim());
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setError('Microphone blocked. Allow it in the browser’s site settings.');
        stop();
      }
    };
    // Chrome stops after a pause in speech; keep going until switched off.
    rec.onend = () => { if (wantRef.current) { try { rec.start(); } catch { stop(); } } };
    recRef.current = rec;
    wantRef.current = true;
    setError('');
    try { rec.start(); setListening(true); } catch { setError('Could not start the microphone.'); wantRef.current = false; }
  };

  useEffect(() => () => { wantRef.current = false; try { recRef.current?.stop(); } catch { /* ignore */ } }, []);

  return { supported: !!Ctor, listening, error, stop, toggle: () => (listening ? stop() : start()) };
}
