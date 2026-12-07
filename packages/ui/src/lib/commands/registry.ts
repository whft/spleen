import type { I18nKey } from '@/lib/i18n';

export type CommandKind =
    | 'runtime-control'
    | 'runtime-read'
    | 'session-action'
    | 'view'
    | 'prompt';

export type CommandExecution = 'immediate' | 'turn';

export type CommandCancellation = 'none' | 'close-dialog' | 'stop-turn';

export type CommandEvidence = 'toast' | 'dialog' | 'palette' | 'transcript' | 'side-chat' | 'new-chat';

export type CommandRequirement = 'session' | 'session-or-draft' | 'running-turn' | 'full-layout';

export interface SpleenCommand {
    id: `spleen.${string}`;
    name: string;
    aliases: readonly string[];
    kind: CommandKind;
    descriptionKey: I18nKey;
    argument: 'none' | 'optional-text';
    requires: readonly CommandRequirement[];
    execution: CommandExecution;
    cancellation: CommandCancellation;
    evidence: CommandEvidence;
    opencodeBuiltIn?: true;
}

export interface CommandContext {
    hasSession: boolean;
    hasDraft: boolean;
    turnRunning: boolean;
    fullLayout: boolean;
}

export type CommandAvailability =
    | { available: true }
    | { available: false; reasonKey: I18nKey };

const view = (id: SpleenCommand['id'], name: string, descriptionKey: I18nKey, requires: readonly CommandRequirement[], extra: Partial<SpleenCommand> = {}): SpleenCommand => ({
    id, name, aliases: [], kind: 'view', descriptionKey, argument: 'none', requires,
    execution: 'immediate', cancellation: 'close-dialog', evidence: 'dialog', ...extra,
});

const prompt = (name: string, descriptionKey: I18nKey, requires: CommandRequirement, argument: SpleenCommand['argument'] = 'none'): SpleenCommand => ({
    id: `spleen.prompt.${name}`, name, aliases: [], kind: 'prompt', descriptionKey, argument, requires: [requires],
    execution: 'turn', cancellation: 'stop-turn', evidence: 'transcript',
});

const IMPORT_PROVIDERS = [
    ['claude', 'Claude Code'],
    ['codex', 'Codex CLI'],
    ['copilot', 'GitHub Copilot CLI'],
    ['gemini', 'Gemini CLI'],
] as const;

export const importProviderLabel = (name: string): string | null => (
    IMPORT_PROVIDERS.find(([provider]) => name.endsWith(`-${provider}`))?.[1] ?? null
);

