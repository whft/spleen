import { isLoopbackUrl } from '@/lib/browser/url';
import { opencodeClient } from '@/lib/opencode/client';
import { getRuntimeApiBaseUrl, getRuntimeKey, isSshForwardedRuntime } from '@/lib/runtime-switch';
import { useConfigStore } from '@/stores/useConfigStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import type { BotTaskDeps } from './startTask';

export const botTaskRuntime: BotTaskDeps = {
  createSession: async ({ title, directory, metadata, model }) => {
    const session = await useSessionUIStore.getState().createSession(title, directory, metadata, { model });
    return session?.id ? { id: session.id, directory: session.directory || directory } : null;
  },
  sendTask: async ({ sessionId, directory, model, text, context }) => {
    const store = useSessionUIStore.getState();
    const config = useConfigStore.getState();
    store.initializeNewSpleenSession(sessionId, config.agents ?? []);
    await store.sendMessage(
      text,
      model.providerID,
      model.modelID,
      config.currentAgentName,
      undefined,
      undefined,
      context ? [{ synthetic: true, text: context }] : undefined,
      model.variant,
      undefined,
      { sessionId, directory },
    );
  },
  readSession: (sessionId, directory) => opencodeClient.getSession(sessionId, directory),
  environment: () => {
    if (getRuntimeKey() === 'local') return 'local';
    const origin = getRuntimeApiBaseUrl() || globalThis.window?.location?.origin || '';
    return isLoopbackUrl(origin) && !isSshForwardedRuntime() ? 'local' : 'remote';
  },
};
