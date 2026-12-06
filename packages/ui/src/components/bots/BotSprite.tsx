import React from 'react';

import type { BotProfile } from '@/lib/bots/profile';
import { SPRITE_SIZE, spriteRuns } from '@/lib/bots/sprites';
import { cn } from '@/lib/utils';

interface BotSpriteProps {
  sprite: BotProfile['sprite'];
  label: string;
  className?: string;
}

export const BotSprite: React.FC<BotSpriteProps> = React.memo(({ sprite, label, className }) => {
  const runs = React.useMemo(() => spriteRuns(sprite.creature, sprite.palette), [sprite.palette, sprite.creature]);
  return (
    <svg
      viewBox={`0 0 ${SPRITE_SIZE} ${SPRITE_SIZE}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={cn('size-full [shape-rendering:crispEdges]', className)}
    >
      {runs.map((run) => (
        <polygon
          key={`${run.x},${run.y}`}
          points={`${run.x},${run.y} ${run.x + run.width},${run.y} ${run.x + run.width},${run.y + 1} ${run.x},${run.y + 1}`}
          fill={run.fill}
        />
      ))}
    </svg>
  );
});
BotSprite.displayName = 'BotSprite';
