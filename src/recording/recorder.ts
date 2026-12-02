/**
 * REC: composite camera + lane + watermark on a canvas (captureStream(30)) and mix mic + beat through a
 * MediaStreamAudioDestinationNode. Only constructed when REC is ON, so with REC off no permission prompt
 * ever appears. Recordings stay on the device.
 */
import { engine } from '../audio/engine';
import type { GameSession } from '../game/session';
import { Compositor } from './compositor';

export function pickMime(): string {
  const candidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  if (typeof MediaRecorder === 'undefined') return '';
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      /* ignore */
    }
  }
  return '';
}

export class Recorder {
  private cam: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private compositor: Compositor | null = null;
  private mr: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private mic: MediaStreamAudioSourceNode | null = null;
  private mixDest: MediaStreamAudioDestinationNode | null = null;
  private mime = '';

  constructor(private readonly session: GameSession) {}

  /** Asks for camera + mic. Throws if denied or unsupported. Returns the camera stream for the preview bubble. */
  async prepare(): Promise<MediaStream> {
    if (engine.silent || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Recording not supported');
    this.cam = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
    });
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = this.cam;
    await video.play().catch(() => {});
    this.video = video;
    this.compositor = new Compositor(this.session, video);

    const ctx = engine.ensure();
    this.mixDest = ctx.createMediaStreamDestination();
    engine.chain!.output.connect(this.mixDest);
    const micTracks = this.cam.getAudioTracks();
    if (micTracks.length) {
      this.mic = ctx.createMediaStreamSource(new MediaStream(micTracks));
      const g = ctx.createGain();
      g.gain.value = 1;
      this.mic.connect(g).connect(this.mixDest); // never to the speakers (no feedback)
    }
    const canvasStream = this.compositor.canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks(), ...this.mixDest.stream.getAudioTracks()];
    this.mime = pickMime();
    this.mr = new MediaRecorder(new MediaStream(tracks), this.mime ? { mimeType: this.mime, videoBitsPerSecond: 3_000_000 } : undefined);
    this.mr.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data);
    };
    return this.cam;
  }

  start() {
    this.compositor?.start();
    if (this.mr && this.mr.state === 'inactive') this.mr.start(1000);
  }

  pause() {
    if (this.mr?.state === 'recording') this.mr.pause();
  }

  resume() {
    if (this.mr?.state === 'paused') this.mr.resume();
  }

  stop(): Promise<{ blob: Blob; mime: string }> {
    return new Promise((resolve, reject) => {
      const mr = this.mr;
      if (!mr) return reject(new Error('not recording'));
      const finish = () => {
        const type = (this.mime || mr.mimeType || 'video/webm').split(';')[0]!;
        const blob = new Blob(this.chunks, { type });
        this.dispose();
        if (!blob.size) reject(new Error('empty recording'));
        else resolve({ blob, mime: type });
      };
      if (mr.state === 'inactive') return finish();
      mr.onstop = finish;
      try {
        mr.requestData();
      } catch {
        /* ignore */
      }
      mr.stop();
    });
  }

  dispose() {
    this.compositor?.stop();
    try {
      if (this.mr && this.mr.state !== 'inactive') this.mr.stop();
    } catch {
      /* ignore */
    }
    this.cam?.getTracks().forEach((t) => t.stop());
    try {
      this.mic?.disconnect();
      if (this.mixDest) engine.chain?.output.disconnect(this.mixDest);
    } catch {
      /* ignore */
    }
    this.cam = null;
    this.mic = null;
    this.mixDest = null;
    if (this.video) this.video.srcObject = null;
  }
}
