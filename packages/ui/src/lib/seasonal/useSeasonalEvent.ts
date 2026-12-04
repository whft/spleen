import React from 'react';

import { useUIStore } from '@/stores/useUIStore';

import { activeSeasonalEvent, type SeasonalEvent } from './events';

const previewArgs = (): [Date, string?] | null => {
  if (!import.meta.env.DEV) return null;
  const params = new URLSearchParams(globalThis.location?.search ?? '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.get('seasonalDate') ?? '');
  if (!match) return null;
  return [new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12), params.get('seasonalZone') ?? undefined];
};

export const useSeasonalEvent = (): SeasonalEvent | null => {
  const enabled = useUIStore((state) => state.seasonalEffects);
  const [event] = React.useState(() => {
    const preview = previewArgs();
    return preview ? activeSeasonalEvent(...preview) : activeSeasonalEvent(new Date());
  });
  return enabled ? event : null;
};
