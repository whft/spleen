import React from 'react';
import { startInterval } from '@/lib/timing/interval';

export function useLiveTick(enabled: boolean, intervalMs = 1000): number {
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    return startInterval(intervalMs, () => {
      setNow(Date.now());
    });
  }, [enabled, intervalMs]);

  return now;
}

export function useIntervalCallback(enabled: boolean, intervalMs: number, onTick: () => void): void {
  const tickRef = React.useRef(onTick);
  tickRef.current = onTick;

  React.useEffect(() => {
    if (!enabled) return;
    return startInterval(intervalMs, () => {
      tickRef.current();
    });
  }, [enabled, intervalMs]);
}
