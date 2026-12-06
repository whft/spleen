import React from 'react';

import { useSettingsDirectory } from '@/hooks/useSettingsDirectory';
import { resolveBotModelStatus, type BotModelStatus } from '@/lib/bots/modelStatus';
import type { BotModelChoice } from '@/lib/bots/profile';
import { selectCatalogLoadedForDirectory, selectProvidersForDirectory, useConfigStore } from '@/stores/useConfigStore';

export const useBotModelStatus = (model: BotModelChoice | null): BotModelStatus => {
  const directory = useSettingsDirectory() ?? undefined;
  const providers = useConfigStore((state) => selectProvidersForDirectory(state, directory));
  const catalogLoaded = useConfigStore((state) => selectCatalogLoadedForDirectory(state, 'models', directory));
  return React.useMemo(() => resolveBotModelStatus(model, providers, catalogLoaded), [catalogLoaded, model, providers]);
};
