import type { Metadata, ModelSelection, Session } from '@/lib/opencode/model';
import { botCanRun, type BotModelStatus } from './modelStatus';
import type { BotModelChoice, BotProfile } from './profile';
import {
  botInstructionsBlock,
  botTaskMetadata,
  buildBotTaskReceipt,
  type BotRunEnvironment,
  type BotTaskReceipt,
} from './task';

export type BotTaskDeps = {
  createSession: (input: {
    title: string;
    directory: string;
    metadata: Metadata;
    model: ModelSelection;
  }) => Promise<{ id: string; directory: string } | null>;
  sendTask: (input: {
    sessionId: string;
    directory: string;
    model: BotModelChoice;
    text: string;
    context: string | null;
  }) => Promise<void>;
  readSession: (sessionId: string, directory: string) => Promise<Session>;
  environment: () => BotRunEnvironment;
};

export type BotTaskFailure = 'not-ready' | 'empty-task' | 'busy' | 'create-failed' | 'send-failed' | 'unverified';

export type BotTaskOutcome =
  | { ok: true; receipt: BotTaskReceipt }
  | { ok: false; reason: BotTaskFailure; sessionId?: string };

const running = new Set<string>();

export const startBotTask = async (
  input: { profile: BotProfile; status: BotModelStatus; projectPath: string; task: string },
  deps: BotTaskDeps,
): Promise<BotTaskOutcome> => {
  const { profile, status, projectPath } = input;
  const { model } = profile;
  const task = input.task.trim();
  if (!model || !botCanRun(status)) return { ok: false, reason: 'not-ready' };
  if (!task) return { ok: false, reason: 'empty-task' };
  if (running.has(profile.id)) return { ok: false, reason: 'busy' };

  running.add(profile.id);
  try {
    let session: { id: string; directory: string } | null = null;
    try {
      session = await deps.createSession({
        title: profile.name.trim(),
        directory: projectPath,
        metadata: botTaskMetadata(profile),
        model: { providerID: model.providerID, id: model.modelID, variant: model.variant },
      });
    } catch {
      return { ok: false, reason: 'create-failed' };
    }
    if (!session) return { ok: false, reason: 'create-failed' };

    try {
      await deps.sendTask({
        sessionId: session.id,
        directory: session.directory,
        model,
        text: task,
        context: botInstructionsBlock(profile),
      });
    } catch {
      return { ok: false, reason: 'send-failed', sessionId: session.id };
    }

    try {
      const stored = await deps.readSession(session.id, session.directory);
      return { ok: true, receipt: buildBotTaskReceipt({ profile, session: stored, projectPath, environment: deps.environment() }) };
    } catch {
      return { ok: false, reason: 'unverified', sessionId: session.id };
    }
  } finally {
    running.delete(profile.id);
  }
};
