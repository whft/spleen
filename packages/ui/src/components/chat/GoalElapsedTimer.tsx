import React from 'react';
import { IdeIcon } from '@/components/ide/IdeIcon';
import { useLiveTick } from '@/hooks/useLiveTick';
import type { SessionGoalStatus } from '@/lib/sessionGoalMetadata';
import { cn } from '@/lib/utils';

interface GoalElapsedTimerProps {
  createdAt: number;
  updatedAt?: number;
  status: SessionGoalStatus;
  compact?: boolean;
  className?: string;
}

function formatElapsedDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export const GoalElapsedTimer: React.FC<GoalElapsedTimerProps> = ({
  createdAt,
  updatedAt,
  status,
  compact = false,
  className,
}) => {
  const isActive = status === 'active';
  const now = useLiveTick(isActive, 1000);

  const endTimestamp = isActive ? now : (updatedAt ?? now);
  const formatted = formatElapsedDuration(endTimestamp - createdAt);

  if (status === 'complete') {
    return (
      <span
        data-testid="goal-elapsed-timer"
        className={cn(
          'inline-flex items-center gap-1 rounded-md bg-[var(--status-success-background)] px-1.5 py-0.5 tabular-nums typography-micro font-medium text-[var(--status-success)]',
          className,
        )}
      >
        <IdeIcon name="check-circle" size={11} />
        <span>{compact ? `Done · ${formatted}` : `Done in ${formatted}`}</span>
      </span>
    );
  }

  return (
    <span
      data-testid="goal-elapsed-timer"
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums typography-micro font-medium',
        isActive
          ? 'bg-[var(--surface-subtle)] text-foreground'
          : 'bg-[var(--surface-background)] text-muted-foreground',
        className,
      )}
    >
      {isActive ? (
        <span className="size-1.5 rounded-full bg-[#3fb950] animate-pulse" aria-hidden="true" />
      ) : (
        <IdeIcon name="timer" size={11} />
      )}
      <span>{isActive ? (compact ? formatted : `Running · ${formatted}`) : formatted}</span>
    </span>
  );
};
