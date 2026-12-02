/**
 * Draws the recording frame: mirrored front camera + lyric lane + ball + BARS UP watermark.
 * It reads the same audio-derived clock as the on-screen lane, so the video stays in sync with the beat.
 */
import type { GameSession } from '../game/session';
import { isWordVisible } from '../game/schemes';

export class Compositor {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private running = false;

  constructor(
    private readonly session: GameSession,
    private readonly video: HTMLVideoElement | null,
    width = 720,
    height = 1280,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  draw() {
    const { ctx, canvas, session, video } = this;
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#0a0616';
    ctx.fillRect(0, 0, W, H);
    if (video && video.readyState >= 2 && video.videoWidth) {
      const vr = video.videoWidth / video.videoHeight;
      const cr = W / H;
      let sw = video.videoWidth;
      let sh = video.videoHeight;
      if (vr > cr) sw = sh * cr;
      else sh = sw / cr;
      const sx = (video.videoWidth - sw) / 2;
      const sy = (video.videoHeight - sh) / 2;
      ctx.save();
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
      ctx.restore();
    }
    // lane panel
    const panelTop = H * 0.52;
    const grad = ctx.createLinearGradient(0, panelTop - 120, 0, H);
    grad.addColorStop(0, 'rgba(10,6,22,0)');
    grad.addColorStop(0.25, 'rgba(10,6,22,0.78)');
    grad.addColorStop(1, 'rgba(10,6,22,0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, panelTop - 120, W, H - panelTop + 120);

    const pos = session.position();
    const rowH = 118;
    const hitY = panelTop + 150;
    const dotX = [0.1, 0.22, 0.34].map((f) => f * W);
    const wordX = 0.44 * W;
    // hit band
    ctx.fillStyle = 'rgba(139,92,246,0.14)';
    ctx.fillRect(0, hitY - rowH / 2, W, rowH);
    const cur = pos.bar;
    for (let b = cur - 1; b <= cur + 3; b++) {
      const y = hitY + (b + 0.75 - pos.barFloat) * rowH;
      if (y < panelTop - 40 || y > H + 60) continue;
      const slot = session.slot(b);
      const isCur = b === cur;
      const alpha = b < cur ? 0.25 : b === cur ? 1 : b === cur + 1 ? 0.6 : 0.35;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.fillStyle = isCur && pos.beatInBar === i ? '#22d3ee' : 'rgba(165,159,196,0.7)';
        ctx.arc(dotX[i]!, y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      let text = '';
      let hint = '';
      if (slot) {
        if (slot.display === 'word') text = isWordVisible(slot, cur) ? slot.word.toUpperCase() : '•••';
        else if (slot.display === 'hidden') {
          text = '?';
          hint = slot.hint;
        } else hint = 'build it ↓';
      } else if (b >= session.songEndBar && b === session.songEndBar) text = 'OUTRO';
      const color = slot ? (slot.letter === 'A' ? '#ec4899' : '#22d3ee') : '#a59fc4';
      const size = isCur ? 84 : 52;
      ctx.font = `${size}px Anton, Impact, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      if (isCur && pos.beatInBar === 3) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 36;
      }
      const maxW = W - wordX - 24;
      const tw = ctx.measureText(text).width;
      const k = tw > maxW ? maxW / tw : 1;
      ctx.save();
      ctx.translate(wordX, y);
      ctx.scale(k, k);
      ctx.fillText(text, 0, 4);
      ctx.restore();
      ctx.shadowBlur = 0;
      if (hint) {
        ctx.font = '600 30px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#a59fc4';
        ctx.fillText(hint, wordX + (text ? 60 : 0), y + 4);
      }
      ctx.globalAlpha = 1;
    }
    // ball
    const songBeat = pos.beat - 4;
    if (songBeat >= -4) {
      const bar = Math.floor(songBeat / 4);
      const inBar = songBeat - bar * 4;
      const i = Math.min(3, Math.floor(inBar));
      const p = inBar - i;
      const rowY = (b: number) => hitY + (b + 0.75 - pos.barFloat) * rowH;
      const mx = (m: number) => (m < 3 ? dotX[m]! : wordX + 60);
      const my = (b: number, m: number) => rowY(b) - (m < 3 ? 22 : 48);
      const [x0, y0, x1, y1] = i < 3 ? [mx(i), my(bar, i), mx(i + 1), my(bar, i + 1)] : [mx(3), my(bar, 3), mx(0), my(bar + 1, 0)];
      const arc = rowH * (i < 3 ? 0.55 : 0.75);
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p - arc * 4 * p * (1 - p);
      ctx.beginPath();
      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 24;
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // watermark
    ctx.globalAlpha = 0.92;
    const bx = 32;
    const by = 40;
    const bars = [
      [0, 22, '#5b3fb8'],
      [14, 30, '#7350e0'],
      [28, 38, '#8b5cf6'],
      [42, 46, '#ec4899'],
    ] as const;
    for (const [dx, h, c] of bars) {
      ctx.fillStyle = c;
      ctx.fillRect(bx + dx, by + 50 - h, 10, h);
    }
    ctx.beginPath();
    ctx.fillStyle = '#22d3ee';
    ctx.arc(bx + 47, by + 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '44px Anton, Impact, sans-serif';
    ctx.fillStyle = '#f5f3ff';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('BARS UP', bx + 70, by + 50);
    ctx.font = '600 26px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    const total = session.endless ? '' : ` / ${session.cfg.bars}`;
    ctx.fillText(pos.bar < 0 ? 'COUNT-IN' : `BAR ${pos.bar + 1}${total}`, W - 32, by + 44);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}
