import { z } from 'zod';

export const BOT_PROFILES_MAX = 24;
export const BOT_NAME_MAX = 40;
export const BOT_INSTRUCTIONS_MAX = 4000;
export const BOT_PALETTE_COUNT = 8;
export const BOT_CREATURES = ['beetle', 'moth', 'newt', 'owlet', 'crab', 'jelly'] as const;

export type BotCreature = (typeof BOT_CREATURES)[number];

const nonEmptyTrimmed = z.string().trim().min(1);

const botModelSchema = z.object({
  providerID: nonEmptyTrimmed,
  modelID: nonEmptyTrimmed,
  variant: z.string().min(1).nullish().transform((value) => value ?? null),
}).nullable().catch(null);

const botProfileSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  name: z.string().trim().min(1).max(BOT_NAME_MAX),
  sprite: z.object({
    creature: z.enum(BOT_CREATURES),
    palette: z.number().int().min(0).max(BOT_PALETTE_COUNT - 1),
  }),
  instructions: z.string().max(BOT_INSTRUCTIONS_MAX),
  model: botModelSchema,
  revision: z.number().int().min(1),
  updatedAt: z.number().int().min(0),
});

export type BotProfile = z.infer<typeof botProfileSchema>;
export type BotModelChoice = NonNullable<BotProfile['model']>;

export const parseBotProfiles = (entries: readonly unknown[]): BotProfile[] => {
  const seen = new Set<string>();
  const profiles: BotProfile[] = [];
  for (const entry of entries) {
    if (profiles.length >= BOT_PROFILES_MAX) break;
    const parsed = botProfileSchema.safeParse(entry);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    profiles.push(parsed.data);
  }
  return profiles;
};

export const createBotId = (): string => {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return `bot-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
};

export const newBotDraft = (id: string, now: number, creatureIndex: number): BotProfile => ({
  id,
  name: '',
  sprite: {
    creature: BOT_CREATURES[creatureIndex % BOT_CREATURES.length] ?? 'beetle',
    palette: creatureIndex % BOT_PALETTE_COUNT,
  },
  instructions: '',
  model: null,
  revision: 1,
  updatedAt: now,
});

type BotProfileProblem = 'name-empty' | 'name-too-long' | 'instructions-too-long';

export const validateBotProfile = (profile: Pick<BotProfile, 'name' | 'instructions'>): BotProfileProblem | null => {
  const name = profile.name.trim();
  if (name.length === 0) return 'name-empty';
  if (name.length > BOT_NAME_MAX) return 'name-too-long';
  if (profile.instructions.length > BOT_INSTRUCTIONS_MAX) return 'instructions-too-long';
  return null;
};

export const botProfileContentEquals = (left: BotProfile, right: BotProfile): boolean => (
  left.name.trim() === right.name.trim()
  && left.instructions === right.instructions
  && left.sprite.creature === right.sprite.creature
  && left.sprite.palette === right.sprite.palette
  && left.model?.providerID === right.model?.providerID
  && left.model?.modelID === right.model?.modelID
  && (left.model?.variant ?? null) === (right.model?.variant ?? null)
);
