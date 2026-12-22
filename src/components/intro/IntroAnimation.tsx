import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/caveat/latin-700.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';

export const INTRO_SESSION_KEY = 'knm_intro_seen';
const INTRO_DURATION = 6.8;
const FADE_OUT_MS = 600;
const FONT_TIMEOUT_MS = 1200;
const PERF_WINDOW_MS = 1000;
const PERF_THRESHOLD_MS = 24;

const W = 1280;
const H = 720;
const CX = 640;
const CY = 350;
const R = 268;
const DEG = Math.PI / 180;
const TAG = 'Every day is new day';

const F_KID = '"Lilita One","Fredoka One","Arial Rounded MT Bold","Trebuchet MS",Impact,sans-serif';
const F_MOM = '"Pacifico","Lobster","Brush Script MT","Segoe Script",cursive';
const F_TAG = '"Caveat","Segoe Script","Brush Script MT",cursive';

const L = {
  kid: { x: 535, y: 292, size: 125 },
  n: { x: 692, y: 258, size: 48 },
  mom: { x: 695, y: 388, size: 150 },
  tag: { x: CX, y: 524, size: 42 },
  hearts: { sx: 336, ex: 944, y: 545 },
  line: { y: 564, w: 150 },
};
const KID_FROM = { x: -140, y: -110 };
const KID_CTRL = { x: 330, y: -80 };
const MOM_FROM = { x: 1400, y: 820 };
const MOM_CTRL = { x: 1050, y: 250 };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const eOutC = (x: number) => 1 - Math.pow(1 - x, 3);
const eIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];
const bez = (
  p0: { x: number; y: number },
  c: { x: number; y: number },
  p1: { x: number; y: number },
  e: number
) => ({
  x: (1 - e) * (1 - e) * p0.x + 2 * (1 - e) * e * c.x + e * e * p1.x,
  y: (1 - e) * (1 - e) * p0.y + 2 * (1 - e) * e * c.y + e * e * p1.y,
});

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  sprite: HTMLCanvasElement;
  grav: number;
  drag: number;
  a: number;
}

interface Star {
  x: number;
  y: number;
  life: number;
  age: number;
  size: number;
  rot: number;
}

interface TrailPoint {
  x: number;
  y: number;
}

interface TimelineEvent {
  t: number;
  done?: boolean;
  fn: () => void;
}

