import React from 'react';

import { BotTaskReceiptCard } from '@/components/bots/BotTaskReceiptCard';
import { useBotModelStatus } from '@/components/bots/useBotModelStatus';
import { useProjectsInSidebarOrder } from '@/components/session/sidebar/list/useProjectsInSidebarOrder';
import {
  SETTINGS_DESCRIPTION_CLASS,
  SettingsSection,
  SettingsStackedField,
} from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useSettingsDirectory } from '@/hooks/useSettingsDirectory';
import { botCanRun } from '@/lib/bots/modelStatus';
import type { BotProfile } from '@/lib/bots/profile';
import { startBotTask, type BotTaskFailure, type BotTaskOutcome } from '@/lib/bots/startTask';
import { BOT_TASK_MAX } from '@/lib/bots/task';
import { botTaskRuntime } from '@/lib/bots/taskRuntime';
import { useI18n, type I18nKey } from '@/lib/i18n';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useUIStore } from '@/stores/useUIStore';
import { useSessionUIStore } from '@/sync/session-ui-store';

interface BotTaskProps {
  profile: BotProfile | undefined;
  dirty: boolean;
}

const FAILURE_KEY = {
  'not-ready': 'bots.task.notReady',
  'empty-task': 'bots.task.prompt',
  busy: 'bots.task.starting',
  'create-failed': 'bots.task.createFailed',
  'send-failed': 'bots.task.sendFailed',
  unverified: 'bots.task.unverified',
} as const satisfies Record<BotTaskFailure, I18nKey>;

export const BotTask: React.FC<BotTaskProps> = ({ profile, dirty }) => {
  const { t } = useI18n();
  const status = useBotModelStatus(profile?.model ?? null);
  const settingsDirectory = useSettingsDirectory();
  const projects = useProjectsInSidebarOrder(useProjectsStore((state) => state.projects));
  const [projectId, setProjectId] = React.useState<string | null>(null);
  const [task, setTask] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [outcome, setOutcome] = React.useState<BotTaskOutcome | null>(null);

  const project = projects.find((entry) => entry.id === projectId)
    ?? projects.find((entry) => entry.path === settingsDirectory)
    ?? projects[0];
  const blocker: I18nKey | null = !profile || dirty
    ? 'bots.task.saveFirst'
    : !botCanRun(status)
      ? 'bots.task.notReady'
      : !project
        ? 'bots.task.noProject'
        : null;
  const canRun = blocker === null && task.trim().length > 0 && !running;

  const run = async () => {
    if (!profile || !project || !canRun) return;
    setRunning(true);
    const result = await startBotTask({ profile, status, projectPath: project.path, task }, botTaskRuntime);
    setRunning(false);
    if (!result.ok && result.reason === 'busy') return;
    setOutcome(result);
    if (result.ok) setTask('');
  };

  const openSession = (sessionId: string, directory: string) => {
    useSessionUIStore.getState().setCurrentSession(sessionId, directory);
    useUIStore.getState().setSettingsDialogOpen(false);
  };

  return (
    <SettingsSection title={t('bots.task.title')}>
      <div className="space-y-4">
        <SettingsStackedField label={t('bots.task.project')}>
          <Select
            value={project?.id ?? ''}
            onValueChange={(value) => value && setProjectId(value)}
            disabled={projects.length === 0}
          >
            <SelectTrigger className="w-full" aria-label={t('bots.task.project')}>
              <SelectValue>{project ? project.label?.trim() || project.path : ''}</SelectValue>
            </SelectTrigger>
            <SelectContent fitContent>
              {projects.map((entry) => (
                <SelectItem key={entry.id} value={entry.id} className="max-w-[24rem] truncate">
                  {entry.label?.trim() || entry.path}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsStackedField>
        <SettingsStackedField label={t('bots.task.prompt')} controlClassName="max-w-none">
          <Textarea
            value={task}
            maxLength={BOT_TASK_MAX}
            rows={4}
            onChange={(event) => setTask(event.target.value)}
            placeholder={t('bots.task.placeholder')}
            aria-label={t('bots.task.prompt')}
            className="min-h-[96px] w-full bg-transparent"
          />
        </SettingsStackedField>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" disabled={!canRun} onClick={() => void run()}>
            {running ? t('bots.task.starting') : t('bots.task.run')}
          </Button>
          <p className={SETTINGS_DESCRIPTION_CLASS} role="status">
            {blocker ? t(blocker) : outcome && !outcome.ok ? t(FAILURE_KEY[outcome.reason]) : ''}
          </p>
        </div>
        {outcome?.ok && profile ? (
          <BotTaskReceiptCard
            receipt={outcome.receipt}
            botName={profile.name.trim()}
            onOpenSession={() => openSession(outcome.receipt.sessionId, outcome.receipt.project)}
          />
        ) : null}
      </div>
    </SettingsSection>
  );
};
