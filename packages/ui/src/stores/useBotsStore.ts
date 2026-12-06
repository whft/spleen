import { create } from 'zustand';

import {
  BOT_PROFILES_MAX,
  botProfileContentEquals,
  validateBotProfile,
  type BotProfile,
} from '@/lib/bots/profile';
import { updateDesktopSettings } from '@/lib/persistence';

type BotsState = {
  profiles: BotProfile[];
  loaded: boolean;
  applyFromServer: (profiles: BotProfile[]) => void;
  save: (draft: BotProfile) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
};

type BotsWrite = (profiles: BotProfile[]) => Promise<boolean>;

const persist: BotsWrite = async (profiles) => (await updateDesktopSettings({ botProfiles: profiles })).ok;

export const createBotsStore = (write: BotsWrite) => create<BotsState>()((set, get) => ({
  profiles: [],
  loaded: false,
  applyFromServer: (profiles) => set({ profiles, loaded: true }),
  save: async (draft) => {
    if (validateBotProfile(draft) !== null) return false;
    const previous = get().profiles;
    const existing = previous.find((profile) => profile.id === draft.id);
    if (!existing && previous.length >= BOT_PROFILES_MAX) return false;
    if (existing && botProfileContentEquals(existing, draft)) return true;
    const saved: BotProfile = {
      ...draft,
      name: draft.name.trim(),
      revision: existing ? existing.revision + 1 : 1,
      updatedAt: Date.now(),
    };
    const next = existing
      ? previous.map((profile) => (profile.id === saved.id ? saved : profile))
      : [...previous, saved];
    set({ profiles: next, loaded: true });
    if (await write(next)) return true;
    set({ profiles: previous });
    return false;
  },
  remove: async (id) => {
    const previous = get().profiles;
    if (!previous.some((profile) => profile.id === id)) return true;
    const next = previous.filter((profile) => profile.id !== id);
    set({ profiles: next });
    if (await write(next)) return true;
    set({ profiles: previous });
    return false;
  },
}));

export const useBotsStore = createBotsStore(persist);
