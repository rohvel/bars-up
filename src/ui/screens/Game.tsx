import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../../audio/engine';
import { getRhymeIndexSync } from '../../data/rhymeIndex';
import { GameSession, type SessionResult } from '../../game/session';
import { DIFFICULTY_INFO, type BarSlot } from '../../game/schemes';
import type { SongPosition } from '../../game/timing';
import { prefersReducedMotion, settingsStore } from '../../storage/settings';
import { recordSession } from '../../storage/stats';
import { markDailyDone, markPracticed } from '../../storage/streaks';
import { touchPlayed } from '../../storage/library';
import { useStore } from '../../storage/store';
import { LyricLane } from '../components/LyricLane';
import { appState } from '../launch';
import { navigate } from '../router';
import { toast } from '../components/Toast';
import { Recorder } from '../../recording/recorder';
import { Icon } from '../components/Icon';

function announce(bar: number, slot: BarSlot | undefined): string {
  if (!slot) return `Bar ${bar + 1}. Outro.`;
  if (slot.display === 'word') return `Bar ${bar + 1}. ${slot.revealFromBar !== undefined ? 'Target' : 'Rhyme'}: ${slot.word}.`;
  if (slot.display === 'hidden') return `Bar ${bar + 1}. Your rhyme, sounds like ${slot.hint}.`;
  return `Bar ${bar + 1}. Build a line into ${slot.aimAt ?? 'the next word'}.`;
}

