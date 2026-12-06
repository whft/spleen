import React from 'react';
import { cn } from '@/lib/utils';

interface HiveIconProps {
  size?: number;
  variant?: 'color' | 'monochrome';
  label?: string;
  className?: string;
}

export const HiveIcon: React.FC<HiveIconProps> = ({
  size = 16,
  variant = 'monochrome',
  label = 'Swarm Hive',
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
    className={cn('shrink-0', variant === 'color' ? 'text-primary' : 'text-current', className)}
  >
    <polygon
      points="12,2.5 16.2,4.9 16.2,9.7 12,12.1 7.8,9.7 7.8,4.9"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <polygon
      points="7.6,11.6 11.8,14 11.8,18.8 7.6,21.2 3.4,18.8 3.4,14"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <polygon
      points="16.4,11.6 20.6,14 20.6,18.8 16.4,21.2 12.2,18.8 12.2,14"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);
