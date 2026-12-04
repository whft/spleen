import React from 'react';

import { prefersReducedMotion } from '@/lib/layoutAnimation';
import type { SeasonalParticles, SeasonalMark } from '@/lib/seasonal/events';
import { useSeasonalEvent } from '@/lib/seasonal/useSeasonalEvent';

const REFERENCE_AREA = 1280 * 800;
const MIN_PARTICLES = 6;
const FRAME_MS = 1000 / 30;
const PALETTE_REFRESH_MS = 2000;

interface Particle {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  rotation: number;
  spin: number;
  alpha: number;
  color: number;
}

const SIZE_RANGE: Record<SeasonalMark, readonly [number, number]> = {
  snow: [1, 2.6],
  sparkle: [2.5, 5],
  heart: [4, 7],
  petal: [3, 5.5],
  leaf: [4, 7],
  ember: [0.8, 1.8],
};

const ALPHA_RANGE: Record<SeasonalMark, readonly [number, number]> = {
  snow: [0.25, 0.6],
  sparkle: [0.3, 0.7],
  heart: [0.15, 0.35],
  petal: [0.2, 0.4],
  leaf: [0.2, 0.4],
  ember: [0.35, 0.7],
};

const between = (range: readonly [number, number]) => range[0] + Math.random() * (range[1] - range[0]);

const spawn = (config: SeasonalParticles, width: number, height: number, anywhere: boolean): Particle => {
  const size = between(SIZE_RANGE[config.mark]);
  const edge = config.direction === 'down' ? -size * 2 : height + size * 2;
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : edge,
    size,
    speed: config.speed * (0.6 + 0.6 * (size / SIZE_RANGE[config.mark][1])),
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.2,
    alpha: between(ALPHA_RANGE[config.mark]),
    color: Math.floor(Math.random() * config.colors.length),
  };
};

const drawMark = (ctx: CanvasRenderingContext2D, mark: SeasonalMark, s: number) => {
  ctx.beginPath();
  switch (mark) {
    case 'snow':
    case 'ember':
      ctx.globalAlpha *= 0.35;
      ctx.arc(0, 0, s * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha /= 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      break;
    case 'sparkle':
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(0, 0, s, 0);
      ctx.quadraticCurveTo(0, 0, 0, s);
      ctx.quadraticCurveTo(0, 0, -s, 0);
      ctx.quadraticCurveTo(0, 0, 0, -s);
      break;
    case 'heart':
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.5, -s * 1.05, 0, -s * 0.45);
      ctx.bezierCurveTo(s * 0.5, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
      break;
    case 'petal':
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.8, -s * 0.2, 0, s);
      ctx.quadraticCurveTo(-s * 0.8, -s * 0.2, 0, -s);
      break;
    case 'leaf':
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.9, 0, 0, s);
      ctx.quadraticCurveTo(-s * 0.9, 0, 0, -s);
      break;
  }
  ctx.fill();
};

const readPalette = (colors: readonly string[]): string[] => {
  const style = getComputedStyle(document.documentElement);
  return colors.map((name) => style.getPropertyValue(name).trim() || 'currentColor');
};

export const SeasonalLayer: React.FC = () => {
  const event = useSeasonalEvent();
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion] = React.useState(prefersReducedMotion);
  const config = reducedMotion || event?.particles.mark === 'snow' ? null : event?.particles ?? null;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !config) return;

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let palette = readPalette(config.colors);
    let paletteAt = 0;
    let frame: number | null = null;
    let last = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.max(MIN_PARTICLES, Math.min(config.count, Math.round(config.count * (width * height) / REFERENCE_AREA)));
      particles = particles.slice(0, target);
      while (particles.length < target) particles.push(spawn(config, width, height, true));
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      if (now - paletteAt > PALETTE_REFRESH_MS) {
        palette = readPalette(config.colors);
        paletteAt = now;
      }
      ctx.clearRect(0, 0, width, height);
      const t = now / 1000;
      const sign = config.direction === 'down' ? 1 : -1;
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.y += sign * p.speed * dt;
        p.x += Math.sin(t * 0.8 + p.phase) * config.drift * dt;
        p.rotation += p.spin * dt;
        const margin = p.size * 3;
        if (p.y > height + margin || p.y < -margin || p.x < -margin || p.x > width + margin) {
          particles[i] = spawn(config, width, height, false);
          continue;
        }
        let alpha = p.alpha;
        if (config.mark === 'sparkle' || config.mark === 'ember') alpha *= 0.55 + 0.45 * Math.sin(t * 2.4 + p.phase);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = palette[p.color];
        drawMark(ctx, config.mark, p.size);
        ctx.restore();
      }
    };

    const start = () => {
      if (frame !== null || document.hidden) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [config]);

  if (!config) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 size-full"
    />
  );
};
