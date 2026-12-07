import React from 'react';
import { cn } from '@/lib/utils';

export type IdeIconName =
  | 'new-chat'
  | 'home'
  | 'automations'
  | 'plugins'
  | 'projects'
  | 'chat'
  | 'settings'
  | 'diffs'
  | 'files'
  | 'git'
  | 'terminal'
  | 'browser'
  | 'discord'
  | 'unknowncheats'
  | 'research'
  | 'computer'
  | 'instructions'
  | 'plan'
  | 'bots'
  | 'tools'
  | 'models'
  | 'quota'
  | 'workspace'
  | 'stop'
  | 'external'
  | 'close'
  | 'search'
  | 'check'
  | 'star'
  | 'refresh'
  | 'shield'
  | 'play'
  | 'arrow-right';

interface IdeIconProps {
  name: IdeIconName;
  size?: number;
  className?: string;
  active?: boolean;
}

const renderGlyph = (name: IdeIconName, active: boolean): React.ReactNode => {
  const fillOpacity = active ? 0.2 : 0.12;
  switch (name) {
    case 'new-chat':
      return (
        <>
          <rect x="3" y="3" width="14" height="14" rx="4.5" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M10 6.8V13.2M6.8 10H13.2" />
        </>
      );
    case 'home':
      return (
        <>
          <path d="M3.5 9.2L10 3.5L16.5 9.2V15.5A1.8 1.8 0 0 1 14.7 17.3H5.3A1.8 1.8 0 0 1 3.5 15.5V9.2Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M8 17.2V12.2A1.2 1.2 0 0 1 9.2 11H10.8A1.2 1.2 0 0 1 12 12.2V17.2" />
        </>
      );
    case 'automations':
      return (
        <>
          <circle cx="10" cy="10" r="6.8" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M10.7 5.7L7.1 10.6H10L9.3 14.3L12.9 9.4H10L10.7 5.7Z" fill="currentColor" fillOpacity={0.28} />
        </>
      );
    case 'plugins':
      return (
        <>
          <rect x="3" y="3" width="6" height="6" rx="2" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="11" y="3" width="6" height="6" rx="2" />
          <rect x="3" y="11" width="6" height="6" rx="2" />
          <rect x="11" y="11" width="6" height="6" rx="3" fill="currentColor" fillOpacity={0.26} />
        </>
      );
    case 'projects':
      return (
        <>
          <path d="M2.8 6.2A2 2 0 0 1 4.8 4.2H8L9.6 6H15.2A2 2 0 0 1 17.2 8V14.2A2 2 0 0 1 15.2 16.2H4.8A2 2 0 0 1 2.8 14.2V6.2Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M6.2 11.2H13.8" />
        </>
      );
    case 'chat':
      return (
        <>
          <path d="M3.5 6A2.8 2.8 0 0 1 6.3 3.2H13.7A2.8 2.8 0 0 1 16.5 6V11.2A2.8 2.8 0 0 1 13.7 14H8.6L5 16.8V14H6.3A2.8 2.8 0 0 1 3.5 11.2V6Z" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="7.4" cy="8.6" r="0.7" fill="currentColor" />
          <circle cx="10" cy="8.6" r="0.7" fill="currentColor" />
          <circle cx="12.6" cy="8.6" r="0.7" fill="currentColor" />
        </>
      );
    case 'settings':
      return (
        <>
          <circle cx="10" cy="10" r="6.6" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="10" cy="10" r="2.5" />
          <path d="M10 2.3V4.1M10 15.9V17.7M2.3 10H4.1M15.9 10H17.7" />
        </>
      );
    case 'diffs':
      return (
        <>
          <rect x="3" y="3" width="14" height="14" rx="3.5" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M7.5 6.5V10.5M5.5 8.5H9.5M10.5 13H14.5" />
        </>
      );
    case 'files':
      return (
        <>
          <path d="M5 3.2H11.5L15 6.7V15.2A1.8 1.8 0 0 1 13.2 17H5A1.8 1.8 0 0 1 3.2 15.2V5A1.8 1.8 0 0 1 5 3.2Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M11.3 3.4V6.9H14.8M6.5 10.5H12.2M6.5 13.5H10.5" />
        </>
      );
    case 'git':
      return (
        <>
          <circle cx="6.2" cy="5.5" r="2.1" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="6.2" cy="14.5" r="2.1" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="14" cy="8.5" r="2.1" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M6.2 7.6V12.4M6.2 12.2C6.2 9.8 8.4 8.5 11.9 8.5" />
        </>
      );
    case 'terminal':
      return (
        <>
          <rect x="2.8" y="3.8" width="14.4" height="12.4" rx="3.2" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M6 8L8.8 10.2L6 12.4M10.4 12.4H13.8" />
        </>
      );
    case 'browser':
      return (
        <>
          <circle cx="10" cy="10" r="7" fill="currentColor" fillOpacity={fillOpacity} />
          <ellipse cx="10" cy="10" rx="3.2" ry="7" />
          <path d="M3.2 10H16.8" />
        </>
      );
    case 'discord':
      return (
        <>
          <path d="M6.4 5.2C8.7 4.5 11.3 4.5 13.6 5.2L15.6 6.4C16.7 8.8 17 11.5 16.4 14.1C14.8 15.2 13.2 15.8 11.9 16L11.1 14.6C10.4 14.8 9.6 14.8 8.9 14.6L8.1 16C6.8 15.8 5.2 15.2 3.6 14.1C3 11.5 3.3 8.8 4.4 6.4L6.4 5.2Z" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="7.7" cy="10.4" r="1.1" fill="currentColor" />
          <circle cx="12.3" cy="10.4" r="1.1" fill="currentColor" />
        </>
      );
    case 'unknowncheats':
      return (
        <>
          <path d="M10 2.8L16 5.3V10.1C16 13.7 13.4 16.4 10 17.4C6.6 16.4 4 13.7 4 10.1V5.3L10 2.8Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M7.6 8.3L5.8 10L7.6 11.7M12.4 8.3L14.2 10L12.4 11.7M10.7 7.6L9.3 12.4" />
        </>
      );
    case 'research':
      return (
        <>
          <circle cx="8.8" cy="8.8" r="5.3" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M12.8 12.8L16.6 16.6M8.8 6V11.6M6 8.8H11.6" />
        </>
      );
    case 'computer':
      return (
        <>
          <rect x="2.8" y="3.5" width="14.4" height="10" rx="2.6" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M7 16.5H13M10 13.5V16.5" />
          <path d="M8.8 6.8L12.3 8.8L10.3 9.5L9.5 11.5L8.8 6.8Z" fill="currentColor" fillOpacity={0.3} />
        </>
      );
    case 'instructions':
      return (
        <>
          <rect x="4" y="3" width="12" height="14" rx="3" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M7 7.2H13M7 10.2H13M7 13.2H10.5" />
        </>
      );
    case 'plan':
      return (
        <>
          <rect x="3" y="3" width="14" height="14" rx="3.5" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M6.3 7.3L7.5 8.5L9.5 6.3M11.3 7.5H14M6.3 12.5L7.5 13.7L9.5 11.5M11.3 12.7H14" />
        </>
      );
    case 'bots':
      return (
        <>
          <rect x="4" y="6" width="12" height="10" rx="3.5" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M10 3V6" />
          <circle cx="7.8" cy="11" r="1" fill="currentColor" />
          <circle cx="12.2" cy="11" r="1" fill="currentColor" />
        </>
      );
    case 'tools':
      return (
        <>
          <rect x="3" y="3" width="14" height="14" rx="4" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M6.5 7.5H13.5M6.5 12.5H13.5" />
          <circle cx="8.5" cy="7.5" r="1.4" fill="currentColor" />
          <circle cx="11.5" cy="12.5" r="1.4" fill="currentColor" />
        </>
      );
    case 'models':
      return (
        <>
          <path d="M10 3L16.5 6.5L10 10L3.5 6.5L10 3Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M3.5 10L10 13.5L16.5 10M3.5 13.5L10 17L16.5 13.5" />
        </>
      );
    case 'quota':
      return (
        <>
          <circle cx="10" cy="10" r="6.8" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M10 6.2V10L12.8 11.8" />
        </>
      );
    case 'workspace':
      return (
        <>
          <rect x="2.8" y="3.5" width="14.4" height="13" rx="3" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M11.8 3.5V16.5" />
        </>
      );
    case 'stop':
      return (
        <rect x="5" y="5" width="10" height="10" rx="2.5" fill="currentColor" fillOpacity={0.28} />
      );
    case 'external':
      return (
        <>
          <path d="M11.5 4H16V8.5M15.5 4.5L9.5 10.5M14.5 11.5V14.5A1.5 1.5 0 0 1 13 16H5.5A1.5 1.5 0 0 1 4 14.5V7A1.5 1.5 0 0 1 5.5 5.5H8.5" />
        </>
      );
    case 'close':
      return <path d="M6 6L14 14M14 6L6 14" />;
    case 'search':
      return (
        <>
          <circle cx="9" cy="9" r="5" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M12.8 12.8L16.5 16.5" />
        </>
      );
    case 'check':
      return <path d="M4.8 10.3L8.2 13.7L15.2 6.5" />;
    case 'star':
      return (
        <path
          d="M10 3.2L12.1 7.4L16.7 8.1L13.3 11.3L14.1 15.9L10 13.7L5.9 15.9L6.7 11.3L3.3 8.1L7.9 7.4L10 3.2Z"
          fill="currentColor"
          fillOpacity={active ? 0.85 : fillOpacity}
        />
      );
    case 'refresh':
      return (
        <>
          <path d="M15.8 8.4A6 6 0 0 0 5.3 6.2M4.2 11.6A6 6 0 0 0 14.7 13.8" />
          <path d="M16 4.8V8.5H12.3M4 15.2V11.5H7.7" />
        </>
      );
    case 'shield':
      return (
        <>
          <path d="M10 2.8L16 5.2V10C16 13.8 13.4 16.5 10 17.4C6.6 16.5 4 13.8 4 10V5.2L10 2.8Z" fill="currentColor" fillOpacity={fillOpacity} />
          <path d="M7.4 10.2L9.2 12L12.8 8.2" />
        </>
      );
    case 'play':
      return (
        <path d="M6.5 5.2L15.2 10L6.5 14.8V5.2Z" fill="currentColor" fillOpacity={0.28} />
      );
    case 'arrow-right':
      return <path d="M4.5 10H15.5M11 5.5L15.5 10L11 14.5" />;
  }
};

export const IdeIcon: React.FC<IdeIconProps> = ({
  name,
  size = 16,
  className,
  active = false,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={cn('shrink-0', className)}
  >
    {renderGlyph(name, active)}
  </svg>
);
