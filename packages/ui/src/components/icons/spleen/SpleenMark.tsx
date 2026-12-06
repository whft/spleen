import React from 'react';
import { cn } from '@/lib/utils';

interface SpleenMarkProps {
  size?: number;
  variant?: 'color' | 'monochrome';
  active?: boolean;
  label?: string;
  className?: string;
}

export const SpleenMark: React.FC<SpleenMarkProps> = ({
  size = 20,
  variant = 'color',
  active = false,
  label = 'Spleen',
  className,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `spleen-prism-${uid}`;
  const maskId = `spleen-cutout-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      className={cn('shrink-0', active && 'animate-pulse motion-reduce:animate-none', className)}
    >
      <defs>
        {variant === 'color' ? (
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        ) : null}
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="#ffffff" />
          <path
            d="M12 7.8C12.35 10.2 13.8 11.65 16.2 12C13.8 12.35 12.35 13.8 12 16.2C11.65 13.8 10.2 12.35 7.8 12C10.2 11.65 11.65 10.2 12 7.8Z"
            fill="#000000"
          />
        </mask>
      </defs>
      <path
        d="M12 1.5C12.7 7.6 16.4 11.3 22.5 12C16.4 12.7 12.7 16.4 12 22.5C11.3 16.4 7.6 12.7 1.5 12C7.6 11.3 11.3 7.6 12 1.5Z"
        fill={variant === 'color' ? `url(#${gradId})` : 'currentColor'}
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};
