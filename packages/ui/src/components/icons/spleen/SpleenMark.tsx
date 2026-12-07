import React from 'react';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';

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
  label = 'Spleen AI',
  className,
}) => (
  <SpleenIntelligenceLogo
    size={size}
    variant={variant === 'color' ? 'spectral' : 'monochrome'}
    active={active}
    state={active ? 'thinking' : 'idle'}
    label={label}
    className={className}
  />
);
