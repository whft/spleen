import { describe, expect, test } from 'bun:test';

import { reservedComposerCommandNames } from '@/components/chat/composer/submit/guestCommands';
import { MAGIC_PROMPT_COMMANDS, planLocalSlashCommand } from '@/components/chat/composer/submit/slashCommands';
import {
    commandAvailability,
    findSpleenCommand,
    indexCommands,
    SPLEEN_COMMANDS,
    type CommandContext,
    type SpleenCommand,
} from './registry';

const context = (overrides: Partial<CommandContext> = {}): CommandContext => ({
    hasSession: true, hasDraft: false, turnRunning: false, fullLayout: true, ...overrides,
});

// Every name the composer answered to before the registry existed.
const DOCUMENTED_NAMES = [
    'undo', 'redo', 'timeline', 'compact', 'fork', 'btw', 'handoff-review',
    'summary', 'workspace-review', 'plan-feature', 'craft-goal', 'schedule-task', 'catch-up', 'debug', 'weigh', 'explore',
    'import', 'resume', 'import-claude', 'resume-claude', 'import-codex', 'resume-codex',
    'import-copilot', 'resume-copilot', 'import-gemini', 'resume-gemini',
];

describe('command registry', () => {
    test('every documented name still resolves to a command', () => {
        for (const name of DOCUMENTED_NAMES) expect(findSpleenCommand(name)?.name).toBe(name);
    });

    test('ids are unique and stable, separate from the slash name', () => {
        const ids = SPLEEN_COMMANDS.map((command) => command.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(findSpleenCommand('summary')?.id).toBe('spleen.prompt.summary');
        expect(findSpleenCommand('stop')?.id).toBe('spleen.stop');
    });

    test('an alias reaches the same command, and a name claimed twice fails loudly', () => {
        const renamed: SpleenCommand = { ...findSpleenCommand('stop')!, name: 'halt', aliases: ['stop'] };
        const index = indexCommands([renamed]);
        expect(index.get('stop')).toBe(renamed);
        expect(index.get('halt')).toBe(renamed);
        expect(() => indexCommands([renamed, findSpleenCommand('stop')!])).toThrow('/stop');
    });

    test('only /stop controls the run, and no prompt command claims to', () => {
        expect(SPLEEN_COMMANDS.filter((command) => command.kind === 'runtime-control').map((command) => command.name)).toEqual(['stop']);
        for (const command of SPLEEN_COMMANDS.filter((entry) => entry.kind === 'prompt' && entry.name !== 'btw')) {
            expect(command.execution).toBe('turn');
        }
    });

    test('every magic prompt command is a registered prompt with the same requirement', () => {
        for (const magic of MAGIC_PROMPT_COMMANDS) {
            const registered = findSpleenCommand(magic.name);
            expect(registered?.kind).toBe('prompt');
            expect(registered?.requires).toEqual([magic.requires]);
        }
    });

    test('the composer routes every registered command itself', () => {
        for (const command of SPLEEN_COMMANDS) {
            expect(planLocalSlashCommand(`/${command.name}`, 'normal', false, true)).not.toBeNull();
        }
    });

    test('extensions cannot take a registered name', () => {
        const reserved = reservedComposerCommandNames([]);
        for (const name of ['help', 'status', 'stop', 'import-claude', 'init', 'review']) expect(reserved.has(name)).toBe(true);
    });
});

describe('command availability', () => {
    const stop = findSpleenCommand('stop')!;

    test('/stop needs a session and a running turn, and says which is missing', () => {
        expect(commandAvailability(stop, context({ turnRunning: true }))).toEqual({ available: true });
        expect(commandAvailability(stop, context())).toEqual({ available: false, reasonKey: 'commands.unavailable.nothingRunning' });
        expect(commandAvailability(stop, context({ hasSession: false }))).toEqual({ available: false, reasonKey: 'commands.unavailable.needsSession' });
    });

    test('/status answers while a turn runs and never needs one', () => {
        const status = findSpleenCommand('status')!;
        expect(commandAvailability(status, context({ turnRunning: true })).available).toBe(true);
        expect(commandAvailability(status, context()).available).toBe(true);
        expect(status.kind).toBe('runtime-read');
    });

    test('a new draft runs prompt commands but not session actions', () => {
        const draft = context({ hasSession: false, hasDraft: true });
        expect(commandAvailability(findSpleenCommand('explore')!, draft).available).toBe(true);
        expect(commandAvailability(findSpleenCommand('undo')!, draft)).toEqual({ available: false, reasonKey: 'commands.unavailable.needsSession' });
    });

    test('the review handoff is unavailable on a phone and in VS Code', () => {
        expect(commandAvailability(findSpleenCommand('handoff-review')!, context({ fullLayout: false })))
            .toEqual({ available: false, reasonKey: 'commands.unavailable.fullLayoutOnly' });
    });
});

describe('planning the runtime commands', () => {
    test('/help, /status and /stop run at once, with no session needed to answer', () => {
        for (const name of ['help', 'status', 'stop']) {
            expect(planLocalSlashCommand(`/${name}`, 'normal', false, false)?.kind).toBe('runtime');
            expect(planLocalSlashCommand(`/${name}`, 'normal', true, true)).toEqual({
                command: { name, argument: '' }, kind: 'runtime', attachedContext: 'retain',
            });
        }
    });

    test('a shell line starting with the same word is not a command', () => {
        expect(planLocalSlashCommand('/stop', 'shell', false, true)).toBeNull();
    });
});
