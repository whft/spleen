import React from 'react';

import { BotPreview } from '@/components/bots/BotPreview';
import { BotSprite } from '@/components/bots/BotSprite';
import { BotTask } from '@/components/bots/BotTask';
import { useBotModelStatus } from '@/components/bots/useBotModelStatus';
import { ModelSelector } from '@/components/sections/agents/ModelSelector';
import { SettingsBackButton } from '@/components/sections/shared/SettingsCards';
import {
  SETTINGS_DESCRIPTION_CLASS,
  SettingsChipGroup,
  SettingsSection,
  SettingsStackedField,
} from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { useSettingsDirectory } from '@/hooks/useSettingsDirectory';
import {
  BOT_INSTRUCTIONS_MAX,
  BOT_NAME_MAX,
  BOT_PALETTE_COUNT,
  BOT_CREATURES,
  botProfileContentEquals,
  validateBotProfile,
  type BotProfile,
} from '@/lib/bots/profile';
import { SPRITE_PALETTES } from '@/lib/bots/sprites';
import { useI18n } from '@/lib/i18n';
import { modelVariantNames } from '@/lib/modelVariants';
import { cn } from '@/lib/utils';
import { selectKnownCatalogModel, useConfigStore } from '@/stores/useConfigStore';
import { useBotsStore } from '@/stores/useBotsStore';
import { useUIStore } from '@/stores/useUIStore';

interface BotEditorProps {
  initial: BotProfile;
  onClose: () => void;
}

const PICK_CLASS = 'oc-tile-inset flex size-11 items-center justify-center rounded-[10px] p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--interactive-focus-ring)]';

