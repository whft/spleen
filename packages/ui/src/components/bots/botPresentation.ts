import type { SettingsCardTone } from '@/components/sections/shared/SettingsCards';
import type { BotModelStatus } from '@/lib/bots/modelStatus';
import type { BotProfile } from '@/lib/bots/profile';

export const BOT_STATUS_TONE = {
  ready: 'success',
  unset: 'warning',
  checking: 'neutral',
  unavailable: 'error',
  'variant-missing': 'warning',
} as const satisfies Record<BotModelStatus['kind'], SettingsCardTone>;

export const BOT_STATUS_LABEL_KEY = {
  ready: 'bots.status.ready',
  unset: 'bots.status.unset',
  checking: 'bots.status.checking',
  unavailable: 'bots.status.unavailable',
  'variant-missing': 'bots.status.variantMissing',
} as const satisfies Record<BotModelStatus['kind'], `bots.status.${string}`>;

export const botModelLine = (model: BotProfile['model']): string | null => (
  model ? `${model.providerID}/${model.modelID}${model.variant ? `, ${model.variant}` : ''}` : null
);
