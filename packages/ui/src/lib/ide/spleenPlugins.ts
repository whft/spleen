import type { IdeIconName } from '@/components/ide/IdeIcon';
import type { IdeSpaceId, IntegrationsTabId, WorkspacePaneTabId } from '@/stores/useIdeStore';

export type SpleenPluginId =
  | 'deep-research'
  | 'computer-use'
  | 'browser'
  | 'plan'
  | 'swarm'
  | 'instructions'
  | 'discord'
  | 'unknowncheats'
  | 'bots';

export type SpleenPluginCategory = 'Research' | 'Automation' | 'Workspace' | 'Readers' | 'Engineering';
export type SpleenPluginCapability = 'Interactive' | 'Read' | 'Write';

export type SpleenPluginTarget =
  | { kind: 'space'; space: IdeSpaceId }
  | { kind: 'pane'; tab: WorkspacePaneTabId }
  | { kind: 'integrations'; tab: IntegrationsTabId };

export interface SpleenPluginDefinition {
  id: SpleenPluginId;
  mention: string;
  displayName: string;
  shortDescription: string;
  longDescription: string;
  category: SpleenPluginCategory;
  capabilities: readonly SpleenPluginCapability[];
  icon: IdeIconName;
  defaultPrompt: string;
  openTarget: SpleenPluginTarget;
}

export const SPLEEN_BUILTIN_PLUGINS: readonly SpleenPluginDefinition[] = [
  {
    id: 'deep-research',
    mention: 'deep-research',
    displayName: 'Deep Research',
    shortDescription: 'Multi-pass cited web & codebase research',
    longDescription: 'Investigate complex questions through broad discovery, targeted follow-up, source reconciliation, and evidence-backed synthesis.',
    category: 'Research',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'research',
    defaultPrompt: 'Compare Tauri 2 IPC security patterns using current primary sources.',
    openTarget: { kind: 'space', space: 'research' },
  },
  {
    id: 'computer-use',
    mention: 'computer-use',
    displayName: 'Computer Use',
    shortDescription: 'Control Windows apps with live consent & snapshots',
    longDescription: 'Interact with desktop windows, inspect live action logs, approve sensitive actions, and capture UI state snapshots.',
    category: 'Automation',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'computer',
    defaultPrompt: 'Build the app, launch the window, and verify each tab.',
    openTarget: { kind: 'space', space: 'computer' },
  },
  {
    id: 'browser',
    mention: 'browser',
    displayName: 'Browser',
    shortDescription: 'Control the built-in workspace browser',
    longDescription: 'Open localhost targets, navigate, inspect DOM state, click, type, and capture screenshots directly inside the right workspace pane.',
    category: 'Engineering',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'browser',
    defaultPrompt: 'Open localhost and verify the navigation flow across all views.',
    openTarget: { kind: 'pane', tab: 'browser' },
  },
  {
    id: 'plan',
    mention: 'plan',
    displayName: 'Plan & Goals',
    shortDescription: 'Structured plans, loops & scheduled runs',
    longDescription: 'Turn goals into step-by-step plans with approval gates, recurring workflows, and cron schedules.',
    category: 'Automation',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'plan',
    defaultPrompt: 'Create a step-by-step plan before modifying the authentication layer.',
    openTarget: { kind: 'space', space: 'plans' },
  },
  {
    id: 'swarm',
    mention: 'swarm',
    displayName: 'Swarm Studio',
    shortDescription: 'Multi-agent coordinator, workers & verifier board',
    longDescription: 'Split large tasks across parallel workers with a live message board, role graph, and verifier gates.',
    category: 'Engineering',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'tools',
    defaultPrompt: 'Split failing unit tests and type-check fixes across parallel workers.',
    openTarget: { kind: 'space', space: 'agents' },
  },
  {
    id: 'instructions',
    mention: 'instructions',
    displayName: 'Instructions Studio',
    shortDescription: 'Layered AGENTS.md, workspace & role rules',
    longDescription: 'Visually layer global defaults, workspace instructions, and role-specific prompts with conflict checking.',
    category: 'Workspace',
    capabilities: ['Read', 'Write'],
    icon: 'instructions',
    defaultPrompt: 'Review active workspace rules and check for conflicting agent instructions.',
    openTarget: { kind: 'space', space: 'instructions' },
  },
  {
    id: 'discord',
    mention: 'discord',
    displayName: 'Discord Reader',
    shortDescription: 'Live Discord channels, threads & code mentions',
    longDescription: 'Read channels, threads, embeds, and DMs inside the right workspace dock and attach snippets directly into chat.',
    category: 'Readers',
    capabilities: ['Interactive', 'Read'],
    icon: 'discord',
    defaultPrompt: 'Summarize unread threads from the active Discord engineering channel.',
    openTarget: { kind: 'pane', tab: 'discord' },
  },
  {
    id: 'unknowncheats',
    mention: 'unknowncheats',
    displayName: 'UnknownCheats Reader',
    shortDescription: 'Browse forum threads, code blocks & bookmarks',
    longDescription: 'Read threads, inspect formatted code blocks, and send technical excerpts straight to the active composer from the right dock.',
    category: 'Readers',
    capabilities: ['Interactive', 'Read'],
    icon: 'unknowncheats',
    defaultPrompt: 'Analyze the code block from the open UnknownCheats thread.',
    openTarget: { kind: 'pane', tab: 'unknowncheats' },
  },
  {
    id: 'bots',
    mention: 'bots',
    displayName: 'Bots & Remote Access',
    shortDescription: 'Remote phone pairing, Tailscale & bot bridges',
    longDescription: 'Manage Telegram/Slack bot bridges, Tailscale serve tunnels, and encrypted remote phone pairing.',
    category: 'Workspace',
    capabilities: ['Interactive', 'Read', 'Write'],
    icon: 'bots',
    defaultPrompt: 'Check remote device pairing and tunnel connectivity.',
    openTarget: { kind: 'integrations', tab: 'mcp' },
  },
];
