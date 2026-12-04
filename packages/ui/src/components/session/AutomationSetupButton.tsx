import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { startAutomationSetup } from './automationSetup';

export const AutomationSetupButton: React.FC<{ projectPath: string | undefined; onStarted: () => void }> = ({ projectPath, onStarted }) => {
  const { t } = useI18n();
  const [starting, setStarting] = React.useState(false);

  const start = async () => {
    if (!projectPath || starting) return;
    setStarting(true);
    try {
      const outcome = await startAutomationSetup({
        projectPath,
        title: t('sessions.scheduledTasks.dialog.actions.setupInChat'),
        prompt: t('sessions.scheduledTasks.dialog.setup.prompt'),
      });
      if (outcome.ok) onStarted();
      else toast.error(t('sessions.scheduledTasks.dialog.setup.failed'));
    } catch {
      toast.error(t('sessions.scheduledTasks.dialog.setup.failed'));
    } finally {
      setStarting(false);
    }
  };

  return (
    <Button variant="ghost" size="sm" className="ms-2" onClick={() => void start()} disabled={starting || !projectPath}>
      <Icon name="chat-4" className="me-1 h-4 w-4" /> {t('sessions.scheduledTasks.dialog.actions.setupInChat')}
    </Button>
  );
};
