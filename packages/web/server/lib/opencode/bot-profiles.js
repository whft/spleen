import { z } from 'zod';

const BOT_PROFILES_MAX = 24;
const BOT_NAME_MAX = 40;
const BOT_INSTRUCTIONS_MAX = 4000;
const BOT_PALETTE_COUNT = 8;
const BOT_CREATURES = ['beetle', 'moth', 'newt', 'owlet', 'crab', 'jelly'];

const botModelSchema = z.object({
  providerID: z.string().trim().min(1),
  modelID: z.string().trim().min(1),
  variant: z.string().min(1).nullish().transform((value) => value ?? null),
}).nullable().catch(null);

const botProfileSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  name: z.string().trim().min(1).max(BOT_NAME_MAX),
  sprite: z.object({ creature: z.enum(BOT_CREATURES), palette: z.number().int().min(0).max(BOT_PALETTE_COUNT - 1) }),
  instructions: z.string().max(BOT_INSTRUCTIONS_MAX),
  model: botModelSchema,
  revision: z.number().int().min(1),
  updatedAt: z.number().int().min(0),
});

export const sanitizeBotProfiles = (entries) => {
  const seen = new Set();
  const profiles = [];
  for (const entry of entries) {
    if (profiles.length >= BOT_PROFILES_MAX) break;
    const parsed = botProfileSchema.safeParse(entry);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    profiles.push(parsed.data);
  }
  return profiles;
};
