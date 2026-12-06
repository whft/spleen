import React from 'react';

import { BotSprite } from '@/components/bots/BotSprite';
import { BOT_STATUS_LABEL_KEY, BOT_STATUS_TONE, botModelLine } from '@/components/bots/botPresentation';
import { SettingsCardPill } from '@/components/sections/shared/SettingsCards';
import type { BotModelStatus } from '@/lib/bots/modelStatus';
import type { BotProfile } from '@/lib/bots/profile';
import { useI18n } from '@/lib/i18n';

interface BotPreviewProps {
  profile: Pick<BotProfile, 'name' | 'sprite' | 'model'>;
  status: BotModelStatus;
}

export const BotPreview: React.FC<BotPreviewProps> = ({ profile, status }) => {
  const { t } = useI18n();
  const name = profile.name.trim() || t('bots.preview.unnamed');
  const modelLine = botModelLine(profile.model);
  return (
    <div className="space-y-4">
      <div className="oc-tile flex flex-col items-center gap-3 rounded-xl px-4 py-6 text-center">
        <span className="oc-tile-inset flex size-28 items-center justify-center rounded-2xl p-3">
          <BotSprite sprite={profile.sprite} label={name} />
        </span>
        <div className="min-w-0 max-w-full">
          <div className="truncate text-sm font-semibold text-foreground" title={name}>{name}</div>
          <div className="mt-0.5 truncate font-mono typography-micro text-muted-foreground" title={modelLine ?? undefined}>
            {modelLine ?? t('bots.card.noModel')}
          </div>
        </div>
        <SettingsCardPill tone={BOT_STATUS_TONE[status.kind]}>{t(BOT_STATUS_LABEL_KEY[status.kind])}</SettingsCardPill>
      </div>
      <div className="space-y-1.5 px-1">
        <div className="typography-ui-label font-medium text-foreground">{t('bots.today.title')}</div>
        <ul className="space-y-1 typography-meta text-muted-foreground">
          <li>{t('bots.today.saves')}</li>
          <li>{t('bots.today.tasks')}</li>
          <li>{t('bots.today.limits')}</li>
        </ul>
      </div>
    </div>
  );
};
