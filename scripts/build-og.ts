/**
 * Renders public/og.png (1200x630): logo, wordmark, tagline and a mock lyric lane.
 * Uses Playwright + the self-hosted fonts so the type matches the app exactly.
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const font = (f: string) => `data:font/woff2;base64,${readFileSync(resolve(root, 'public/fonts', f)).toString('base64')}`;
const logo = readFileSync(resolve(root, 'src/brand/logo.svg'), 'utf8');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Anton;src:url(${font('anton-latin-400.woff2')}) format('woff2')}
@font-face{font-family:Inter;src:url(${font('inter-latin-var.woff2')}) format('woff2');font-weight:100 900}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#0a0616;color:#f5f3ff;font-family:Inter;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(40% 50% at 15% 20%,rgba(139,92,246,.35),transparent 70%),radial-gradient(35% 45% at 90% 80%,rgba(236,72,153,.25),transparent 70%),radial-gradient(30% 40% at 70% 10%,rgba(34,211,238,.15),transparent 70%)}
.left{position:absolute;left:72px;top:96px;width:560px}
.brand{display:flex;align-items:center;gap:26px}
.brand>svg{flex:none;width:132px;height:132px;border-radius:28px;box-shadow:0 0 0 2px rgba(165,159,196,.25),0 20px 50px rgba(139,92,246,.45)}
.wm{font-family:Anton;font-size:128px;line-height:1;display:inline-flex;align-items:baseline;transform:skewX(-2deg)}
.wm svg.a{height:.735em;width:auto;margin:0 .035em 0 .03em;box-shadow:none;border-radius:0}
.tag{font-family:Anton;font-size:64px;color:#ec4899;text-transform:uppercase;margin-top:44px;line-height:1}
.sub{font-size:28px;color:#a59fc4;margin-top:18px;line-height:1.35;font-weight:600}
.url{position:absolute;left:72px;bottom:52px;font-size:22px;color:#a59fc4;font-weight:700;letter-spacing:.06em}
.lane{position:absolute;right:64px;top:70px;width:470px;height:490px;border-radius:32px;background:rgba(21,16,42,.85);border:1px solid rgba(165,159,196,.2);overflow:hidden}
.hit{position:absolute;left:0;right:0;top:170px;height:110px;background:linear-gradient(90deg,transparent,rgba(139,92,246,.22),transparent);border-top:1px solid rgba(139,92,246,.45);border-bottom:1px solid rgba(139,92,246,.45)}
.row{position:absolute;left:0;right:0;height:110px;display:flex;align-items:center}
.dot{position:absolute;width:16px;height:16px;border-radius:50%;background:rgba(165,159,196,.5);margin-left:-8px}
.word{position:absolute;left:46%;font-family:Anton;text-transform:uppercase;line-height:1}
.hint{display:inline-block;margin-left:16px;font-size:22px;font-weight:800;padding:2px 12px;border-radius:999px;border:2px dashed currentColor;vertical-align:middle;font-family:Inter}
.ball{position:absolute;width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ecfeff 0 18%,#22d3ee 45%,#0891b2 100%);box-shadow:0 0 22px #22d3ee,0 0 50px rgba(34,211,238,.6)}
</style></head><body><div class="glow"></div>
<div class="left">
  <div class="brand">${logo}<span class="wm">B<svg class="a" viewBox="0 0 66 100"><path d="M0 100 L19 0 H47 L66 100 H44 L33 34 L22 100 Z" fill="#f5f3ff"/><path d="M20.5 84 L33 65 L45.5 84" fill="none" stroke="#ec4899" stroke-width="9"/></svg>RS&nbsp;UP</span></div>
  <div class="tag">Land it on the four.</div>
  <div class="sub">Freestyle trainer. Beat drops, words drop,<br>you drop bars.</div>
</div>
<div class="url">ROHVEL.GITHUB.IO/BARS-UP</div>
<div class="lane">
  <div class="hit"></div>
  ${[
    { y: 60, w: 'NIGHT', c: '#ec4899', s: 44, o: 0.4 },
    { y: 170, w: 'LIGHT', c: '#ec4899', s: 84, o: 1, hit: true },
    { y: 280, w: '?', c: '#22d3ee', s: 60, o: 0.7, hint: '-ow' },
    { y: 390, w: 'FLOW', c: '#22d3ee', s: 50, o: 0.45 },
  ]
    .map(
      (r) => `<div class="row" style="top:${r.y}px;opacity:${r.o}">
      <span class="dot" style="left:12%"></span><span class="dot" style="left:24%"></span><span class="dot" style="left:36%;${r.hit ? 'background:#22d3ee;box-shadow:0 0 14px #22d3ee' : ''}"></span>
      <span class="word" style="font-size:${r.s}px;color:${r.c};${r.hit ? `text-shadow:0 0 24px ${r.c},0 0 60px ${r.c}` : ''}">${r.w}${r.hint ? `<span class="hint" style="color:${r.c}">${r.hint}</span>` : ''}</span></div>`,
    )
    .join('')}
  <div class="ball" style="left:300px;top:150px"></div>
</div>
</body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(200);
await page.screenshot({ path: resolve(root, 'public/og.png'), type: 'png' });
await browser.close();
console.log('wrote public/og.png');
