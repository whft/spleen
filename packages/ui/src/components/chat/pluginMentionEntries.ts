import { SPLEEN_BUILTIN_PLUGINS } from '@/lib/ide/spleenPlugins';
import type { IdeIconName } from '@/components/ide/IdeIcon';
import { filterVisibleAgents } from '@/stores/useAgentsStore';
import type { Agent } from '@/lib/opencode/model';

export interface MentionPluginEntry {
  name: string;
  displayName: string;
  description?: string;
  mode?: string | null;
  pluginIcon?: IdeIconName;
  isPlugin?: boolean;
}

export const buildMentionAgentEntries = (
  configAgents: readonly Agent[],
  disabledPluginIds: readonly string[],
  includePlugins: boolean,
): MentionPluginEntry[] => {
  const pluginEntries: MentionPluginEntry[] = includePlugins
    ? SPLEEN_BUILTIN_PLUGINS
      .filter((plugin) => !disabledPluginIds.includes(plugin.id))
      .map((plugin) => ({
        name: plugin.mention,
        displayName: plugin.displayName,
        description: plugin.shortDescription,
        mode: 'plugin',
        pluginIcon: plugin.icon,
        isPlugin: true,
      }))
    : [];
  const agentEntries: MentionPluginEntry[] = filterVisibleAgents([...configAgents])
    .filter((agent) => agent.mode && agent.mode !== 'primary')
    .map((agent) => ({
      name: agent.name,
      displayName: agent.displayName,
      description: agent.description,
      mode: agent.mode,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...pluginEntries, ...agentEntries];
};
