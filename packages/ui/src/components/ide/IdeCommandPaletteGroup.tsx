import React from 'react';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';

interface PaletteAction {
  id: string;
  label: string;
  icon: IconName;
  shortcut?: string;
  run: () => void;
}

const SPACE_ITEMS: ReadonlyArray<{ id: IdeSpaceId; label: string; icon: IconName; shortcut: string }> = [
  { id: 'home', label: 'Go to Home', icon: 'home', shortcut: 'Alt+1' },
  { id: 'conversations', label: 'Go to Conversations', icon: 'chat-3', shortcut: 'Alt+2' },
  { id: 'projects', label: 'Go to Projects & Diffs', icon: 'folder-3', shortcut: 'Alt+3' },
  { id: 'agents', label: 'Go to Agent Studio (Swarm)', icon: 'ai-teams', shortcut: 'Alt+4' },
  { id: 'plans', label: 'Go to Plans & Automations', icon: 'calendar-schedule', shortcut: 'Alt+5' },
  { id: 'computer', label: 'Go to Computer & Browser', icon: 'computer', shortcut: 'Alt+6' },
  { id: 'research', label: 'Go to Deep Research', icon: 'compass-3', shortcut: 'Alt+7' },
  { id: 'instructions', label: 'Go to Instructions Studio', icon: 'file-edit', shortcut: 'Alt+8' },
  { id: 'integrations', label: 'Go to Plugins & Providers', icon: 'plug-2', shortcut: 'Alt+9' },
  { id: 'settings', label: 'Go to Settings', icon: 'settings-3', shortcut: 'Alt+0' },
];

export const IdeCommandPaletteGroup: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setModelBrowserOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const toggleWorkspacePane = useIdeStore((s) => s.toggleWorkspacePane);

  const actions: PaletteAction[] = React.useMemo(
    () => [
      ...SPACE_ITEMS.map((item) => ({
        id: `ide-space:${item.id}`,
        label: item.label,
        icon: item.icon,
        shortcut: item.shortcut,
        run: () => setActiveSpace(item.id),
      })),
      {
        id: 'ide-action:model-browser',
        label: 'Open Model & Provider Browser',
        icon: 'code',
        shortcut: 'Ctrl+Shift+M',
        run: () => setModelBrowserOpen(true),
      },
      {
        id: 'ide-action:toggle-split-pane',
        label: 'Toggle Right Split Workspace Pane',
        icon: 'layout-right',
        shortcut: 'Ctrl+Shift+E',
        run: () => toggleWorkspacePane(),
      },
    ],
    [setActiveSpace, setModelBrowserOpen, toggleWorkspacePane],
  );

  return (
    <CommandGroup heading="Spaces & Tools">
      {actions.map((action) => (
        <CommandItem
          key={action.id}
          value={`${action.id} ${action.label}`}
          onSelect={() => {
            onClose();
            action.run();
          }}
        >
          <Icon name={action.icon} className="me-2 size-4 text-muted-foreground" />
          <span className="flex-1 truncate">{action.label}</span>
          {action.shortcut ? (
            <span className="ms-2 font-mono typography-micro text-muted-foreground">{action.shortcut}</span>
          ) : null}
        </CommandItem>
      ))}
    </CommandGroup>
  );
};