export const SPLEEN_COMMANDS: readonly SpleenCommand[] = [
    view('spleen.help', 'help', 'commands.help.description', [], { argument: 'optional-text', cancellation: 'none', evidence: 'palette' }),
    view('spleen.status', 'status', 'commands.status.description', ['session'], { kind: 'runtime-read', cancellation: 'none', evidence: 'toast' }),
    {
        id: 'spleen.stop', name: 'stop', aliases: [], kind: 'runtime-control', descriptionKey: 'commands.stop.description',
        argument: 'none', requires: ['session', 'running-turn'], execution: 'immediate', cancellation: 'none', evidence: 'toast',
    },
    {
        id: 'spleen.undo', name: 'undo', aliases: [], kind: 'session-action', descriptionKey: 'chat.commandAutocomplete.command.undoDescription',
        argument: 'none', requires: ['session'], execution: 'immediate', cancellation: 'none', evidence: 'transcript', opencodeBuiltIn: true,
    },
    {
        id: 'spleen.redo', name: 'redo', aliases: [], kind: 'session-action', descriptionKey: 'chat.commandAutocomplete.command.redoDescription',
        argument: 'none', requires: ['session'], execution: 'immediate', cancellation: 'none', evidence: 'transcript', opencodeBuiltIn: true,
    },
    view('spleen.timeline', 'timeline', 'chat.commandAutocomplete.command.timelineDescription', ['session'], { opencodeBuiltIn: true }),
    {
        id: 'spleen.compact', name: 'compact', aliases: [], kind: 'session-action', descriptionKey: 'chat.commandAutocomplete.command.compactDescription',
        argument: 'none', requires: ['session'], execution: 'immediate', cancellation: 'stop-turn', evidence: 'transcript', opencodeBuiltIn: true,
    },
    {
        id: 'spleen.fork', name: 'fork', aliases: [], kind: 'session-action', descriptionKey: 'chat.commandAutocomplete.command.forkDescription',
        argument: 'optional-text', requires: ['session'], execution: 'immediate', cancellation: 'stop-turn', evidence: 'new-chat',
    },
    {
        id: 'spleen.btw', name: 'btw', aliases: [], kind: 'prompt', descriptionKey: 'chat.commandAutocomplete.command.btwDescription',
        argument: 'optional-text', requires: ['session'], execution: 'immediate', cancellation: 'stop-turn', evidence: 'side-chat',
    },
    view('spleen.handoff-review', 'handoff-review', 'chat.commandAutocomplete.command.handoffReviewDescription', ['session', 'full-layout']),
    prompt('summary', 'chat.commandAutocomplete.command.summaryDescription', 'session', 'optional-text'),
    prompt('workspace-review', 'chat.commandAutocomplete.command.workspaceReviewDescription', 'session-or-draft'),
    prompt('plan-feature', 'chat.commandAutocomplete.command.featurePlanDescription', 'session-or-draft'),
    prompt('craft-goal', 'chat.commandAutocomplete.command.craftGoalDescription', 'session-or-draft', 'optional-text'),
    prompt('schedule-task', 'chat.commandAutocomplete.command.scheduleTaskDescription', 'session-or-draft', 'optional-text'),
    prompt('catch-up', 'chat.commandAutocomplete.command.catchUpDescription', 'session-or-draft'),
    prompt('debug', 'chat.commandAutocomplete.command.debugDescription', 'session-or-draft'),
    prompt('weigh', 'chat.commandAutocomplete.command.weighDescription', 'session-or-draft'),
    prompt('explore', 'chat.commandAutocomplete.command.exploreDescription', 'session-or-draft'),
    view('spleen.swarm', 'swarm', 'commands.swarm.description', [], { argument: 'optional-text' }),
    view('spleen.plan', 'plan', 'commands.plan.description', [], { argument: 'optional-text' }),
    view('spleen.goal', 'goal', 'commands.goal.description', [], { argument: 'optional-text' }),
    view('spleen.loop', 'loop', 'commands.loop.description', [], { argument: 'optional-text' }),
    view('spleen.schedule', 'schedule', 'commands.schedule.description', [], { argument: 'optional-text' }),
    view('spleen.research', 'research', 'commands.research.description', [], { argument: 'optional-text' }),
    view('spleen.computer', 'computer', 'commands.computer.description', [], { argument: 'optional-text' }),
    view('spleen.plugins', 'plugins', 'commands.plugins.description', []),
    view('spleen.agents', 'agents', 'commands.agents.description', [], { aliases: ['rules'] }),
    view('spleen.model', 'model', 'commands.model.description', []),
    view('spleen.quota', 'quota', 'commands.quota.description', []),
    view('spleen.import', 'import', 'commands.import.description', ['session-or-draft'], { argument: 'optional-text' }),
    view('spleen.resume', 'resume', 'commands.resume.description', ['session-or-draft'], { argument: 'optional-text' }),
    ...IMPORT_PROVIDERS.flatMap(([provider]) => [
        view(`spleen.import-${provider}`, `import-${provider}`, 'commands.importFrom.description', ['session-or-draft'], { argument: 'optional-text' }),
        view(`spleen.resume-${provider}`, `resume-${provider}`, 'commands.resumeFrom.description', ['session-or-draft'], { argument: 'optional-text' }),
    ]),
];

export function indexCommands(commands: readonly SpleenCommand[]): ReadonlyMap<string, SpleenCommand> {
    const byName = new Map<string, SpleenCommand>();
    for (const command of commands) {
        for (const name of [command.name, ...command.aliases]) {
            const taken = byName.get(name);
            if (taken && taken !== command) throw new Error(`Command name /${name} belongs to both ${taken.id} and ${command.id}`);
            byName.set(name, command);
        }
    }
    return byName;
}

const BY_NAME = indexCommands(SPLEEN_COMMANDS);

export const SPLEEN_COMMAND_NAMES: readonly string[] = [...BY_NAME.keys()];

export function findSpleenCommand(name: string): SpleenCommand | null {
    return BY_NAME.get(name) ?? null;
}

const REASON_BY_REQUIREMENT = {
    'session': 'commands.unavailable.needsSession',
    'session-or-draft': 'commands.unavailable.needsSessionOrDraft',
    'running-turn': 'commands.unavailable.nothingRunning',
    'full-layout': 'commands.unavailable.fullLayoutOnly',
} satisfies Record<CommandRequirement, I18nKey>;

const meets = (requirement: CommandRequirement, context: CommandContext): boolean => {
    switch (requirement) {
        case 'session': return context.hasSession;
        case 'session-or-draft': return context.hasSession || context.hasDraft;
        case 'running-turn': return context.turnRunning;
        case 'full-layout': return context.fullLayout;
    }
};

export function commandAvailability(command: SpleenCommand, context: CommandContext): CommandAvailability {
    const missing = command.requires.find((requirement) => !meets(requirement, context));
    return missing ? { available: false, reasonKey: REASON_BY_REQUIREMENT[missing] } : { available: true };
}
