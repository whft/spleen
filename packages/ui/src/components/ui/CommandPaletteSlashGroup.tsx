import React from 'react';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { useDeviceInfo } from '@/lib/device';
import { isVSCodeRuntime } from '@/lib/desktop';
import { commandAvailability, SPLEEN_COMMANDS } from '@/lib/commands/registry';
import { commandDescription, commandKindLabel } from '@/lib/commands/present';
import { runStatusCommand, runStopCommand } from '@/lib/commands/runtimeCommands';
import { getSessionLiveActivity } from '@/sync/session-actions';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { useConfigStore } from '@/stores/useConfigStore';
import { useUIStore } from '@/stores/useUIStore';
import { matchesWordStarts } from './commandPaletteMatches';

interface SlashCommandGroupProps {
  query: string;
  setQuery: (query: string) => void;
  run: (fn: () => void | boolean | Promise<void>) => () => void;
}

export const SlashCommandGroup: React.FC<SlashCommandGroupProps> = ({ query, setQuery, run }) => {
  const { t } = useI18n();
  const { isMobile } = useDeviceInfo();
  const currentSessionId = useSessionUIStore((s) => s.currentSessionId);
  const currentSessionDirectory = useSessionUIStore((s) => s.currentSessionDirectory);
  const hasNewSessionDraft = useSessionUIStore((s) => Boolean(s.newSessionDraft?.open));
  const term = query.trimStart().slice(1).trim();
  const turnRunning = currentSessionId ? getSessionLiveActivity(currentSessionId) !== 'idle' : false;

  const entries = React.useMemo(() => {
    const context = { hasSession: Boolean(currentSessionId), hasDraft: hasNewSessionDraft, turnRunning, fullLayout: !isMobile && !isVSCodeRuntime() };
    const rows = SPLEEN_COMMANDS.flatMap((command) => {
      const description = commandDescription(t, command);
      if (term && !matchesWordStarts(`${command.name} ${command.aliases.join(' ')} ${description}`, term)) return [];
      const availability = commandAvailability(command, context);
      const onSelect = () => {
        if (command.id === 'spleen.help') {
          setQuery('/');
          return;
        }
        run(() => {
          const model = useConfigStore.getState();
          const target = {
            sessionId: currentSessionId,
            directory: currentSessionDirectory,
            model: model.currentProviderId && model.currentModelId ? `${model.currentProviderId}/${model.currentModelId}` : null,
          };
          if (command.id === 'spleen.status') return runStatusCommand(t, target);
          if (command.id === 'spleen.stop') return void runStopCommand(t, target);
          const ui = useUIStore.getState();
          ui.setSettingsDialogOpen(false);
          ui.closeMainSurfaces();
          useInputStore.getState().setPendingInputText(command.name, 'slash-command');
        })();
      };
      return [{
        id: `slash:${command.id}`,
        title: `/${command.name}`,
        unavailableReason: availability.available ? undefined : t(availability.reasonKey),
        detail: availability.available ? `${commandKindLabel(t, command)} · ${description}` : t(availability.reasonKey),
        onSelect,
      }];
    });
    const leads = (title: string) => (term && title.slice(1).startsWith(term.toLowerCase()) ? 0 : 1);
    return rows.sort((a, b) => Number(Boolean(a.unavailableReason)) - Number(Boolean(b.unavailableReason)) || leads(a.title) - leads(b.title));
  }, [term, currentSessionId, currentSessionDirectory, hasNewSessionDraft, turnRunning, isMobile, run, setQuery, t]);

  if (entries.length === 0) return null;
  return (
    <CommandGroup heading={t('commands.palette.group')}>
      {entries.map((entry) => (
        <CommandItem key={entry.id} value={entry.id} disabled={Boolean(entry.unavailableReason)} onSelect={entry.onSelect}>
          <Icon name="terminal-box" className="me-2 h-4 w-4" />
          <span className="shrink-0 truncate">{entry.title}</span>
          <span dir="auto" className="min-w-0 flex-1 truncate text-muted-foreground typography-meta">{entry.detail}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
};