export const BotEditor: React.FC<BotEditorProps> = ({ initial, onClose }) => {
  const { t } = useI18n();
  const { confirm, dialog: confirmDialog } = useConfirmDialog();
  const directory = useSettingsDirectory() ?? undefined;
  const stored = useBotsStore((state) => state.profiles.find((profile) => profile.id === initial.id));
  const save = useBotsStore((state) => state.save);
  const remove = useBotsStore((state) => state.remove);
  const setSettingsPage = useUIStore((state) => state.setSettingsPage);
  const [draft, setDraft] = React.useState<BotProfile>(initial);
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const status = useBotModelStatus(draft.model);
  const catalogModel = useConfigStore((state) => (
    draft.model ? selectKnownCatalogModel(state, draft.model.providerID, draft.model.modelID) : undefined
  ));
  const hasProviders = useConfigStore((state) => state.providers.length > 0);

  const problem = validateBotProfile(draft);
  const dirty = !stored || !botProfileContentEquals(stored, draft);
  const variants = React.useMemo(() => modelVariantNames(catalogModel), [catalogModel]);

  const patch = React.useCallback((change: Partial<BotProfile>) => {
    setSaveFailed(false);
    setDraft((current) => ({ ...current, ...change }));
  }, []);

  const handleSave = async () => {
    if (problem || saving) return;
    setSaving(true);
    setSaveFailed(false);
    const ok = await save(draft);
    setSaving(false);
    if (!ok) setSaveFailed(true);
  };

  const handleBack = async () => {
    if (dirty && (stored || draft.name.trim() || draft.instructions)) {
      const discard = await confirm({
        title: t('bots.discard.title'),
        message: t('bots.discard.message'),
        action: t('bots.discard.action'),
        destructive: true,
      });
      if (!discard) return;
    }
    onClose();
  };

  const handleDelete = async () => {
    const approved = await confirm({
      title: t('bots.delete.title', { name: draft.name.trim() || t('bots.preview.unnamed') }),
      message: t('bots.delete.message'),
      action: t('bots.delete.action'),
      destructive: true,
    });
    if (approved && await remove(draft.id)) onClose();
  };

  const modelName = draft.model ? `${draft.model.providerID}/${draft.model.modelID}` : '';
  const reasoningOptions = [
    { value: '', label: t('bots.model.reasoningDefault') },
    ...variants.map((variant) => ({ value: variant, label: variant })),
  ];

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <SettingsBackButton label={t('bots.editor.back')} onClick={() => void handleBack()} />
        <h2 className="min-w-0 flex-1 truncate typography-ui-header font-semibold text-foreground">
          {draft.name.trim() || t('bots.editor.newTitle')}
        </h2>
        {stored ? (
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => void handleDelete()}>
            {t('bots.delete.action')}
          </Button>
        ) : null}
        <Button size="sm" disabled={!dirty || problem !== null || saving} onClick={() => void handleSave()}>
          {t('bots.editor.save')}
        </Button>
      </div>
      <p className={cn(SETTINGS_DESCRIPTION_CLASS, 'mb-4 min-h-5')} role="status">
        {saveFailed ? t('bots.editor.saveFailed') : problem === 'name-empty' && dirty ? t('bots.editor.nameRequired') : ''}
      </p>

      <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0">
          <SettingsSection title={t('bots.identity.title')}>
            <div className="space-y-4">
              <SettingsStackedField label={t('bots.identity.name')}>
                <Input
                  value={draft.name}
                  maxLength={BOT_NAME_MAX}
                  onChange={(event) => patch({ name: event.target.value })}
                  placeholder={t('bots.identity.namePlaceholder')}
                  aria-label={t('bots.identity.name')}
                />
              </SettingsStackedField>
              <SettingsStackedField label={t('bots.identity.sprite')} controlClassName="max-w-none flex-wrap">
                <div role="radiogroup" aria-label={t('bots.identity.sprite')} className="flex flex-wrap gap-2">
                  {BOT_CREATURES.map((creature) => {
                    const selected = draft.sprite.creature === creature;
                    return (
                      <button
                        key={creature}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={t(`bots.creature.${creature}`)}
                        title={t(`bots.creature.${creature}`)}
                        onClick={() => patch({ sprite: { ...draft.sprite, creature } })}
                        className={cn(PICK_CLASS, selected && 'ring-2 ring-[var(--interactive-focus-ring)]')}
                      >
                        <BotSprite sprite={{ creature, palette: draft.sprite.palette }} label="" />
                      </button>
                    );
                  })}
                </div>
              </SettingsStackedField>
              <SettingsStackedField label={t('bots.identity.palette')} controlClassName="max-w-none flex-wrap">
                <div role="radiogroup" aria-label={t('bots.identity.palette')} className="flex flex-wrap gap-2">
                  {Array.from({ length: BOT_PALETTE_COUNT }, (_, palette) => {
                    const selected = draft.sprite.palette === palette;
                    const label = t('bots.palette.option', { number: palette + 1 });
                    return (
                      <button
                        key={palette}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={label}
                        title={label}
                        onClick={() => patch({ sprite: { ...draft.sprite, palette } })}
                        className={cn(
                          'flex size-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--interactive-focus-ring)]',
                          selected && 'ring-2 ring-[var(--interactive-focus-ring)]',
                        )}
                      >
                        <span className="size-5 rounded-full" style={{ backgroundColor: SPRITE_PALETTES[palette]?.body }} />
                      </button>
                    );
                  })}
                </div>
              </SettingsStackedField>
            </div>
          </SettingsSection>

          <SettingsSection title={t('bots.personality.title')}>
            <SettingsStackedField label={t('bots.personality.label')} controlClassName="max-w-none">
              <Textarea
                value={draft.instructions}
                maxLength={BOT_INSTRUCTIONS_MAX}
                rows={7}
                onChange={(event) => patch({ instructions: event.target.value })}
                placeholder={t('bots.personality.placeholder')}
                aria-label={t('bots.personality.label')}
                className="min-h-[120px] w-full bg-transparent"
              />
            </SettingsStackedField>
            <p className="mt-1 text-end typography-micro tabular-nums text-muted-foreground">
              {t('bots.personality.count', { count: draft.instructions.length, max: BOT_INSTRUCTIONS_MAX })}
            </p>
          </SettingsSection>

          <SettingsSection title={t('bots.model.title')} info={t('bots.model.info')}>
            <div className="space-y-4">
              <SettingsStackedField label={t('bots.model.label')}>
                <ModelSelector
                  providerId={draft.model?.providerID ?? ''}
                  modelId={draft.model?.modelID ?? ''}
                  directory={directory}
                  className="w-full"
                  onChange={(providerID, modelID) => patch({
                    model: providerID && modelID ? { providerID, modelID, variant: null } : null,
                  })}
                />
              </SettingsStackedField>
              {draft.model && variants.length > 0 ? (
                <SettingsStackedField label={t('bots.model.reasoning')} controlClassName="max-w-none">
                  <SettingsChipGroup
                    aria-label={t('bots.model.reasoning')}
                    value={draft.model.variant ?? ''}
                    options={reasoningOptions}
                    onChange={(value) => draft.model && patch({ model: { ...draft.model, variant: value || null } })}
                  />
                </SettingsStackedField>
              ) : null}
              <p className={SETTINGS_DESCRIPTION_CLASS} role="status">
                {status.kind === 'unset' && !hasProviders ? t('bots.model.noProviders') : null}
                {status.kind === 'unset' && hasProviders ? t('bots.model.unset') : null}
                {status.kind === 'checking' ? t('bots.model.checking') : null}
                {status.kind === 'unavailable' ? t('bots.model.unavailable', { model: modelName }) : null}
                {status.kind === 'variant-missing' ? t('bots.model.variantMissing', { model: modelName, variant: status.variant }) : null}
              </p>
              {status.kind === 'unavailable' || (status.kind === 'unset' && !hasProviders) ? (
                <Button variant="outline" size="sm" onClick={() => setSettingsPage('providers')}>
                  {t('bots.model.openProviders')}
                </Button>
              ) : null}
            </div>
          </SettingsSection>

          <BotTask profile={stored} dirty={dirty} />
        </div>

        <aside className="min-w-0 @3xl:sticky @3xl:top-4 @3xl:self-start" aria-label={t('bots.preview.label')}>
          <BotPreview profile={draft} status={status} />
        </aside>
      </div>
      {confirmDialog}
    </>
  );
};
