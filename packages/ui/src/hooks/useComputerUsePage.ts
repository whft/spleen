import React from 'react';
import { computerUseApi, type ComputerUseStatus } from '@/lib/computer-use/api';
import { useUIStore } from '@/stores/useUIStore';

export function useComputerUsePage(isOpen: boolean) {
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
    if (!isOpen) return;
    void refresh();
    const onFocus = () => { void refresh(); };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') useUIStore.getState().setComputerUseOpen(false);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, refresh]);

  return { status, error, refresh };
}
