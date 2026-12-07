import React from 'react';
import { cn } from '@/lib/utils';

export type BeeSpriteState =
  | 'researching'
  | 'coding'
  | 'testing'
  | 'reviewing'
  | 'messaging'
  | 'blocked'
  | 'idle'
  | 'complete';

interface PixelBeeSpriteProps {
  state: BeeSpriteState;
  size?: number;
  className?: string;
}

const STATE_PALETTE = {
  researching: { accent: '#38bdf8', wingOffsetY: 0, badge: 'lens' },
  coding: { accent: '#a78bfa', wingOffsetY: 0, badge: 'spark' },
  testing: { accent: '#34d399', wingOffsetY: 0, badge: 'flask' },
  reviewing: { accent: '#f59e0b', wingOffsetY: 0, badge: 'check' },
  messaging: { accent: '#60a5fa', wingOffsetY: -1, badge: 'chat' },
  blocked: { accent: '#ef4444', wingOffsetY: 1, badge: 'alert' },
  idle: { accent: '#94a3b8', wingOffsetY: 1, badge: 'none' },
  complete: { accent: '#10b981', wingOffsetY: 0, badge: 'star' },
} satisfies Record<BeeSpriteState, { accent: string; wingOffsetY: number; badge: string }>;

export const PixelBeeSprite: React.FC<PixelBeeSpriteProps> = ({
  state,
  size = 24,
  className,
}) => {
  const { accent, wingOffsetY, badge } = STATE_PALETTE[state];
  const isActive = state !== 'idle' && state !== 'complete' && state !== 'blocked';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={`Swarm bee (${state})`}
      className={cn(isActive && 'spleen-bee-active', className)}
    >
      <rect x="4" y={3 + wingOffsetY} width="3" height="2" fill="#e2e8f0" />
      <rect x="8" y={3 + wingOffsetY} width="3" height="2" fill="#cbd5e1" />
      <rect x="11" y="4" width="1" height="1" fill="#1e293b" />
      <rect x="12" y="3" width="1" height="1" fill={accent} />
      <rect x="3" y="6" width="9" height="5" fill="#fbbf24" />
      <rect x="2" y="7" width="1" height="3" fill="#1e293b" />
      <rect x="5" y="6" width="2" height="5" fill="#1e293b" />
      <rect x="8" y="6" width="2" height="5" fill="#1e293b" />
      <rect x="11" y="7" width="1" height="1" fill="#0f172a" />
      {badge === 'alert' && (
        <>
          <rect x="13" y="1" width="2" height="3" fill={accent} />
          <rect x="13" y="5" width="2" height="1" fill={accent} />
        </>
      )}
      {badge === 'star' && (
        <>
          <rect x="13" y="2" width="2" height="2" fill={accent} />
          <rect x="12" y="3" width="4" height="1" fill={accent} />
        </>
      )}
      {badge !== 'alert' && badge !== 'star' && badge !== 'none' && (
        <rect x="13" y="2" width="2" height="2" fill={accent} />
      )}
    </svg>
  );
};
