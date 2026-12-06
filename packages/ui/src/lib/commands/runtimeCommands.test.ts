import { beforeEach, describe, expect, test } from 'bun:test';
import { runRuntimeSlashCommand, runStatusCommand, runStopCommand, type RuntimeCommandEnv } from './runtimeCommands';

type Toast = { kind: string; message: string; options?: Parameters<RuntimeCommandEnv['info']>[1] };

let toasts: Toast[] = [];
let aborts: string[] = [];
let activity: 'idle' | 'active' | 'unknown' = 'active';
let interrupted = true;
let wireStatus: { type: string } | undefined;
let paletteQueries: string[] = [];

const env: RuntimeCommandEnv = {
    info: (message, options) => { toasts.push({ kind: 'info', message, options }); },
    success: (message) => { toasts.push({ kind: 'success', message }); },
    error: (message) => { toasts.push({ kind: 'error', message }); },
    abort: async (sessionId) => { aborts.push(sessionId); return interrupted; },
    activity: () => activity,
    wireStatus: () => wireStatus,
    sessionTitle: () => 'Build the thing',
    openPalette: (query) => { paletteQueries.push(query); },
};
const t = (key: string) => key;
const target = { sessionId: 's1', directory: '/work', model: 'opencode/big-pickle' };

beforeEach(() => {
    toasts = []; aborts = []; paletteQueries = []; activity = 'active'; interrupted = true; wireStatus = { type: 'busy' };
});

describe('/stop', () => {
    test('interrupts the running turn and says so', async () => {
        expect(await runStopCommand(t, target, env)).toBe(true);
        expect(aborts).toEqual(['s1']);
        expect(toasts.map((entry) => [entry.kind, entry.message])).toEqual([['success', 'commands.stop.stopped']]);
    });

    test('sends nothing to a session known to be idle, so it cannot cancel a later turn', async () => {
        activity = 'idle';
        expect(await runStopCommand(t, target, env)).toBe(false);
        expect(aborts).toEqual([]);
        expect(toasts[0]?.message).toBe('commands.unavailable.nothingRunning');
    });

    test('reports an interrupt the server did not perform', async () => {
        interrupted = false;
        expect(await runStopCommand(t, target, env)).toBe(false);
        expect(toasts.map((entry) => [entry.kind, entry.message])).toEqual([['error', 'commands.stop.notInterrupted']]);
    });

    test('with no session it names what is missing and aborts nothing', async () => {
        expect(await runStopCommand(t, { sessionId: null }, env)).toBe(false);
        expect(aborts).toEqual([]);
        expect(toasts[0]?.message).toBe('commands.unavailable.needsSession');
    });
});

describe('/status', () => {
    test('reports a working session without aborting anything, and offers Stop', () => {
        runStatusCommand(t, target, env);
        expect(aborts).toEqual([]);
        expect(toasts[0]?.message).toBe('commands.status.busy');
        expect(toasts[0]?.options?.description).toBe('Build the thing · opencode/big-pickle');
        expect(toasts[0]?.options?.action?.label).toBe('commands.stop.action');
    });

    test('tells a retry from work, and idle from unknown', () => {
        wireStatus = { type: 'retry' };
        runStatusCommand(t, target, env);
        wireStatus = undefined; activity = 'idle';
        runStatusCommand(t, target, env);
        activity = 'unknown';
        runStatusCommand(t, target, env);
        expect(toasts.map((entry) => entry.message)).toEqual(['commands.status.retry', 'commands.status.idle', 'commands.status.unknown']);
        expect(toasts[1]?.options?.action).toBeUndefined();
    });
});

describe('typed commands', () => {
    test('/help opens the palette on the slash search, with or without a slash on the argument', () => {
        runRuntimeSlashCommand(t, { name: 'help', argument: '' }, target, env);
        runRuntimeSlashCommand(t, { name: 'help', argument: '/stop' }, target, env);
        runRuntimeSlashCommand(t, { name: 'help', argument: 'undo' }, target, env);
        expect(paletteQueries).toEqual(['/', '/stop', '/undo']);
    });

    test('/stop typed in the composer reaches the interrupt', async () => {
        runRuntimeSlashCommand(t, { name: 'stop', argument: '' }, target, env);
        await Promise.resolve();
        expect(aborts).toEqual(['s1']);
    });
});
