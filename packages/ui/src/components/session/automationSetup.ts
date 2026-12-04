import { captureDefaultSendSelection } from '@/lib/defaultSendSelection';
import { useConfigStore } from '@/stores/useConfigStore';
import { useSessionUIStore } from '@/sync/session-ui-store';

const INSTRUCTIONS = [
  'The user wants to create or change an automation (a prompt that runs on a schedule).',
  'Ask what should run and when, one short question at a time, then create or update it with the schedule tool and confirm the schedule back to them.',
].join(' ');

export type AutomationSetupOutcome =
  | { ok: true; sessionId: string }
  | { ok: false; reason: 'no-model' | 'create-failed' | 'send-failed' };

export const startAutomationSetup = async (input: {
  projectPath: string;
  title: string;
  prompt: string;
}): Promise<AutomationSetupOutcome> => {
  const selection = captureDefaultSendSelection();
  if (!selection) return { ok: false, reason: 'no-model' };

  const store = useSessionUIStore.getState();
  const session = await store.createSession(input.title, input.projectPath, undefined, {
    model: { providerID: selection.providerID, id: selection.modelID, variant: selection.variant },
    agent: selection.agentName,
  });
  if (!session?.id) return { ok: false, reason: 'create-failed' };

  const directory = session.directory ?? input.projectPath;
  store.initializeNewSpleenSession(session.id, useConfigStore.getState().agents ?? []);
  store.setCurrentSession(session.id, directory);
  try {
    await store.sendMessage(
      input.prompt,
      selection.providerID,
      selection.modelID,
      selection.agentName,
      undefined,
      undefined,
      [{ synthetic: true, text: INSTRUCTIONS }],
      selection.variant,
      undefined,
      { sessionId: session.id, directory },
    );
  } catch {
    return { ok: false, reason: 'send-failed' };
  }
  return { ok: true, sessionId: session.id };
};
