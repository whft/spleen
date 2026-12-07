import React from 'react';
import { useReducedMotion } from 'motion/react';
import { useOptionalThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { useSpinnerPhase } from '@/hooks/useDurationTicker';
import { cn } from '@/lib/utils';
import { SPLEEN_LOGO_ART as ART } from './spleenLogoArt';

interface SpleenLogoProps {
  className?: string;
  width?: number;
  height?: number;
  isAnimated?: boolean;
  active?: boolean;
  state?: 'idle' | 'startup' | 'thinking' | 'active' | 'complete';
  variant?: 'default' | 'splash' | 'spectral' | 'monochrome' | 'auto';
}

export const SpleenLogo: React.FC<SpleenLogoProps> = ({
  className = '',
  width = 70,
  height = 70,
  isAnimated = false,
  active = false,
  state = 'idle',
  variant = 'default',
}) => {
  const { t } = useI18n();
  const themeContext = useOptionalThemeSystem();
  const reducedMotion = useReducedMotion();
  const uid = React.useId().replace(/:/g, '');
  const riseId = `sp-rise-${uid}`;
  const fallId = `sp-fall-${uid}`;

  const isBusy = isAnimated || active || state === 'thinking' || state === 'active';
  const animated = (isAnimated || state === 'thinking') && !reducedMotion;
  const beat = useSpinnerPhase(animated, 8);
  const dimmed = animated && beat >= 4;

  const isDarkTheme = React.useMemo(() => {
    if (themeContext) {
      return themeContext.currentTheme.metadata.variant === 'dark';
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  }, [themeContext]);

  const monoColor = isDarkTheme ? ART.mono.darkUi : ART.mono.lightUi;
  const showSpectral =
    variant === 'default' ||
    variant === 'spectral' ||
    variant === 'splash' ||
    (variant === 'auto' && (isBusy || state === 'startup' || state === 'complete'));

  const stateClass =
    state === 'startup' && !reducedMotion
      ? 'spleen-brand-startup'
      : state === 'complete' && !reducedMotion
        ? 'spleen-brand-complete'
        : undefined;

  return (
    <svg
      width={width}
      height={height}
      viewBox={ART.primary.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', stateClass, className)}
      role="img"
      aria-label={t('spleenLogo.aria.logo')}
      data-brand-mark="primary"
      data-brand-mode={showSpectral ? 'spectral' : 'monochrome'}
    >
      <defs>
        <linearGradient id={riseId} x1="18" y1="104" x2="79" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#45C8AE" />
          <stop offset=".42" stopColor="#59A5F5" />
          <stop offset=".76" stopColor="#8585F5" />
          <stop offset="1" stopColor="#D49AE5" />
        </linearGradient>
        <linearGradient id={fallId} x1="68" y1="25" x2="115" y2="103" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F2AB9D" />
          <stop offset=".31" stopColor="#D28BE1" />
          <stop offset=".67" stopColor="#758EF5" />
          <stop offset="1" stopColor="#48B7E8" />
        </linearGradient>
      </defs>

      <g style={{ opacity: dimmed ? 0.55 : 1, transition: 'opacity 500ms ease-in-out' }}>
        <g fill={monoColor}>
          <path d={ART.primary.risePath} />
          <path d={ART.primary.fallPath} />
        </g>
        <g
          className="spleen-spectral-layer"
          style={{
            opacity: showSpectral ? 1 : 0,
            transition: reducedMotion ? 'none' : 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path fill={`url(#${riseId})`} d={ART.primary.risePath} />
          <path fill={`url(#${fallId})`} d={ART.primary.fallPath} />
        </g>
      </g>
    </svg>
  );
};
