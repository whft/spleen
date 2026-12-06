import React from 'react';
import { cn } from '@/lib/utils';

export type SwarmMemberVisualState =
  | 'active'
  | 'standing_by'
  | 'verifying'
  | 'verified'
  | 'paused'
  | 'retired'
  | 'killed'
  | 'failed';

interface SwarmBeeIconProps {
  size?: number;
  state?: SwarmMemberVisualState;
  label?: string;
  className?: string;
}

const stateToneClass = (state: SwarmMemberVisualState): string => {
  if (state === 'active') return 'text-[var(--status-info)]';
  if (state === 'standing_by' || state === 'paused') return 'text-[var(--status-warning)]';
  if (state === 'verifying') return 'text-primary';
  if (state === 'verified') return 'text-[var(--status-success)]';
  if (state === 'failed' || state === 'killed') return 'text-[var(--status-error)] opacity-60';
  return 'text-muted-foreground opacity-55';
};

export const SwarmBeeIcon: React.FC<SwarmBeeIconProps> = ({
  size = 16,
  state = 'active',
  label = 'Swarm agent',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label={label}
    className={cn('shrink-0', stateToneClass(state), className)}
  >
    <path
      d="M7.5 8.5C5.2 6.8 4.4 4.7 5.7 3.7C7 2.8 9.4 4 10.9 6.3"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={state === 'active' ? 'origin-center animate-pulse motion-reduce:animate-none' : undefined}
    />
    <path
      d="M16.5 8.5C18.8 6.8 19.6 4.7 18.3 3.7C17 2.8 14.6 4 13.1 6.3"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={state === 'active' ? 'origin-center animate-pulse motion-reduce:animate-none' : undefined}
    />
    <ellipse cx="12" cy="13.5" rx="4.5" ry="5.8" stroke="currentColor" strokeWidth="1.7" />
    <path d="M8.2 12H15.8M8.3 15.2H15.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M12 19.3V21" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    {state === 'verified' ? (
      <path d="M16.5 18.5L18.2 20.2L21.2 16.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    ) : null}
    {state === 'paused' ? (
      <path d="M17.5 16.5V20.5M20 16.5V20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    ) : null}
  </svg>
);
