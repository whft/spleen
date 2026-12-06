import React from 'react';

import { BotEditor } from '@/components/bots/BotEditor';
import { BOT_STATUS_LABEL_KEY, BOT_STATUS_TONE, botModelLine } from '@/components/bots/botPresentation';
import { BotSprite } from '@/components/bots/BotSprite';
import { useBotModelStatus } from '@/components/bots/useBotModelStatus';
import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';
import { SettingsAddCard, SettingsCard, SettingsCardPill, SETTINGS_CARD_GRID_CLASS } from '@/components/sections/shared/SettingsCards';
import { SETTINGS_DESCRIPTION_CLASS } from '@/components/sections/shared/SettingsSection';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { BOT_PROFILES_MAX, createBotId, newBotDraft, type BotProfile } from '@/lib/bots/profile';
import { useI18n } from '@/lib/i18n';
import { useBotsStore } from '@/stores/useBotsStore';

const firstLine = (text: string): string | undefined => text.split('\n').find((line) => line.trim().length > 0)?.trim();

const BotCard: React.FC<{ profile: BotProfile; onOpen: () => void; onDelete: () => void }> = ({ profile, onOpen, onDelete }) => {
  const { t } = useI18n();
  const status = useBotModelStatus(profile.model);
  return (
    <SettingsCard
      icon={<BotSprite sprite={profile.sprite} label="" className="size-8" />}
      title={profile.name}
      subtitle={botModelLine(profile.model) ?? t('bots.card.noModel')}
      description={firstLine(profile.instructions)}
      badges={<SettingsCardPill tone={BOT_STATUS_TONE[status.kind]}>{t(BOT_STATUS_LABEL_KEY[status.kind])}</SettingsCardPill>}
      onOpen={onOpen}
      actionsLabel={t('bots.card.actions')}
      actions={[
        { label: t('bots.card.edit'), icon: 'edit', onSelect: onOpen },
        { label: t('bots.delete.action'), icon: 'delete-bin', destructive: true, onSelect: onDelete },
      ]}
    />
  );
};

export const BotsPage: React.FC = () => {
  const { t } = useI18n();
  const { confirm, dialog: confirmDialog } = useConfirmDialog();
  const profiles = useBotsStore((state) => state.profiles);
  const loaded = useBotsStore((state) => state.loaded);
  const remove = useBotsStore((state) => state.remove);
  const [editing, setEditing] = React.useState<BotProfile | null>(null);

  if (editing) {
    return (
      <SettingsPageLayout title={t('settings.page.bots.title')} namedBySidebar showSaveStatus>
        <BotEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} />
      </SettingsPageLayout>
    );
  }

  const handleDelete = async (profile: BotProfile) => {
    const approved = await confirm({
      title: t('bots.delete.title', { name: profile.name }),
      message: t('bots.delete.message'),
      action: t('bots.delete.action'),
      destructive: true,
    });
    if (approved) await remove(profile.id);
  };

  return (
    <SettingsPageLayout title={t('settings.page.bots.title')} namedBySidebar showSaveStatus>
      <div className={SETTINGS_CARD_GRID_CLASS}>
        {profiles.length < BOT_PROFILES_MAX ? (
          <SettingsAddCard
            label={t('bots.grid.new')}
            hint={t('bots.grid.newHint')}
            settingsItem="bots.new"
            onClick={() => setEditing(newBotDraft(createBotId(), Date.now(), profiles.length))}
          />
        ) : null}
        {profiles.map((profile) => (
          <BotCard key={profile.id} profile={profile} onOpen={() => setEditing(profile)} onDelete={() => void handleDelete(profile)} />
        ))}
      </div>
      {loaded && profiles.length === 0 ? (
        <p className={`${SETTINGS_DESCRIPTION_CLASS} mt-4`}>{t('bots.grid.empty')}</p>
      ) : null}
      {confirmDialog}
    </SettingsPageLayout>
  );
};
