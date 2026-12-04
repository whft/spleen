import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { useComputerUsePage } from '@/hooks/useComputerUsePage';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';
import { ComputerUsePanel } from './ComputerUsePanel';

export const ComputerUseView: React.FC = () => {
  const { t } = useI18n();
  const isOpen = useUIStore((state) => state.isComputerUseOpen);
  const { status, error, refresh } = useComputerUsePage(isOpen);

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-background text-foreground">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h1 className="typography-ui-header font-semibold text-foreground">{t('computerUse.page.title')}</h1>
        <button
          type="button"
          onClick={() => useUIStore.getState().setComputerUseOpen(false)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-interactive-hover/50 hover:text-foreground"
          aria-label={t('dialog.common.actions.close')}
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      </header>
      {error ? (
        <div className="mx-5 mt-3 rounded-md border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-3 py-2 typography-meta text-[var(--status-error)]">
          {error}
        </div>
      ) : null}
      <ScrollableOverlay className="min-h-0 flex-1 px-5 py-4">
        <ComputerUsePanel status={status} onRefresh={refresh} />
      </ScrollableOverlay>
    </div>
  );
};
