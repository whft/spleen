import React from 'react';

import { useComposerTextValue, type ComposerText } from '../../composer/state/composerText';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { prefersReducedMotion } from '@/lib/layoutAnimation';
import { useSeasonalEvent } from '@/lib/seasonal/useSeasonalEvent';
import { useUIStore } from '@/stores/useUIStore';

// Snow that falls onto the top edge of the composer and piles into a ridge.
// Typing shakes some of it off; sending clears most of it.

const HEIGHT = 124;
const BOX_TOP = 101;
const SIDE = 16;
const STEP = 2;
const MAX_DRIFT = 5.5;
const FLAKES = 34;
const FRAME_MS = 1000 / 30;
const PROXIMITY_X = 16;

interface Flake { x: number; y: number; vy: number; r: number; a: number; phase: number }
interface Puff { x: number; y: number; vx: number; vy: number; life: number; age: number; r: number }

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const spawnFlake = (width: number, scatter: boolean): Flake => ({
  x: rand(0, width),
  y: scatter ? rand(-4, BOX_TOP - 6) : -4,
  vy: rand(13, 29),
  r: rand(0.6, 1.6),
  a: rand(0.35, 0.85),
  phase: rand(0, Math.PI * 2),
});

const restingDrift = (columns: number): Float32Array => {
  const heights = new Float32Array(columns);
  for (let i = 0; i < columns; i += 1) {
    const w = i * STEP;
    const raw = 1.6 + 1.1 * Math.sin(w * 0.045 + 1) + 0.7 * Math.sin(w * 0.13 + 4) + 0.4 * Math.sin(w * 0.31);
    const edge = Math.min(w, (columns - 1) * STEP - w);
    heights[i] = raw * Math.min(1, Math.max(0, (edge - 16) / 22));
  }
  return heights;
};

const palette = (dark: boolean) => dark
  ? { flake: '255,255,255', top: 'rgba(255,255,255,.98)', bottom: 'rgba(206,224,246,.95)', stroke: null }
  : { flake: '110,162,218', top: 'rgb(235,245,255)', bottom: 'rgb(168,204,240)', stroke: 'rgba(92,152,216,.38)' };

