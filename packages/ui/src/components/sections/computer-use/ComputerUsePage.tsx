import React from 'react';

import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';
import { SETTINGS_DESCRIPTION_CLASS } from '@/components/sections/shared/SettingsSection';
import { ComputerUsePanel } from '@/components/views/computer-use/ComputerUsePanel';
import { useComputerUsePage } from '@/hooks/useComputerUsePage';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';

export const ComputerUsePage: React.FC = () => {
  const { t } = useI18n();
  const enabled = useUIStore((state) => state.agentComputerToolEnabled);
  const { status, error, refresh } = useComputerUsePage(true);

  return (
    <SettingsPageLayout title={t('settings.page.computerUse.title')} description={t('settings.page.computerUse.description')}>
      {enabled ? null : <p className={SETTINGS_DESCRIPTION_CLASS}>{t('settings.page.computerUse.off')}</p>}
      {error ? <p className={SETTINGS_DESCRIPTION_CLASS}>{error}</p> : null}
      <ComputerUsePanel status={status} onRefresh={refresh} />
    </SettingsPageLayout>
  );
};
