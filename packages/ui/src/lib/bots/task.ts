import { z } from 'zod';

import type { Metadata, Session } from '@/lib/opencode/model';
import type { BotProfile } from './profile';

export const BOT_TASK_MAX = 4000;

export type BotRunEnvironment = 'local' | 'remote';

export const botTaskMetadata = (profile: Pick<BotProfile, 'id' | 'revision'>): Metadata => ({
  botId: profile.id,
  botRevision: profile.revision,
});

export const botInstructionsBlock = (profile: Pick<BotProfile, 'name' | 'revision' | 'instructions'>): string | null => {
  const instructions = profile.instructions.trim();
  if (!instructions) return null;
  return `Instructions from the Bot "${profile.name.trim()}" (revision ${profile.revision}). Follow them for this task.\n\n${instructions}`;
};

const botMetadataSchema = z.object({ botId: z.string(), botRevision: z.number().int() });

type ReceiptField = 'bot' | 'project' | 'model';

export type BotTaskReceipt = {
  sessionId: string;
  bot: { id: string; revision: number } | null;
  project: string;
  model: { providerID: string; modelID: string; variant: string | null } | null;
  environment: BotRunEnvironment;
  differs: readonly ReceiptField[];
};

const normalizePath = (path: string): string => {
  const slashed = path.replace(/\\/g, '/').replace(/\/+$/, '');
  return /^[a-z]:\//i.test(slashed) ? slashed.toLowerCase() : slashed;
};

export const buildBotTaskReceipt = (input: {
  profile: BotProfile;
  session: Session;
  projectPath: string;
  environment: BotRunEnvironment;
}): BotTaskReceipt => {
  const { profile, session, projectPath, environment } = input;
  const parsed = botMetadataSchema.safeParse(session.metadata);
  const bot = parsed.success ? { id: parsed.data.botId, revision: parsed.data.botRevision } : null;
  const model = session.model
    ? { providerID: session.model.providerID, modelID: session.model.id, variant: session.model.variant ?? null }
    : null;
  const differs: ReceiptField[] = [];
  if (bot?.id !== profile.id || bot.revision !== profile.revision) differs.push('bot');
  if (normalizePath(session.directory) !== normalizePath(projectPath)) differs.push('project');
  if (
    !model
    || !profile.model
    || model.providerID !== profile.model.providerID
    || model.modelID !== profile.model.modelID
    || (model.variant ?? 'default') !== (profile.model.variant ?? 'default')
  ) differs.push('model');
  return { sessionId: session.id, bot, project: session.directory, model, environment, differs };
};
