import { toast } from '@/components/ui/toast';
import type { I18nKey, I18nParams } from '@/lib/i18n';
import { abortCurrentOperation, getSessionLiveActivity } from '@/sync/session-actions';
import { getSyncSessionStatus } from '@/sync/sync-refs';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useUIStore } from '@/stores/useUIStore';
import { findSpleenCommand } from './registry';

type Translate = (key: I18nKey, params?: I18nParams) => string;

export interface RuntimeCommandTarget {
    sessionId: string | null;
    directory?: string | null;
    model?: string | null;
}

interface ToastOptions {
    description?: string;
    action?: { label: string; onClick: () => void };
}

export interface RuntimeCommandEnv {
    info: (message: string, options?: ToastOptions) => void;
    success: (message: string) => void;
    error: (message: string) => void;
    abort: (sessionId: string) => Promise<boolean>;
    activity: (sessionId: string) => 'unknown' | 'idle' | 'active';
    wireStatus: (sessionId: string, directory?: string) => { type: string } | undefined;
    sessionTitle: (sessionId: string) => string | undefined;
    openPalette: (query: string) => void;
}

const liveEnv: RuntimeCommandEnv = {
    info: (message, options) => void toast.info(message, options),
    success: (message) => void toast.success(message),
    error: (message) => void toast.error(message),
    abort: abortCurrentOperation,
    activity: getSessionLiveActivity,
    wireStatus: getSyncSessionStatus,
    sessionTitle: (sessionId) => useGlobalSessionsStore.getState().entityById.get(sessionId)?.title,
    openPalette: (query) => useUIStore.getState().setCommandPaletteOpen(true, query),
};

export async function runStopCommand(t: Translate, target: RuntimeCommandTarget, env: RuntimeCommandEnv = liveEnv): Promise<boolean> {
    if (!target.sessionId) {
        env.info(t('commands.unavailable.needsSession'));
        return false;
    }
    if (env.activity(target.sessionId) === 'idle') {
        env.info(t('commands.unavailable.nothingRunning'));
        return false;
    }
    if (await env.abort(target.sessionId)) {
        env.success(t('commands.stop.stopped'));
        return true;
    }
    env.error(t('commands.stop.notInterrupted'));
    return false;
}

export function runStatusCommand(t: Translate, target: RuntimeCommandTarget, env: RuntimeCommandEnv = liveEnv): void {
    if (!target.sessionId) {
        env.info(t('commands.unavailable.needsSession'));
        return;
    }
    const status = env.wireStatus(target.sessionId, target.directory ?? undefined);
    const activity = env.activity(target.sessionId);
    const state = status?.type === 'retry' ? 'retry'
        : status?.type === 'busy' || activity === 'active' ? 'busy'
            : activity === 'idle' ? 'idle' : 'unknown';
    const description = [env.sessionTitle(target.sessionId), target.model].filter(Boolean).join(' · ') || undefined;
    env.info(t(`commands.status.${state}`), {
        description,
        action: state === 'busy' || state === 'retry'
            ? { label: t('commands.stop.action'), onClick: () => void runStopCommand(t, target, env) }
            : undefined,
    });
}

export function runRuntimeSlashCommand(t: Translate, command: { name: string; argument: string }, target: RuntimeCommandTarget, env: RuntimeCommandEnv = liveEnv): void {
    switch (findSpleenCommand(command.name)?.id) {
        case 'spleen.help':
            env.openPalette(`/${command.argument.replace(/^\/+/, '')}`);
            return;
        case 'spleen.status':
            runStatusCommand(t, target, env);
            return;
        case 'spleen.stop':
            void runStopCommand(t, target, env);
            return;
    }
}
