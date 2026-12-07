import React from 'react';
import { SpleenLogo } from '@/components/ui/SpleenLogo';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { useGlobalSyncStore } from '@/sync/global-sync-store';
import { useI18n } from '@/lib/i18n';

const QUICK_COMMANDS = [
  { cmd: '/swarm', label: 'Start multi-agent swarm', ai: true },
  { cmd: '/plan', label: 'Create implementation plan', ai: true },
  { cmd: '/research', label: 'Run deep research', ai: true },
  { cmd: '/model', label: 'Switch model & check zero-spend', ai: false },
] as const;

const ChatEmptyState: React.FC = () => {
  const { t } = useI18n();
  const initError = useGlobalSyncStore((s) => s.error);

  return (
    <div className="flex min-h-full w-full flex-col items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <SpleenLogo width={36} height={36} variant="spectral" state="startup" />
        {initError ? (
          <div className="flex flex-col items-center gap-1.5">
            <span className="typography-ui-header font-medium text-destructive">
              {t('chat.emptyState.opencodeUnreachable')}
            </span>
            <span className="typography-meta text-muted-foreground">{initError.message}</span>
          </div>
        ) : (
          <>
            <p className="typography-ui-header font-medium text-foreground">
              {t('chat.emptyState.startNewChat')}
            </p>
            <div className="grid w-full grid-cols-2 gap-2 pt-2 text-start">
              {QUICK_COMMANDS.map((item) => (
                <div
                  key={item.cmd}
                  className="group flex items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-2"
                >
                  {item.ai ? <SpleenIntelligenceLogo size={14} variant="auto" /> : null}
                  <code className="font-mono typography-micro font-medium text-primary">{item.cmd}</code>
                  <span className="truncate typography-micro text-muted-foreground">{item.label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default React.memo(ChatEmptyState);