function mkGlow(rgb: string): HTMLCanvasElement {
  const s = 64;
  const o = document.createElement('canvas');
  o.width = s;
  o.height = s;
  const g = o.getContext('2d');
  if (!g) return o;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.25, `rgba(${rgb},.6)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  return o;
}

export interface IntroAnimationProps {
  onComplete: () => void;
}

const IntroAnimation: React.FC<IntroAnimationProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [fading, setFading] = useState(false);
  const finishedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);

  const restoreFocus = useCallback(() => {
    const prev = previousFocusRef.current;
    if (prev && prev.isConnected && typeof prev.focus === 'function') {
      prev.focus({ preventScroll: true });
      return;
    }
    const main = document.querySelector('main');
    if (main instanceof HTMLElement) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    } else {
      document.body.focus({ preventScroll: true });
    }
  }, []);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      restoreFocus();
      onCompleteRef.current();
    }, FADE_OUT_MS);
  }, [restoreFocus]);

  useEffect(() => {
    // Capture focus & lock scroll
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    skipBtnRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [triggerExit]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) {
      triggerExit();
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let fontTimeoutId: number | null = null;
    let started = false;
    let paused = document.hidden;

    const SP = {
      pink: mkGlow('233,30,99'),
      hot: mkGlow('255,92,150'),
      white: mkGlow('255,255,255'),
      blush: mkGlow('255,225,238'),
      gold: mkGlow('255,205,70'),
    };
    const SPRITES = [SP.pink, SP.pink, SP.hot, SP.white, SP.blush, SP.gold];

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      vw = Math.max(1, window.innerWidth);
      vh = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(vw * dpr);
      cv.height = Math.round(vh * dpr);
      cv.style.width = `${vw}px`;
      cv.style.height = `${vh}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    let time = 0;
    let P: Particle[] = [];
    let STARS: Star[] = [];
    let trails: Record<string, TrailPoint[]> = {};
    let headPos: Record<string, TrailPoint> = {};
    let events: TimelineEvent[] = [];
    let tagW = 0;
    let tagCharW: number[] = [];

    // Performance adaptation state
    let quality: 'high' | 'low' = 'high';
    let perfSumMs = 0;
    let perfFrames = 0;
    let jumpedToEnd = false;

    const MAX_PARTICLES_HIGH = 360;
    const MAX_PARTICLES_LOW = 80;

    function spawn(
      x: number,
      y: number,
      vx: number,
      vy: number,
      life: number,
      size: number,
      sprite: HTMLCanvasElement,
      grav = 0,
      drag = 1,
      a = 1
    ) {
      const cap = quality === 'low' ? MAX_PARTICLES_LOW : MAX_PARTICLES_HIGH;
      if (P.length >= cap) return;
      P.push({ x, y, vx, vy, life, age: 0, size, sprite, grav, drag, a });
    }

    function burst(x: number, y: number, n: number, speed: number) {
      const count = quality === 'low' ? Math.max(4, Math.round(n * 0.35)) : n;
      for (let i = 0; i < count; i++) {
        const a = rnd(0, 6.283);
        const s = rnd(0.15, 1) * speed;
        spawn(
          x,
          y,
          Math.cos(a) * s,
          Math.sin(a) * s,
          rnd(0.7, 1.6),
          rnd(5, 15),
          pick(SPRITES),
          30,
          0.965
        );
      }
      const starCount = quality === 'low' ? 2 : 5;
      for (let i = 0; i < starCount; i++) {
        STARS.push({
          x: x + rnd(-60, 60),
          y: y + rnd(-60, 60),
          life: rnd(0.6, 1.2),
          age: 0,
          size: rnd(10, 22),
          rot: rnd(0, 1),
        });
      }
    }

    function head(id: string, x: number, y: number, on: boolean, maxLen = 38) {
      const a = trails[id] || (trails[id] = []);
      if (on) {
        a.push({ x, y });
        headPos[id] = { x, y };
      } else {
        a.shift();
        if (!a.length) delete headPos[id];
      }
      while (a.length > maxLen) a.shift();
    }

    function trailSparks(x: number, y: number, n: number, spread = 30) {
      const count = quality === 'low' ? Math.max(1, Math.round(n * 0.35)) : n;
      for (let i = 0; i < count; i++) {
        spawn(
          x + rnd(-6, 6),
          y + rnd(-6, 6),
          rnd(-spread, spread),
          rnd(-spread, spread),
          rnd(0.5, 1.2),
          rnd(4, 11),
          pick(SPRITES),
          10,
          0.96
        );
      }
    }

    function resetEvents() {
      events = [
        {
          t: 1.75,
          fn: () => {
            burst(CX, CY + R, 70, 320);
            burst(CX, CY - R, 30, 220);
          },
        },
        { t: 2.75, fn: () => burst(L.kid.x, L.kid.y, 60, 240) },
        { t: 3.15, fn: () => burst(L.n.x, L.n.y, 22, 160) },
        { t: 3.85, fn: () => burst(L.mom.x, L.mom.y, 70, 260) },
        {
          t: 3.45,
          fn: () => {
            burst(L.hearts.sx, L.hearts.y, 18, 160);
            burst(L.hearts.ex, L.hearts.y, 18, 160);
          },
        },
        { t: 5.4, fn: () => burst(CX, L.line.y, 30, 200) },
      ];
    }

    function reset() {
      time = 0;
      P = [];
      STARS = [];
      trails = {};
      headPos = {};
      resetEvents();
    }

    function measureTag() {
      ctx!.save();
      ctx!.font = `700 ${L.tag.size}px ${F_TAG}`;
      tagCharW = [...TAG].map((c) => ctx!.measureText(c).width);
      tagW = tagCharW.reduce((a, b) => a + b, 0);
      ctx!.restore();
    }

    function update(dt: number) {
      const t = time;

      for (const e of events) {
        if (!e.done && t >= e.t) {
          e.done = true;
          e.fn();
        }
      }

      // Ring comets (two, mirrored)
      const rp = eIO(prog(t, 0.1, 1.75));
      const ringOn = t > 0.1 && t < 1.78;
      [1, -1].forEach((dir, i) => {
        const a = -Math.PI / 2 + dir * Math.PI * rp;
        const x = CX + R * Math.cos(a);
        const y = CY + R * Math.sin(a);
        head(`ring${i}`, x, y, ringOn, quality === 'low' ? 28 : 46);
        if (ringOn) trailSparks(x, y, 3, 36);
      });

      // KID comet
      const kp = prog(t, 1.7, 2.75);
      const kOn = t > 1.7 && t < 2.8;
      {
        const q = bez(KID_FROM, KID_CTRL, L.kid, eIO(kp));
        head('kid', q.x, q.y, kOn, quality === 'low' ? 24 : 38);
        if (kOn) trailSparks(q.x, q.y, 4, 50);
      }

      // mom comet
      const mp = prog(t, 2.9, 3.85);
      const mOn = t > 2.9 && t < 3.9;
      {
        const q = bez(MOM_FROM, MOM_CTRL, L.mom, eIO(mp));
        head('mom', q.x, q.y, mOn, quality === 'low' ? 24 : 38);
        if (mOn) trailSparks(q.x, q.y, 4, 50);
      }

      // swirl ribbon
      const sp = prog(t, 5.0, 6.5);
      const sOn = t > 5.0 && t < 6.5;
      {
        const a = -Math.PI * 0.9 + sp * Math.PI * 2.8;
        const tilt = -9 * DEG;
        const ex = 360 * Math.cos(a);
        const ey = 125 * Math.sin(a);
        const x = CX + 10 + ex * Math.cos(tilt) - ey * Math.sin(tilt);
        const y = CY + 62 + ex * Math.sin(tilt) + ey * Math.cos(tilt);
        head('swirl', x, y, sOn, quality === 'low' ? 42 : 80);
        if (sOn) trailSparks(x, y, 6, 70);
      }

      // ambient dust
      if (t > 1.8 && t < INTRO_DURATION) {
        const rate = quality === 'low' ? 12 : 38;
        const n = Math.round(dt * rate + Math.random());
        for (let i = 0; i < n; i++) {
          spawn(
            CX + rnd(-440, 440),
            CY + rnd(-300, 340),
            rnd(-6, 6),
            -rnd(6, 22),
            rnd(2, 4),
            rnd(5, 12),
            pick([SP.white, SP.white, SP.blush, SP.pink, SP.gold]),
            0,
            1,
            0.8
          );
        }
      }

      // twinkle stars
      if (t > 5.6 && t < INTRO_DURATION && Math.random() < dt * (quality === 'low' ? 4 : 9)) {
        STARS.push({
          x: CX + rnd(-480, 480),
          y: CY + rnd(-300, 320),
          life: rnd(0.8, 1.6),
          age: 0,
          size: rnd(9, 24),
          rot: rnd(0, 1),
        });
      }

      // integrate
      for (const p of P) {
        p.age += dt;
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      P = P.filter((p) => p.age < p.life);
      for (const s of STARS) s.age += dt;
      STARS = STARS.filter((s) => s.age < s.life);
    }

    function drawSprite(sp: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) {
      ctx!.globalAlpha = alpha;
      ctx!.drawImage(sp, x - size / 2, y - size / 2, size, size);
    }

    function sparkle(x: number, y: number, s: number, a: number, rot = 0) {
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate((rot * Math.PI) / 2);
      ctx!.globalAlpha = a;
      drawSprite(SP.gold, 0, 0, s * 2.4, a * 0.55);
      ctx!.globalAlpha = a;
      ctx!.beginPath();
      ctx!.moveTo(0, -s);
      ctx!.quadraticCurveTo(0, 0, s, 0);
      ctx!.quadraticCurveTo(0, 0, 0, s);
      ctx!.quadraticCurveTo(0, 0, -s, 0);
      ctx!.quadraticCurveTo(0, 0, 0, -s);
      ctx!.closePath();
      if (quality === 'high') {
        ctx!.shadowColor = 'rgba(255,196,60,.9)';
        ctx!.shadowBlur = 10;
      } else {
        ctx!.shadowBlur = 0;
      }
      ctx!.fillStyle = '#fffbe8';
      ctx!.fill();
      ctx!.shadowBlur = 0;
      ctx!.lineWidth = 1;
      ctx!.strokeStyle = 'rgba(240,190,80,.8)';
      ctx!.stroke();
      ctx!.restore();
    }

    function heart(x: number, y: number, s: number, rot: number, alpha: number) {
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate(rot);
      ctx!.globalAlpha = alpha;
      ctx!.beginPath();
      ctx!.moveTo(0, -s * 0.3);
      ctx!.bezierCurveTo(0, -s * 0.9, -s, -s * 0.9, -s, -s * 0.25);
      ctx!.bezierCurveTo(-s, s * 0.25, -s * 0.3, s * 0.55, 0, s * 0.95);
      ctx!.bezierCurveTo(s * 0.3, s * 0.55, s, s * 0.25, s, -s * 0.25);
      ctx!.bezierCurveTo(s, -s * 0.9, 0, -s * 0.9, 0, -s * 0.3);
      ctx!.closePath();
      const g = ctx!.createLinearGradient(0, -s, 0, s);
      g.addColorStop(0, '#ff3d88');
      g.addColorStop(1, '#d8115a');
      ctx!.fillStyle = g;
      if (quality === 'high') {
        ctx!.shadowColor = 'rgba(180,0,70,.35)';
        ctx!.shadowBlur = 8;
        ctx!.shadowOffsetY = 3;
      } else {
        ctx!.shadowBlur = 0;
        ctx!.shadowOffsetY = 0;
      }
      ctx!.fill();
      ctx!.restore();
    }

    function word(
      str: string,
      x: number,
      y: number,
      font: string,
      size: number,
      rot: number,
      scale: number,
      alpha: number,
      layers: { lw: number; c: string }[],
      fill: [number, string][]
    ) {
      if (alpha <= 0 || scale <= 0) return;
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate(rot);
      ctx!.scale(scale, scale);
      ctx!.globalAlpha = clamp(alpha);
      ctx!.font = `${size}px ${font}`;
      ctx!.textAlign = 'center';
      ctx!.textBaseline = 'middle';
      ctx!.lineJoin = 'round';
      ctx!.miterLimit = 2;
      layers.forEach((l, i) => {
        ctx!.lineWidth = l.lw;
        ctx!.strokeStyle = l.c;
        if (i === 0 && quality === 'high') {
          ctx!.shadowColor = 'rgba(60,0,30,.35)';
          ctx!.shadowBlur = 14;
          ctx!.shadowOffsetY = 8;
        } else {
          ctx!.shadowColor = 'transparent';
          ctx!.shadowBlur = 0;
          ctx!.shadowOffsetY = 0;
        }
        ctx!.strokeText(str, 0, 0);
      });
      ctx!.shadowColor = 'transparent';
      ctx!.shadowBlur = 0;
      ctx!.shadowOffsetY = 0;
      const g = ctx!.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
      fill.forEach(([o, c]) => g.addColorStop(o, c));
      ctx!.fillStyle = g;
      ctx!.fillText(str, 0, 0);
      ctx!.restore();
    }

    function drawTrail(id: string, w: number, strands = 1) {
      const a = trails[id];
      if (!a || a.length < 2) return;
      const actualStrands = quality === 'low' ? 1 : strands;
      for (let k = 0; k < actualStrands; k++) {
        const off = actualStrands === 1 ? 0 : (k - (actualStrands - 1) / 2) * 9;
        for (let i = 1; i < a.length; i++) {
          const f = i / a.length;
          const wob = actualStrands === 1 ? 0 : Math.sin(f * 7 + time * 9 + k * 2) * off;
          ctx!.globalAlpha = f * 0.95;
          ctx!.lineCap = 'round';
          ctx!.strokeStyle = k % 2 ? 'rgba(255,120,170,.9)' : 'rgba(255,255,255,.98)';
          if (quality === 'high') {
            ctx!.shadowColor = 'rgba(255,60,130,.9)';
            ctx!.shadowBlur = 8;
          } else {
            ctx!.shadowBlur = 0;
          }
          ctx!.lineWidth = f * w * (actualStrands === 1 ? 1 : 0.55);
          ctx!.beginPath();
          ctx!.moveTo(a[i - 1].x + wob, a[i - 1].y + wob * 0.4);
          ctx!.lineTo(a[i].x + wob, a[i].y + wob * 0.4);
          ctx!.stroke();
        }
      }
      ctx!.shadowBlur = 0;
    }

    function render() {
      const t = time;
      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = 1;
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.shadowColor = 'transparent';

      // Full-viewport background gradient so there are zero bars on any aspect ratio
      const bgRadius = Math.max(vw, vh) * 0.72;
      const bg = c.createRadialGradient(vw / 2, vh * 0.42, 0, vw / 2, vh * 0.46, bgRadius);
      bg.addColorStop(0, '#fdfdfd');
      bg.addColorStop(0.55, '#e6e6e6');
      bg.addColorStop(1, '#bdbdbd');
      c.fillStyle = bg;
      c.fillRect(0, 0, vw, vh);

      // Compute responsive transform (landscape 1280x720 fit, portrait 720x720 central crop x: 280..1000)
      const isPortrait = vh > vw;
      let scale: number;
      let offsetX: number;
      let offsetY: number;
      if (isPortrait) {
        scale = Math.min(vw / 720, vh / 720);
        offsetX = (vw - 720 * scale) / 2 - 280 * scale;
        offsetY = (vh - 720 * scale) / 2;
      } else {
        scale = Math.min(vw / W, vh / H);
        offsetX = (vw - W * scale) / 2;
        offsetY = (vh - H * scale) / 2;
      }

      c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

      // opening bloom (extended to fill whole viewport cleanly)
      const bloom = Math.max(0, Math.sin(Math.PI * prog(t, 0, 2.2))) * 0.9;
      if (bloom > 0) {
        const b = c.createRadialGradient(CX, CY, 0, CX, CY, 620);
        b.addColorStop(0, `rgba(255,235,245,${bloom})`);
        b.addColorStop(1, 'rgba(255,235,245,0)');
        c.fillStyle = b;
        c.fillRect(-offsetX / scale, -offsetY / scale, vw / scale, vh / scale);
      }

      // ground shadow
      const shA = clamp(prog(t, 0.4, 1.8));
      c.save();
      c.translate(CX, 688);
      c.scale(1, 0.045);
      c.globalAlpha = shA * 0.75;
      const shg = c.createRadialGradient(0, 0, 0, 0, 0, 380);
      shg.addColorStop(0, 'rgba(0,0,0,.45)');
      shg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = shg;
      c.beginPath();
      c.arc(0, 0, 380, 0, 6.283);
      c.fill();
      c.restore();

      // faint corner diamond
      sparkle(1156, 594, 11, 0.55 + 0.25 * Math.sin(t * 2.2), 0);

      // ring (no fly-out fade)
      const rE = eIO(prog(t, 0.1, 1.75));
      if (rE > 0) {
        const pulse = 1 + 0.014 * Math.sin(Math.PI * prog(t, 1.75, 2.3));
        c.save();
        c.translate(CX, CY);
        c.scale(pulse, pulse);
        c.translate(-CX, -CY);
        c.globalAlpha = 1;
        c.lineCap = 'round';
        if (quality === 'high') {
          c.shadowColor = 'rgba(233,30,99,.45)';
          c.shadowBlur = t < 1.9 ? 22 : 8;
        } else {
          c.shadowBlur = 0;
        }
        c.strokeStyle = '#e0195f';
        c.lineWidth = 13;
        c.beginPath();
        c.arc(CX, CY, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * rE);
        c.stroke();
        c.beginPath();
        c.arc(CX, CY, R, -Math.PI / 2, -Math.PI / 2 - Math.PI * rE, true);
        c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(255,150,190,.65)';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(CX, CY, R - 4.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * rE);
        c.stroke();
        c.beginPath();
        c.arc(CX, CY, R - 4.5, -Math.PI / 2, -Math.PI / 2 - Math.PI * rE, true);
        c.stroke();
        c.restore();
      }

      // swirl ribbon behind text
      drawTrail('swirl', 5, 3);

      const bob = prog(t, 4, 8.4) > 0 ? Math.sin(t * 2.1) * 2.2 : 0;

      // KID
      {
        const p = prog(t, 1.7, 2.75);
        const e = eIO(p);
        const q = bez(KID_FROM, KID_CTRL, L.kid, e);
        const sc = t < 2.75 ? 0.45 + 0.55 * eBack(clamp(p)) : 1;
        const rot = (-4 + (1 - eOutC(p)) * -38) * DEG;
        const y = q.y + (p >= 1 ? bob : 0);
        const a = p > 0 ? 1 : 0;
        word(
          'Kid',
          q.x,
          y,
          F_KID,
          L.kid.size,
          rot,
          sc,
          a,
          [
            { lw: 26, c: '#f4b400' },
            { lw: 17, c: '#ffffff' },
          ],
          [
            [0, '#ffe45e'],
            [0.55, '#ffd21f'],
            [1, '#f7a900'],
          ]
        );
      }

      // n
      {
        const p = prog(t, 2.8, 3.3);
        const s = eBack(p);
        const y0 = L.n.y + (1 - eOutC(p)) * -70 + (p >= 1 ? bob : 0);
        const a = p > 0 ? 1 : 0;
        const r = (1 - eOutC(p)) * 40 * DEG;
        word(
          'N',
          L.n.x,
          y0,
          F_MOM,
          L.n.size,
          r,
          s,
          a,
          [{ lw: 5, c: '#ffffff' }],
          [
            [0, '#161616'],
            [1, '#000'],
          ]
        );
      }

      // mom
      {
        const p = prog(t, 2.9, 3.85);
        const e = eIO(p);
        const q = bez(MOM_FROM, MOM_CTRL, L.mom, e);
        const sc = t < 3.85 ? 0.4 + 0.6 * eBack(p) : 1;
        const rot = (-6 - (1 - eOutC(p)) * 360) * DEG;
        const y = q.y + (p >= 1 ? bob : 0);
        const a = p > 0 ? 1 : 0;
        word(
          'Mom',
          q.x,
          y,
          F_MOM,
          L.mom.size,
          rot,
          sc,
          a,
          [
            { lw: 30, c: '#ffe9a0' },
            { lw: 19, c: '#ffffff' },
          ],
          [
            [0, '#ff4d8d'],
            [0.6, '#ea1a62'],
            [1, '#c70d52'],
          ]
        );
      }

      // tagline (letter by letter)
      if (!tagW) measureTag();
      {
        let cx0 = L.tag.x - tagW / 2;
        c.save();
        c.font = `700 ${L.tag.size}px ${F_TAG}`;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        [...TAG].forEach((ch, i) => {
          const p = prog(t, 3.7 + i * 0.05, 4.25 + i * 0.05);
          const cw = tagCharW[i];
          if (p > 0 && ch.trim()) {
            const yy = L.tag.y + (1 - eOutC(p)) * -30 + bob * 0.6;
            c.save();
            c.translate(cx0 + cw / 2, yy);
            c.rotate((1 - eOutC(p)) * 25 * DEG - 1.2 * DEG);
            c.globalAlpha = p;
            c.textAlign = 'center';
            c.fillStyle = '#121212';
            c.fillText(ch, 0, 0);
            c.restore();
          }
          cx0 += cw;
        });
        c.restore();
      }

      // underline + tiny heart
      {
        const p = eOutC(prog(t, 4.9, 5.5));
        const yy = L.line.y + bob * 0.6;
        if (p > 0) {
          const w = L.line.w * p;
          c.save();
          c.globalAlpha = 1;
          const lg = c.createLinearGradient(CX - w, 0, CX + w, 0);
          lg.addColorStop(0, 'rgba(233,30,99,0)');
          lg.addColorStop(0.25, '#e91e63');
          lg.addColorStop(0.75, '#e91e63');
          lg.addColorStop(1, 'rgba(233,30,99,0)');
          c.strokeStyle = lg;
          c.lineWidth = 3;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(CX - w, yy);
          c.quadraticCurveTo(CX, yy + 5, CX + w, yy);
          c.stroke();
          c.restore();
          heart(CX, yy + 2, 6 * p, 0, p);
        }
      }

      // side hearts
      {
        const pop = eBack(prog(t, 3.3, 3.75));
        const mv = eIO(prog(t, 4.3, 5.0));
        const tx = tagW / 2 + 30;
        const yT = L.tag.y + 2 + bob * 0.6;
        if (pop > 0) {
          const sz = 22 - 11 * mv;
          const lx = L.hearts.sx + (CX - tx - L.hearts.sx) * mv;
          const rx = L.hearts.ex + (CX + tx - L.hearts.ex) * mv;
          const yy = L.hearts.y + (yT - L.hearts.y) * mv;
          const beat = 1 + (mv >= 1 ? 0.08 * Math.sin(t * 5) : 0);
          heart(lx, yy, sz * pop * beat, -14 * DEG * (1 - mv), 1);
          heart(rx, yy, sz * pop * beat, 14 * DEG * (1 - mv), 1);
        }
      }

      // comet trails
      drawTrail('ring0', 10);
      drawTrail('ring1', 10);
      drawTrail('kid', 12);
      drawTrail('mom', 12);

      // particles
      for (const p of P) {
        const f = p.age / p.life;
        const a = Math.sin(Math.PI * f) * p.a;
        drawSprite(p.sprite, p.x, p.y, p.size * (1 + 0.4 * Math.sin(p.age * 14)), clamp(a));
      }

      // comet head flares
      for (const id in headPos) {
        const h = headPos[id];
        const big = id === 'swirl' ? 70 : 90;
        drawSprite(SP.white, h.x, h.y, big, 0.95);
        drawSprite(SP.blush, h.x, h.y, big * 1.8, 0.55);
        drawSprite(SP.pink, h.x, h.y, big * 0.6, 0.5);
      }

      // twinkle stars
      for (const s of STARS) {
        const f = s.age / s.life;
        const a = Math.sin(Math.PI * f);
        sparkle(s.x, s.y, s.size * (0.5 + 0.7 * a), a, s.rot + f * 0.3);
      }
      c.globalAlpha = 1;
    }

    let last = performance.now();

    const frame = (now: number) => {
      if (cancelled || finishedRef.current) return;
      if (paused) {
        last = now;
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      const rawMs = now - last;
      last = now;
      const dt = Math.min(0.05, Math.max(0, rawMs / 1000));

      // Performance monitor (average frame time over 1 s)
      if (!jumpedToEnd && rawMs > 0 && rawMs < 500) {
        perfSumMs += rawMs;
        perfFrames += 1;
        if (perfSumMs >= PERF_WINDOW_MS) {
          const avg = perfSumMs / perfFrames;
          perfSumMs = 0;
          perfFrames = 0;
          if (avg > PERF_THRESHOLD_MS) {
            if (quality === 'high') {
              quality = 'low';
              if (P.length > MAX_PARTICLES_LOW) P.length = MAX_PARTICLES_LOW;
            } else {
              // Still slow on low quality -> jump to end state & fade out
              jumpedToEnd = true;
              time = INTRO_DURATION;
              P = [];
              STARS = [];
              trails = {};
              headPos = {};
              render();
              triggerExit();
              return;
            }
          }
        }
      }

      time += dt;
      if (time >= INTRO_DURATION) {
        time = INTRO_DURATION;
        render();
        triggerExit();
        return;
      }

      update(dt);
      render();
      rafId = window.requestAnimationFrame(frame);
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused) {
        last = performance.now();
        perfSumMs = 0;
        perfFrames = 0;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const startLoop = () => {
      if (cancelled || started) return;
      started = true;
      measureTag();
      render();
      last = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    reset();
    render();

    const fontLoads = [
      `125px "Lilita One"`,
      `150px "Pacifico"`,
      `700 42px "Caveat"`,
    ].map((f) => (document.fonts ? document.fonts.load(f).catch(() => []) : Promise.resolve()));

    fontTimeoutId = window.setTimeout(startLoop, FONT_TIMEOUT_MS);
    void Promise.all(fontLoads).then(() => {
      if (fontTimeoutId !== null) {
        window.clearTimeout(fontTimeoutId);
        fontTimeoutId = null;
      }
      startLoop();
    });

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (fontTimeoutId !== null) {
        window.clearTimeout(fontTimeoutId);
        fontTimeoutId = null;
      }
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [triggerExit]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kid N Mom intro animation"
      onClick={triggerExit}
      style={{
        background: 'radial-gradient(circle at 50% 42%, #fdfdfd 0%, #e6e6e6 55%, #bdbdbd 100%)',
        transition: `opacity ${FADE_OUT_MS}ms ease-out`,
      }}
      className={`fixed inset-0 z-[100] cursor-pointer select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <button
        ref={skipBtnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerExit();
        }}
        aria-label="Skip intro animation"
        style={{
          backgroundColor: 'rgba(255,255,255,0.85)',
          color: '#3a1a28',
          border: '1px solid rgba(224,25,95,0.35)',
        }}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-sm hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e0195f] focus-visible:ring-offset-2 cursor-pointer"
      >
        Skip
      </button>
    </div>
  );
};

export default IntroAnimation;
