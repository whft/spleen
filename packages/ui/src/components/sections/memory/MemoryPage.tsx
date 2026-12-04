import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';
import {
  SETTINGS_DESCRIPTION_CLASS,
  SETTINGS_SELECT_ROW_TRIGGER_CLASS,
  SettingsFieldRow,
  SettingsSection,
} from '@/components/sections/shared/SettingsSection';
import type { AgentMemoryEntry, AgentMemoryScope } from '@/lib/agentMemoryApi';
import { useI18n } from '@/lib/i18n';
import { useAgentMemoryStore } from '@/stores/useAgentMemoryStore';
import { useProjectsStore } from '@/stores/useProjectsStore';

const MemoryRow: React.FC<{
  entry: AgentMemoryEntry;
  onTogglePin: () => void;
  onForget: () => void;
}> = ({ entry, onTogglePin, onForget }) => {
  const { t } = useI18n();
  return (
    <div className="oc-settings-row flex items-start gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate typography-ui-label font-medium text-foreground" dir="auto" title={entry.title}>
            {entry.title}
          </span>
          {entry.pinned ? <Icon name="pushpin" className="size-3.5 shrink-0 text-muted-foreground" /> : null}
        </div>
        <p className="line-clamp-2 whitespace-pre-wrap break-words typography-meta text-muted-foreground" dir="auto">
          {entry.body}
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t(entry.pinned ? 'rightSidebar.contextNotesTodo.memory.actions.unpin' : 'rightSidebar.contextNotesTodo.memory.actions.pin')}
        title={t(entry.pinned ? 'rightSidebar.contextNotesTodo.memory.actions.unpin' : 'rightSidebar.contextNotesTodo.memory.actions.pin')}
        onClick={onTogglePin}
      >
        <Icon name={entry.pinned ? 'pushpin-2-fill' : 'pushpin-2'} className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('rightSidebar.contextNotesTodo.memory.actions.delete')}
        title={t('rightSidebar.contextNotesTodo.memory.actions.delete')}
        onClick={onForget}
      >
        <Icon name="delete-bin" className="size-4" />
      </Button>
    </div>
  );
};

export const MemoryPage: React.FC = () => {
  const { t } = useI18n();
  const projects = useProjectsStore((state) => state.projects);
  const activeProject = useProjectsStore((state) => state.getActiveProject());
  const [projectPath, setProjectPath] = React.useState<string | null>(activeProject?.path ?? projects[0]?.path ?? null);

  const loaded = useAgentMemoryStore((state) => state.loaded);
  const disabled = useAgentMemoryStore((state) => state.disabled);
  const globalEntries = useAgentMemoryStore((state) => state.global);
  const projectEntries = useAgentMemoryStore((state) => (state.projectPath === projectPath ? state.project : []));
  const load = useAgentMemoryStore((state) => state.load);
  const saveEntry = useAgentMemoryStore((state) => state.saveEntry);
  const deleteEntry = useAgentMemoryStore((state) => state.deleteEntry);

  React.useEffect(() => {
    void load(projectPath);
  }, [load, projectPath]);

  const togglePin = async (scope: AgentMemoryScope, entry: AgentMemoryEntry) => {
    if (!await saveEntry(scope, entry.id, { pinned: !entry.pinned })) {
      toast.error(t('rightSidebar.contextNotesTodo.memory.toast.saveFailed'));
    }
  };

  const forget = async (scope: AgentMemoryScope, entry: AgentMemoryEntry) => {
    if (!await deleteEntry(scope, entry.id, projectPath)) {
      toast.error(t('rightSidebar.contextNotesTodo.memory.toast.deleteFailed'));
    }
  };

  const list = (scope: AgentMemoryScope, entries: AgentMemoryEntry[]) => (
    entries.length === 0 ? (
      <p className={SETTINGS_DESCRIPTION_CLASS}>{t('settings.page.memory.empty')}</p>
    ) : (
      <div>
        {[...entries].sort((a, b) => Number(b.pinned === true) - Number(a.pinned === true)).map((entry) => (
          <MemoryRow
            key={entry.id}
            entry={entry}
            onTogglePin={() => void togglePin(scope, entry)}
            onForget={() => void forget(scope, entry)}
          />
        ))}
      </div>
    )
  );

  return (
    <SettingsPageLayout title={t('settings.page.memory.title')} description={t('settings.page.memory.description')}>
      {disabled ? (
        <p className={SETTINGS_DESCRIPTION_CLASS}>{t('settings.page.memory.disabled')}</p>
      ) : !loaded ? null : (
        <>
          <SettingsSection title={t('settings.page.memory.global')}>
            {list('global', globalEntries)}
          </SettingsSection>
          <SettingsSection title={t('settings.page.memory.project')}>
            {projects.length === 0 ? (
              <p className={SETTINGS_DESCRIPTION_CLASS}>{t('settings.page.memory.noProjects')}</p>
            ) : (
              <>
                <SettingsFieldRow label={t('settings.page.memory.projectPicker')}>
                  <Select value={projectPath ?? ''} onValueChange={(value) => setProjectPath(value || null)}>
                    <SelectTrigger aria-label={t('settings.page.memory.projectPicker')} className={SETTINGS_SELECT_ROW_TRIGGER_CLASS}>
                      <SelectValue>
                        {projects.find((project) => project.path === projectPath)?.label ?? projectPath}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.path}>{project.label ?? project.path}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingsFieldRow>
                {list('project', projectEntries)}
              </>
            )}
          </SettingsSection>
        </>
      )}
    </SettingsPageLayout>
  );
};