export function ComposerSnow({ radius, text }: { radius: string; text: ComposerText }) {
  const textLength = useComposerTextValue(text, (value) => value.length);
  const { t } = useI18n();
  const event = useSeasonalEvent();
  const enabled = event?.composerEdge === 'snowcap';
  const { currentTheme } = useThemeSystem();
  const dark = currentTheme.metadata.variant !== 'light';
  const setSeasonalEffects = useUIStore((state) => state.setSeasonalEffects);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const lengthRef = React.useRef(textLength);
  const shakeRef = React.useRef<(kind: 'type' | 'send') => void>(() => {});
  const [near, setNear] = React.useState(false);

  React.useEffect(() => {
    const previous = lengthRef.current;
    lengthRef.current = textLength;
    if (textLength > previous) shakeRef.current('type');
    else if (previous >= 2 && textLength === 0) shakeRef.current('send');
  }, [textLength]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!enabled || !canvas || !ctx) return;

    const reduced = prefersReducedMotion();
    const colors = palette(dark);
    const corner = Number.parseFloat(radius) || 16;
    let width = 0;
    let columns = 0;
    let drift: Float32Array = new Float32Array(0);
    let flakes: Flake[] = [];
    const puffs: Puff[] = [];
    let frame: number | null = null;
    let last = 0;
    let lastTyped = 0;
    let visible = true;

    const baseline = (x: number) => {
      const into = Math.min(x - SIDE, SIDE + (width - 2 * SIDE) - x);
      if (into >= corner) return BOX_TOP;
      const d = corner - Math.max(into, 0);
      return BOX_TOP + corner - Math.sqrt(Math.max(0, corner * corner - d * d)) - 1;
    };
    const columnOf = (x: number) => Math.round((x - SIDE) / STEP);

    const draw = () => {
      ctx.clearRect(0, 0, width, HEIGHT);
      if (columns > 1) {
        const gradient = ctx.createLinearGradient(0, BOX_TOP - MAX_DRIFT, 0, BOX_TOP + 2);
        gradient.addColorStop(0, colors.top);
        gradient.addColorStop(1, colors.bottom);
        ctx.beginPath();
        for (let i = 0; i < columns; i += 1) {
          const x = SIDE + i * STEP;
          const y = baseline(x) - drift[i];
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let i = columns - 1; i >= 0; i -= 1) ctx.lineTo(SIDE + i * STEP, baseline(SIDE + i * STEP) + 1);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
        if (colors.stroke) {
          ctx.strokeStyle = colors.stroke;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }
      for (const flake of flakes) {
        ctx.fillStyle = `rgba(${colors.flake},${flake.a})`;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const puff of puffs) {
        ctx.fillStyle = `rgba(${colors.flake},${0.8 * (1 - puff.age / puff.life)})`;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const emit = (count: number) => {
      for (let i = 0; i < count && columns > 0; i += 1) {
        const x = SIDE + Math.random() * (columns - 1) * STEP;
        puffs.push({ x, y: baseline(x) - drift[columnOf(x)], vx: rand(-23, 23), vy: -rand(8, 38), life: rand(0.7, 1.3), age: 0, r: rand(0.7, 1.5) });
      }
    };

    shakeRef.current = (kind) => {
      if (reduced) return;
      const now = performance.now();
      if (kind === 'type' && now - lastTyped < 90) return;
      lastTyped = now;
      const factor = kind === 'send' ? 0.04 : 0.74;
      for (let i = 0; i < columns; i += 1) drift[i] *= factor;
      emit(kind === 'send' ? 22 : 5);
      start();
    };

    const settle = (flake: Flake) => {
      const center = columnOf(flake.x);
      for (let k = -2; k <= 2; k += 1) {
        const i = center + k;
        if (i >= 0 && i < columns) drift[i] = Math.min(MAX_DRIFT, drift[i] + 0.3 / (1 + Math.abs(k)));
      }
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        flake.y += flake.vy * dt;
        flake.x += Math.cos(now / 1000 * 0.9 + flake.phase) * 7 * dt;
        const onRidge = flake.x >= SIDE && flake.x <= width - SIDE;
        const surface = onRidge ? baseline(flake.x) - drift[Math.max(0, Math.min(columns - 1, columnOf(flake.x)))] : BOX_TOP + 8;
        if (flake.y >= surface) {
          if (onRidge) settle(flake);
          flakes[i] = spawnFlake(width, false);
        }
      }
      for (let i = puffs.length - 1; i >= 0; i -= 1) {
        const puff = puffs[i];
        puff.age += dt;
        puff.vy += 70 * dt;
        puff.x += puff.vx * dt;
        puff.y += puff.vy * dt;
        if (puff.age >= puff.life) puffs.splice(i, 1);
      }
      draw();
    };

    function start() {
      if (reduced || frame !== null || document.hidden || !visible) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    }
    const stop = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      if (width <= 0) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const next = Math.max(2, Math.floor((width - 2 * SIDE) / STEP) + 1);
      if (next !== columns) {
        const resting = restingDrift(next);
        for (let i = 0; i < Math.min(next, columns); i += 1) resting[i] = drift[i];
        drift = resting;
        columns = next;
      }
      if (!flakes.length) flakes = Array.from({ length: FLAKES }, () => spawnFlake(width, true));
      draw();
    };

    const onVisibility = () => (document.hidden ? stop() : start());
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start(); else stop();
    });
    intersection.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
    resize();
    start();

    let pointerFrame: number | null = null;
    const onPointerMove = (event: PointerEvent) => {
      if (pointerFrame !== null) return;
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = null;
        const rect = canvas.getBoundingClientRect();
        const inside = event.clientX >= rect.left - PROXIMITY_X + SIDE && event.clientX <= rect.right + PROXIMITY_X - SIDE
          && event.clientY >= rect.top && event.clientY <= rect.top + BOX_TOP;
        setNear((was) => (was === inside ? was : inside));
      });
    };
    document.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      stop();
      if (pointerFrame !== null) cancelAnimationFrame(pointerFrame);
      shakeRef.current = () => {};
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointermove', onPointerMove);
    };
  }, [enabled, dark, radius]);

  if (!enabled) return null;
  const hide = () => setSeasonalEffects(false);
  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-10"
        style={{ left: -SIDE, top: -BOX_TOP, width: `calc(100% + ${SIDE * 2}px)`, height: HEIGHT }}
      />
      <ContextMenu>
        <ContextMenuTrigger
          aria-hidden="true"
          tabIndex={-1}
          className="absolute inset-x-0 -top-2.5 z-10 h-3"
          style={{ borderStartStartRadius: radius, borderStartEndRadius: radius }}
        />
        <ContextMenuContent>
          <ContextMenuItem onClick={hide}>{t('chat.seasonal.hideMenu')}</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {near && (
        <button
          type="button"
          onClick={hide}
          className="absolute -end-3 z-20 inline-flex h-6 items-center gap-1 rounded-full border border-border bg-card/95 px-2.5 text-[11px] text-foreground shadow-md backdrop-blur-md hover:bg-card"
          style={{ top: -97 }}
        >
          {t('chat.seasonal.hideSnow')}
          <span aria-hidden="true">×</span>
        </button>
      )}
    </>
  );
}
