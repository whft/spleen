import React from 'react';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { IdeIcon, type IdeIconName } from './IdeIcon';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';

interface PaletteAction {
  id: string;
  label: string;
  icon: IdeIconName;
  shortcut?: string;
  run: () => void;
}

const SPACE_ITEMS: ReadonlyArray<{ id: IdeSpaceId; label: string; icon: IdeIconName; shortcut: string }> = [
  { id: 'home', label: 'Go to Home', icon: 'home', shortcut: 'Alt+1' },
  { id: 'conversations', label: 'Go to Conversations', icon: 'chat', shortcut: 'Alt+2' },
  { id: 'projects', label: 'Go to Projects & Diffs', icon: 'projects', shortcut: 'Alt+3' },
  { id: 'agents', label: 'Go to Agent Studio (Swarm)', icon: 'tools', shortcut: 'Alt+4' },
  { id: 'plans', label: 'Go to Plans & Automations', icon: 'automations', shortcut: 'Alt+5' },
  { id: 'computer', label: 'Go to Computer Use', icon: 'computer', shortcut: 'Alt+6' },
  { id: 'research', label: 'Go to Deep Research', icon: 'research', shortcut: 'Alt+7' },
  { id: 'instructions', label: 'Go to Instructions Studio', icon: 'instructions', shortcut: 'Alt+8' },
  { id: 'integrations', label: 'Go to Plugins & Providers', icon: 'plugins', shortcut: 'Alt+9' },
  { id: 'settings', label: 'Go to Settings', icon: 'settings', shortcut: 'Alt+0' },
];

export const IdeCommandPaletteGroup: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setIntegrationsTab = useIdeStore((s) => s.setIntegrationsTab);
  const setModelBrowserOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const toggleWorkspacePane = useIdeStore((s) => s.toggleWorkspacePane);
  const openWorkspacePaneTab = useIdeStore((s) => s.openWorkspacePaneTab);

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
        id: 'ide-action:plugins-hub',
        label: 'Open Plugins & Capabilities Hub',
        icon: 'plugins',
        run: () => {
          setIntegrationsTab('plugins');
          setActiveSpace('integrations');
        },
      },
      {
        id: 'ide-action:discord-reader',
        label: 'Open Discord Reader (Right Dock)',
        icon: 'discord',
        run: () => openWorkspacePaneTab('discord'),
      },
      {
        id: 'ide-action:uc-reader',
        label: 'Open UnknownCheats Reader (Right Dock)',
        icon: 'unknowncheats',
        run: () => openWorkspacePaneTab('unknowncheats'),
      },
      {
        id: 'ide-action:browser-pane',
        label: 'Open Workspace Browser (Right Dock)',
        icon: 'browser',
        run: () => openWorkspacePaneTab('browser'),
      },
      {
        id: 'ide-action:model-browser',
        label: 'Open Model & Provider Browser',
        icon: 'models',
        shortcut: 'Ctrl+Shift+M',
        run: () => setModelBrowserOpen(true),
      },
      {
        id: 'ide-action:toggle-split-pane',
        label: 'Toggle Right Split Workspace Pane',
        icon: 'workspace',
        shortcut: 'Ctrl+Shift+E',
        run: () => toggleWorkspacePane(),
      },
    ],
    [openWorkspacePaneTab, setActiveSpace, setIntegrationsTab, setModelBrowserOpen, toggleWorkspacePane],
  );

  return (
    <CommandGroup heading="Spaces, Plugins &amp; Readers">
      {actions.map((action) => (
        <CommandItem
          key={action.id}
          value={`${action.id} ${action.label}`}
          onSelect={() => {
            onClose();
            action.run();
          }}
        >
          <IdeIcon name={action.icon} size={15} className="me-2 text-muted-foreground" />
          <span className="flex-1 truncate">{action.label}</span>
          {action.shortcut ? (
            <span className="ms-2 font-mono typography-micro text-muted-foreground">{action.shortcut}</span>
          ) : null}
        </CommandItem>
      ))}
    </CommandGroup>
  );
};
