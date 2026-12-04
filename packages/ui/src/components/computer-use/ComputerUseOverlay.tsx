import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { useComputerUsePage } from '@/hooks/useComputerUsePage';
import { computerUseApi } from '@/lib/computer-use/api';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';

export const ComputerUseOverlay: React.FC = () => {
  const { t } = useI18n();
  const enabled = useUIStore((state) => state.agentComputerToolEnabled);
  const { status } = useComputerUsePage(enabled, 3000);
  const active = Boolean(
    enabled && status?.lease && status.lease.leaseUntil > Date.now() && !status.takeover.active && !status.emergencyStopped,
  );

  const stop = React.useCallback(() => {
    void computerUseApi.emergencyStop('Stopped from the overlay');
  }, []);

  React.useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') stop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, stop]);

  if (!active) return null;

  return (
    <div role="status" className="oc-computer-overlay pointer-events-none fixed inset-x-0 bottom-6 z-[130] flex justify-center">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-border bg-popover/80 py-1.5 ps-3.5 pe-1.5 shadow-lg backdrop-blur-xl">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
        <span className="typography-ui-label text-foreground">{t('computerUse.overlay.active')}</span>
        <button
          type="button"
          onClick={stop}
          className="inline-flex h-7 items-center gap-1 rounded-full bg-interactive-hover px-3 typography-ui-label text-foreground hover:bg-interactive-hover/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name="stop-circle" className="size-3.5" />
          {t('computerUse.overlay.stop')}
        </button>
      </div>
    </div>
  );
};
