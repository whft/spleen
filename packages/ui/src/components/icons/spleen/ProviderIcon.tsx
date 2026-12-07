import React from 'react';
import { cn } from '@/lib/utils';
import { resolveProviderKey } from './providerKey';

interface ProviderIconProps {
  developerId: string;
  modelName?: string;
  size?: 14 | 16 | 20;
  label?: string;
  className?: string;
}

type GlyphSpec = {
  monogram: string;
  toneClass: string;
  path: string;
  strokeOnly?: boolean;
};

const GLYPHS = {
  anthropic: { monogram: 'A', toneClass: 'text-[var(--status-warning)]', path: 'M6 19L11.2 5H13.3L18.5 19H16.1L14.8 15.2H9.6L8.3 19H6ZM10.3 13.2H14.1L12.2 7.6L10.3 13.2Z' },
  google: { monogram: 'G', toneClass: 'text-[var(--status-info)]', path: 'M12 3.5C12.7 8.4 15.6 11.3 20.5 12C15.6 12.7 12.7 15.6 12 20.5C11.3 15.6 8.4 12.7 3.5 12C8.4 11.3 11.3 8.4 12 3.5Z' },
  'google-vertex': { monogram: 'G', toneClass: 'text-[var(--status-info)]', path: 'M12 3.5C12.7 8.4 15.6 11.3 20.5 12C15.6 12.7 12.7 15.6 12 20.5C11.3 15.6 8.4 12.7 3.5 12C8.4 11.3 11.3 8.4 12 3.5Z' },
  openai: { monogram: 'O', toneClass: 'text-foreground', path: 'M12 4.5A7.5 7.5 0 1 0 12 19.5A7.5 7.5 0 1 0 12 4.5ZM12 8A4 4 0 1 1 12 16A4 4 0 1 1 12 8Z' },
  deepseek: { monogram: 'D', toneClass: 'text-[var(--status-info)]', path: 'M5 12C5 8.1 8.1 5 12 5C15.9 5 19 8.1 19 12C19 15.9 15.9 19 12 19H6.5L5 12ZM9.5 10.5A1.5 1.5 0 1 0 9.5 13.5A1.5 1.5 0 1 0 9.5 10.5Z' },
  nvidia: { monogram: 'N', toneClass: 'text-[var(--status-success)]', path: 'M4.5 12C7.5 7.5 16.5 7.5 19.5 12C16.5 16.5 7.5 16.5 4.5 12ZM12 9.5A2.5 2.5 0 1 0 12 14.5A2.5 2.5 0 1 0 12 9.5Z' },
  meta: { monogram: 'M', toneClass: 'text-[var(--status-info)]', path: 'M4.5 15.5C4.5 10 7.2 7.5 9.5 7.5C11 7.5 11.8 9 12 10.2C12.2 9 13 7.5 14.5 7.5C16.8 7.5 19.5 10 19.5 15.5C19.5 16.8 18.5 17.5 17.5 17.5C15.6 17.5 13.9 14.2 12 11.8C10.1 14.2 8.4 17.5 6.5 17.5C5.5 17.5 4.5 16.8 4.5 15.5Z' },
  liquidai: { monogram: 'L', toneClass: 'text-[var(--status-info)]', path: 'M12 4C12 4 17.5 10 17.5 14A5.5 5.5 0 0 1 6.5 14C6.5 10 12 4 12 4ZM9.5 14.2A2.5 2.5 0 0 0 12 16.7' },
  xai: { monogram: 'X', toneClass: 'text-foreground', path: 'M5.5 5.5L11.2 12.2L5.5 18.5H8L12.5 13.4L16.5 18.5H19L13.1 11.4L18.5 5.5H16L12 10L8.2 5.5H5.5Z' },
  cohere: { monogram: 'C', toneClass: 'text-[var(--status-success)]', path: 'M14.5 6.5A5.5 5.5 0 1 0 14.5 17.5M14.5 10.2A2.2 2.2 0 1 0 14.5 13.8', strokeOnly: true },
  perplexity: { monogram: 'P', toneClass: 'text-[var(--status-info)]', path: 'M12 3.5V20.5M4.5 8.5L12 12L19.5 8.5M4.5 15.5L12 12L19.5 15.5M6.5 5.5V18.5M17.5 5.5V18.5', strokeOnly: true },
  together: { monogram: 'T', toneClass: 'text-[var(--status-info)]', path: 'M5 6.5H19V9H13.4V18.5H10.6V9H5V6.5Z' },
  fireworks: { monogram: 'F', toneClass: 'text-[var(--status-warning)]', path: 'M12 4V20M4 12H20M6.3 6.3L17.7 17.7M17.7 6.3L6.3 17.7', strokeOnly: true },
  ollama: { monogram: 'O', toneClass: 'text-foreground', path: 'M8 5.5C6.8 5.5 6 7 6 8.8V14.5A4 4 0 0 0 10 18.5H14A4 4 0 0 0 18 14.5V8.8C18 7 17.2 5.5 16 5.5C15 5.5 14.3 6.5 14 7.5H10C9.7 6.5 9 5.5 8 5.5Z', strokeOnly: true },
  lmstudio: { monogram: 'L', toneClass: 'text-[var(--status-info)]', path: 'M6 5.5H9.2V15.5H17.5V18.5H6V5.5Z' },
  upstage: { monogram: 'U', toneClass: 'text-primary', path: 'M12 4L19 11H14.5V19.5H9.5V11H5L12 4Z' },
  reflection: { monogram: 'R', toneClass: 'text-primary', path: 'M5 5L12 12L5 19V5ZM19 5L12 12L19 19V5Z' },
  minimax: { monogram: 'X', toneClass: 'text-primary', path: 'M5 17V7L9.5 12.5L12 9L14.5 12.5L19 7V17H16.8V11.6L14.5 14.7L12 11.5L9.5 14.7L7.2 11.6V17H5Z' },
  qwen: { monogram: 'Q', toneClass: 'text-primary', path: 'M12 4L19 8V16L12 20L5 16V8L12 4ZM12 8.2L8.7 10.1V13.9L12 15.8L15.3 13.9V10.1L12 8.2Z' },
  alibaba: { monogram: 'Q', toneClass: 'text-[var(--status-warning)]', path: 'M12 4L19 8V16L12 20L5 16V8L12 4ZM12 8.2L8.7 10.1V13.9L12 15.8L15.3 13.9V10.1L12 8.2Z' },
  moonshot: { monogram: 'K', toneClass: 'text-foreground', path: 'M15.5 5.2A7 7 0 1 0 18.8 15.8A5.6 5.6 0 1 1 15.5 5.2Z' },
  zai: { monogram: 'Z', toneClass: 'text-[var(--status-info)]', path: 'M6 6H18V8.2L9.4 15.8H18V18H6V15.8L14.6 8.2H6V6Z' },
  mistral: { monogram: 'M', toneClass: 'text-[var(--status-warning)]', path: 'M5 6H8V9H16V6H19V18H16V12H13.5V15H10.5V12H8V18H5V6Z' },
  openrouter: { monogram: 'R', toneClass: 'text-foreground', path: 'M5 12H11L15 7H19M11 12L15 17H19', strokeOnly: true },
  groq: { monogram: 'G', toneClass: 'text-[var(--status-warning)]', path: 'M12 4.5L19.5 12L12 19.5L4.5 12L12 4.5ZM12 8.5L8.5 12L12 15.5L15.5 12L12 8.5Z' },
  cloudflare: { monogram: 'C', toneClass: 'text-[var(--status-warning)]', path: 'M7 16.5H17.5A3 3 0 0 0 17.8 10.6A4.8 4.8 0 0 0 8.5 9.2A3.5 3.5 0 0 0 7 16.5Z' },
  opencode: { monogram: 'C', toneClass: 'text-foreground', path: 'M6 6H18V18H6V6ZM9 9V15H15V9H9Z' },
  kilo: { monogram: 'K', toneClass: 'text-[var(--status-success)]', path: 'M6.5 5.5H9V11.2L14.6 5.5H17.8L11.8 11.7L18 18.5H14.8L9 12.2V18.5H6.5V5.5Z' },
  'github-copilot': { monogram: 'C', toneClass: 'text-foreground', path: 'M5 10.5C5 7.5 8 5.5 12 5.5C16 5.5 19 7.5 19 10.5V15.5C19 17.2 17 18.5 14.5 18.5H9.5C7 18.5 5 17.2 5 15.5V10.5Z', strokeOnly: true },
} satisfies Record<string, GlyphSpec>;

const GLYPH_MAP = new Map<string, GlyphSpec>(Object.entries(GLYPHS));
const KNOWN_PROVIDER_KEYS = new Set(GLYPH_MAP.keys());

export const ProviderIcon: React.FC<ProviderIconProps> = ({
  developerId,
  modelName,
  size = 16,
  label,
  className,
}) => {
  const key = resolveProviderKey(developerId, modelName, KNOWN_PROVIDER_KEYS);
  const spec = GLYPH_MAP.get(key);

  if (!spec) {
    const initialSource = key !== 'unknown' ? key : String(modelName || 'M').trim();
    const initial = (initialSource.charAt(0) || 'M').toUpperCase();
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={label || 'Model provider'}
        className={cn('shrink-0 text-primary', className)}
      >
        <rect x="3" y="3" width="18" height="18" rx="6" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.6" />
        <text
          x="12"
          y="15.8"
          textAnchor="middle"
          fill="currentColor"
          fontSize="11.5"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {initial}
        </text>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={spec.strokeOnly ? 'none' : 'currentColor'}
      stroke={spec.strokeOnly ? 'currentColor' : 'none'}
      strokeWidth={spec.strokeOnly ? '2' : undefined}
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
