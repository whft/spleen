import React from 'react';
import { cn } from '@/lib/utils';

interface ProviderIconProps {
  developerId: string;
  size?: 14 | 16 | 20;
  label?: string;
  className?: string;
}

type GlyphSpec = {
  monogram: string;
  toneClass: string;
  path: string;
};

const GLYPHS = {
  anthropic: { monogram: 'A', toneClass: 'text-[var(--status-warning)]', path: 'M6 19L11.2 5H13.3L18.5 19H16.1L14.8 15.2H9.6L8.3 19H6ZM10.3 13.2H14.1L12.2 7.6L10.3 13.2Z' },
  google: { monogram: 'G', toneClass: 'text-[var(--status-info)]', path: 'M12 3.5C12.7 8.4 15.6 11.3 20.5 12C15.6 12.7 12.7 15.6 12 20.5C11.3 15.6 8.4 12.7 3.5 12C8.4 11.3 11.3 8.4 12 3.5Z' },
  openai: { monogram: 'O', toneClass: 'text-foreground', path: 'M12 4.5A7.5 7.5 0 1 0 12 19.5A7.5 7.5 0 1 0 12 4.5ZM12 8A4 4 0 1 1 12 16A4 4 0 1 1 12 8Z' },
  deepseek: { monogram: 'D', toneClass: 'text-[var(--status-info)]', path: 'M5 12C5 8.1 8.1 5 12 5C15.9 5 19 8.1 19 12C19 15.9 15.9 19 12 19H6.5L5 12ZM9.5 10.5A1.5 1.5 0 1 0 9.5 13.5A1.5 1.5 0 1 0 9.5 10.5Z' },
  nvidia: { monogram: 'N', toneClass: 'text-[var(--status-success)]', path: 'M4.5 12C7.5 7.5 16.5 7.5 19.5 12C16.5 16.5 7.5 16.5 4.5 12ZM12 9.5A2.5 2.5 0 1 0 12 14.5A2.5 2.5 0 1 0 12 9.5Z' },
  meta: { monogram: 'M', toneClass: 'text-[var(--status-info)]', path: 'M4.5 15.5C4.5 10 7.2 7.5 9.5 7.5C11 7.5 11.8 9 12 10.2C12.2 9 13 7.5 14.5 7.5C16.8 7.5 19.5 10 19.5 15.5C19.5 16.8 18.5 17.5 17.5 17.5C15.6 17.5 13.9 14.2 12 11.8C10.1 14.2 8.4 17.5 6.5 17.5C5.5 17.5 4.5 16.8 4.5 15.5Z' },
  upstage: { monogram: 'U', toneClass: 'text-primary', path: 'M12 4L19 11H14.5V19.5H9.5V11H5L12 4Z' },
  reflection: { monogram: 'R', toneClass: 'text-primary', path: 'M5 5L12 12L5 19V5ZM19 5L12 12L19 19V5Z' },
  minimax: { monogram: 'X', toneClass: 'text-primary', path: 'M5 17V7L9.5 12.5L12 9L14.5 12.5L19 7V17H16.8V11.6L14.5 14.7L12 11.5L9.5 14.7L7.2 11.6V17H5Z' },
  qwen: { monogram: 'Q', toneClass: 'text-primary', path: 'M12 4L19 8V16L12 20L5 16V8L12 4ZM12 8.2L8.7 10.1V13.9L12 15.8L15.3 13.9V10.1L12 8.2Z' },
  moonshot: { monogram: 'K', toneClass: 'text-foreground', path: 'M15.5 5.2A7 7 0 1 0 18.8 15.8A5.6 5.6 0 1 1 15.5 5.2Z' },
  zai: { monogram: 'Z', toneClass: 'text-[var(--status-info)]', path: 'M6 6H18V8.2L9.4 15.8H18V18H6V15.8L14.6 8.2H6V6Z' },
  mistral: { monogram: 'M', toneClass: 'text-[var(--status-warning)]', path: 'M5 6H8V9H16V6H19V18H16V12H13.5V15H10.5V12H8V18H5V6Z' },
  openrouter: { monogram: 'R', toneClass: 'text-foreground', path: 'M5 12H11L15 7H19M11 12L15 17H19' },
  groq: { monogram: 'G', toneClass: 'text-[var(--status-warning)]', path: 'M12 4.5L19.5 12L12 19.5L4.5 12L12 4.5ZM12 8.5L8.5 12L12 15.5L15.5 12L12 8.5Z' },
  cloudflare: { monogram: 'C', toneClass: 'text-[var(--status-warning)]', path: 'M7 16.5H17.5A3 3 0 0 0 17.8 10.6A4.8 4.8 0 0 0 8.5 9.2A3.5 3.5 0 0 0 7 16.5Z' },
  opencode: { monogram: 'C', toneClass: 'text-foreground', path: 'M6 6H18V18H6V6ZM9 9V15H15V9H9Z' },
  kilo: { monogram: 'K', toneClass: 'text-[var(--status-success)]', path: 'M6.5 5.5H9V11.2L14.6 5.5H17.8L11.8 11.7L18 18.5H14.8L9 12.2V18.5H6.5V5.5Z' },
} satisfies Record<string, GlyphSpec>;

const GLYPH_MAP = new Map<string, GlyphSpec>(Object.entries(GLYPHS));

export const ProviderIcon: React.FC<ProviderIconProps> = ({
  developerId,
  size = 16,
  label,
  className,
}) => {
  const key = String(developerId || 'unknown').toLowerCase();
  const spec = GLYPH_MAP.get(key);

  if (!spec) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={label || 'Model provider'}
        className={cn('shrink-0 text-muted-foreground', className)}
      >
        <polygon points="12,4 19,8 19,16 12,20 5,16 5,8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={key === 'openrouter' ? 'none' : 'currentColor'}
      stroke={key === 'openrouter' ? 'currentColor' : 'none'}
      strokeWidth={key === 'openrouter' ? '2' : undefined}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label || key}
      className={cn('shrink-0', spec.toneClass, className)}
    >
      <path d={spec.path} />
    </svg>
  );
};