export function Game() {
  const settings = useStore(settingsStore);
  const launch = appState.launch;
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(engine.isMuted);
  const [bar, setBar] = useState(-1);
  const [live, setLive] = useState('');
  const [beatName, setBeatName] = useState(launch?.config.beatName ?? '');
  const [stopping, setStopping] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<Recorder | null>(null);
  const reduced = prefersReducedMotion(settings);

  const session = useMemo(() => {
    const index = getRhymeIndexSync();
    if (!launch || !index) return null;
    return new GameSession(launch.config, index);
  }, [launch]);

  useEffect(() => {
    if (!session || !launch) {
      navigate('/', true);
      return;
    }
    let disposed = false;
    session.onBar = (b, slot) => {
      setBar(b);
      setLive(announce(b, slot));
      setBeatName(session.beatName);
    };
    session.onStall = () => toast('No audio output detected, so we kept the lane rolling silently. Check your sound and run it back.');
    session.onEnd = async (r: SessionResult) => {
      if (disposed) return;
      let recording: { blob: Blob; mime: string } | null = null;
      if (recorderRef.current) {
        try {
          recording = await recorderRef.current.stop();
        } catch {
          recording = null;
        }
        recorderRef.current = null;
      }
      if (r.bars > 0) {
        recordSession({ bars: r.bars, seconds: r.seconds, difficulty: r.difficulty, beatRef: r.beatRef, beatName: r.beatName, mode: r.mode });
        if (r.beatRef !== 'tap') touchPlayed(r.beatRef);
      }
      appState.streak = markPracticed(r.bars);
      if (r.mode === 'daily' && r.completed) markDailyDone();
      appState.result = r;
      appState.recording = recording;
      appState.launch = null;
      navigate('/results', true);
    };
    const begin = async () => {
      if (launch.rec) {
        const rec = new Recorder(session);
        try {
          const camStream = await rec.prepare();
          if (camRef.current && camStream) {
            camRef.current.srcObject = camStream;
            void camRef.current.play().catch(() => {});
          }
          recorderRef.current = rec;
        } catch {
          toast('Camera or mic blocked. Rolling without recording.');
          rec.dispose();
        }
      }
      if (disposed) return;
      await session.start();
      recorderRef.current?.start();
    };
    void begin();
    const onVis = () => {
      if (document.hidden && !session.paused) {
        void session.pause();
        recorderRef.current?.pause();
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.__barsUp = { ...(window.__barsUp ?? {}), session };
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVis);
      recorderRef.current?.dispose();
      recorderRef.current = null;
      if (session.status !== 'done' && session.status !== 'stopped') session.dispose();
    };
  }, [session]);

  const togglePause = async () => {
    if (!session) return;
    if (session.paused) {
      await session.resume();
      recorderRef.current?.resume();
      setPaused(false);
    } else {
      await session.pause();
      recorderRef.current?.pause();
      setPaused(true);
    }
  };

  const quitToMenu = () => {
    session?.dispose();
    recorderRef.current?.dispose();
    recorderRef.current = null;
    appState.launch = null;
    navigate('/', true);
  };

  const restart = () => {
    if (!launch) return;
    session?.dispose();
    recorderRef.current?.dispose();
    recorderRef.current = null;
    appState.launch = { ...launch, config: { ...launch.config, seed: launch.config.mode === 'daily' ? launch.config.seed : Math.floor(Math.random() * 2 ** 31) } };
    navigate('/play?r=' + Date.now(), true);
  };

  const stopEndless = () => {
    if (!session) return;
    setStopping(true);
    session.requestStop();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePause();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        quitToMenu();
      } else if (e.code === 'KeyM') {
        const m = !engine.isMuted;
        engine.setMuted(m);
        setMuted(m);
        toast(m ? 'Music muted' : 'Music on');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!session || !launch) return null;
  const cfg = launch.config;
  const total = session.endless ? null : cfg.bars;
  const onFrame = (pos: SongPosition) => {
    const el = progressRef.current;
    if (!el) return;
    const frac = total ? Math.max(0, Math.min(1, pos.barFloat / total)) : 0;
    el.style.transform = `scaleX(${frac.toFixed(4)})`;
  };
  const barLabel = bar < 0 ? 'Count-in' : total ? `Bar ${Math.min(bar + 1, total)} / ${total}` : `Bar ${bar + 1}`;

  return (
    <div class="screen game" data-testid="game">
      <header class="hud">
        <div class="hud__left">
          <div class="hud__bar" data-testid="bar-label">{barLabel}</div>
          <div class="hud__meta">
            <span>{Math.round(cfg.laneBpm)} BPM</span>
            <span aria-hidden="true">·</span>
            <span class="hud__beat">{beatName}</span>
            <span aria-hidden="true">·</span>
            <span>{DIFFICULTY_INFO[cfg.difficulty].label}</span>
            {muted && <span class="chip chip--warn">Muted</span>}
          </div>
        </div>
        <div class="hud__right">
          {session.endless && (
            <button class="btn btn--ghost btn--sm" onClick={stopEndless} disabled={stopping} data-testid="stop-endless">
              {stopping ? 'Wrapping up…' : 'Stop'}
            </button>
          )}
          <button class="iconbtn" onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'} data-testid="pause">
            <Icon name={paused ? 'play' : 'pause'} />
          </button>
        </div>
        <div class="hud__progress" aria-hidden="true">
          <div class="hud__progress-fill" ref={progressRef} />
        </div>
      </header>

      <LyricLane session={session} reducedMotion={reduced} onFrame={onFrame} />
      <div class="sr-only" aria-live="polite" aria-atomic="true" data-testid="live">
        {live}
      </div>

      {launch.rec && (
        <div class="cam-bubble" aria-label="Camera preview">
          <video ref={camRef} muted playsInline autoplay />
          <span class="cam-bubble__rec">REC</span>
        </div>
      )}

      {paused && (
        <div class="overlay" role="dialog" aria-modal="true" aria-label="Paused">
          <div class="overlay__card">
            <h2 class="display">Paused</h2>
            <p class="muted">Catch your breath. The beat waits.</p>
            <div class="stack">
              <button class="btn btn--primary btn--lg" onClick={togglePause} autoFocus data-testid="resume">Resume</button>
              <button class="btn" onClick={restart}>Restart</button>
              <button class="btn btn--ghost" onClick={quitToMenu}>Quit</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
