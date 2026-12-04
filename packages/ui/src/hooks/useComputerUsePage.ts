import React from 'react';
import { computerUseApi, type ComputerUseStatus } from '@/lib/computer-use/api';

export function useComputerUsePage(active: boolean, intervalMs = 0) {
  const [status, setStatus] = React.useState<ComputerUseStatus | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    try {
      setStatus(await computerUseApi.getStatus());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  React.useEffect(() => {
    if (!active) return;
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    const timer = intervalMs > 0
      ? window.setInterval(() => { if (!document.hidden) void refresh(); }, intervalMs)
      : null;
    return () => {
      window.removeEventListener('focus', onFocus);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [active, intervalMs, refresh]);

  return { status, error, refresh };
}
