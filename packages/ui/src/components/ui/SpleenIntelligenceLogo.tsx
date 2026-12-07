import React from 'react';
import { useReducedMotion } from 'motion/react';
import { useOptionalThemeSystem } from '@/contexts/useThemeSystem';
import { useSpinnerPhase } from '@/hooks/useDurationTicker';
import { cn } from '@/lib/utils';
import { SPLEEN_LOGO_ART as ART } from './spleenLogoArt';

interface SpleenIntelligenceLogoProps {
  size?: number;
  width?: number;
  height?: number;
  variant?: 'spectral' | 'monochrome' | 'auto';
  active?: boolean;
  state?: 'idle' | 'thinking' | 'active' | 'complete';
  label?: string;
  className?: string;
}

export const SpleenIntelligenceLogo: React.FC<SpleenIntelligenceLogoProps> = ({
  size,
  width,
  height,
  variant = 'auto',
  active = false,
  state = 'idle',
  label = 'Spleen AI',
  className,
}) => {
  const themeContext = useOptionalThemeSystem();
  const reducedMotion = useReducedMotion();
  const uid = React.useId().replace(/:/g, '');
  const spectrumId = `si-spectrum-${uid}`;
  const warmId = `si-warm-${uid}`;
  const mintId = `si-mint-${uid}`;

  const resolvedWidth = width ?? size ?? 20;
  const resolvedHeight = height ?? size ?? 20;

  const isBusy = active || state === 'thinking' || state === 'active';
  const showSpectral =
    variant === 'spectral' ||
    (variant === 'auto' && (isBusy || state === 'complete'));

  const thinking = state === 'thinking' && !reducedMotion;
  const beat = useSpinnerPhase(thinking, 8);
  const breathOpacity = thinking && beat >= 4 ? 0.72 : 1;

  const isDarkTheme = React.useMemo(() => {
    if (themeContext) {
      return themeContext.currentTheme.metadata.variant === 'dark';
    }
    return globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }, [themeContext]);

  const monoColor = isDarkTheme ? ART.mono.darkUi : ART.mono.lightUi;

  return (
    <svg
      width={resolvedWidth}
      height={resolvedHeight}
      viewBox={ART.intelligence.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      data-brand-mark="intelligence"
      data-brand-mode={showSpectral ? 'spectral' : 'monochrome'}
      className={cn(
        'shrink-0',
        state === 'complete' && !reducedMotion && 'spleen-brand-complete',
        className,
      )}
    >
      <defs>
        <linearGradient id={spectrumId} x1="35" y1="14" x2="96" y2="110" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E8A2C9" />
          <stop offset=".35" stopColor="#A292F9" />
          <stop offset=".67" stopColor="#5A9BF5" />
          <stop offset="1" stopColor="#49D0BD" />
        </linearGradient>
        <radialGradient id={warmId} cx=".90" cy=".66" r=".60">
          <stop stopColor="#F1AA90" />
          <stop offset=".44" stopColor="#D79AE9" stopOpacity=".75" />
          <stop offset="1" stopColor="#D79AE9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={mintId} cx=".08" cy=".87" r=".60">
          <stop stopColor="#51D2B3" />
          <stop offset=".5" stopColor="#52B8E8" stopOpacity=".75" />
          <stop offset="1" stopColor="#52B8E8" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g style={{ opacity: breathOpacity, transition: 'opacity 420ms ease-in-out' }}>
        <path d={ART.intelligence.path} fill={monoColor} />
        <g
          className="spleen-spectral-layer"
          style={{
            opacity: showSpectral ? 1 : 0,
            transition: reducedMotion ? 'none' : 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path d={ART.intelligence.path} fill={`url(#${spectrumId})`} />
          <path d={ART.intelligence.path} fill={`url(#${warmId})`} />
          <path d={ART.intelligence.path} fill={`url(#${mintId})`} />
        </g>
      </g>
    </svg>
  );
};
