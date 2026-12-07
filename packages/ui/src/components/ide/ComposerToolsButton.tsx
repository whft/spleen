import React from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { IdeIcon } from './IdeIcon';
import { PixelBeeSprite } from '@/components/swarm/PixelBeeSprite';
import { SPLEEN_BUILTIN_PLUGINS } from '@/lib/ide/spleenPlugins';
import { useIdeStore } from '@/stores/useIdeStore';
import { useInputStore } from '@/sync/input-store';

interface ComposerToolsButtonProps {
  footerIconButtonClass: string;
}

export const ComposerToolsButton: React.FC<ComposerToolsButtonProps> = ({ footerIconButtonClass }) => {
  const disabledPluginIds = useIdeStore((s) => s.disabledPluginIds);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setIntegrationsTab = useIdeStore((s) => s.setIntegrationsTab);

  const enabledPlugins = React.useMemo(
    () => SPLEEN_BUILTIN_PLUGINS.filter((plugin) => !disabledPluginIds.includes(plugin.id)),
    [disabledPluginIds],
  );

  const insertToken = (token: string) => {
    useInputStore.getState().setPendingInputText(`${token} `);
  };

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="composer-tools-trigger"
              aria-label="Tools and Plugins"
              onMouseDown={(e) => e.preventDefault()}
              className={footerIconButtonClass}
            >
              <IdeIcon name="tools" size={16} />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Plugins &amp; Commands (@ /)</TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="start" side="top" className="max-h-[380px] w-72 overflow-y-auto rounded-2xl p-1.5">
        <DropdownMenuLabel className="typography-micro text-muted-foreground">
          Capabilities &amp; Plugins (@mention)
        </DropdownMenuLabel>
        {enabledPlugins.map((plugin) => (
          <DropdownMenuItem
            key={plugin.id}
            onSelect={() => insertToken(`@${plugin.mention}`)}
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 cursor-pointer"
          >
            <IdeIcon name={plugin.icon} size={15} className="text-primary" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate typography-ui-label font-medium text-foreground">
                  {plugin.displayName}
                </span>
                <span className="font-mono text-[10px] text-primary">@{plugin.mention}</span>
              </div>
              <div className="truncate typography-micro text-muted-foreground">
                {plugin.shortDescription}
              </div>
            </div>
          </DropdownMenuItem>
        ))}

        <DropdownMenuSeparator />
        <DropdownMenuLabel className="typography-micro text-muted-foreground">
          Workflow Commands
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => insertToken('/swarm')}
          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-mono typography-micro font-medium text-[#58a6ff]">
            <PixelBeeSprite state="coding" size={15} />
            <span>/swarm</span>
          </span>
          <span className="typography-micro text-muted-foreground">Parallel bee agents</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => insertToken('/plan')}
          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 cursor-pointer"
        >
          <span className="font-mono typography-micro text-foreground">/plan</span>
          <span className="typography-micro text-muted-foreground">Step-by-step plan</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => insertToken('/goal')}
          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 cursor-pointer"
        >
          <span className="font-mono typography-micro text-foreground">/goal</span>
          <span className="typography-micro text-muted-foreground">Autonomous goal</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => insertToken('/loop')}
          className="flex items-center justify-between rounded-xl px-2.5 py-1.5 cursor-pointer"
        >
          <span className="font-mono typography-micro text-foreground">/loop</span>
          <span className="typography-micro text-muted-foreground">Recurring automation</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            setIntegrationsTab('plugins');
            setActiveSpace('integrations');
          }}
          className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 cursor-pointer text-primary"
        >
          <IdeIcon name="plugins" size={14} />
          <span className="typography-micro font-medium">Manage Plugins…</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
