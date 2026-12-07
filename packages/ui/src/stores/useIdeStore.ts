import { create } from 'zustand';

export type IdeSpaceId =
  | 'home'
  | 'bot'
  | 'conversations'
  | 'projects'
  | 'agents'
  | 'plans'
  | 'computer'
  | 'research'
  | 'instructions'
  | 'integrations'
  | 'settings';

export type ProjectsTabId = 'files' | 'diff' | 'git' | 'terminal';
type ComputerTabId = 'desktop' | 'browser';
export type IntegrationsTabId = 'plugins' | 'providers' | 'mcp';
export type PlansTabId = 'plans' | 'workflows' | 'automations' | 'inbox';
export type WorkspacePaneTabId =
  | 'diffs'
  | 'files'
  | 'git'
  | 'terminal'
  | 'browser'
  | 'discord'
  | 'unknowncheats'
  | 'swarm';

const ACTIVE_SPACE_STORAGE_KEY = 'spleen.ide.activeSpace';
const DISABLED_PLUGINS_STORAGE_KEY = 'spleen.ide.disabledPlugins';

const VALID_SPACES: readonly IdeSpaceId[] = [
  'home',
  'bot',
  'conversations',
  'projects',
  'agents',
  'plans',
  'computer',
  'research',
  'instructions',
  'integrations',
  'settings',
];

const readInitialSpace = (): IdeSpaceId => {
  try {
    const raw = globalThis.localStorage?.getItem(ACTIVE_SPACE_STORAGE_KEY);
    const matched = VALID_SPACES.find((space) => space === raw);
    if (matched) return matched;
  } catch {
    return 'home';
  }
  return 'home';
};

const persistSpace = (space: IdeSpaceId) => {
  try {
    globalThis.localStorage?.setItem(ACTIVE_SPACE_STORAGE_KEY, space);
  } catch {
    return;
  }
};

const readDisabledPlugins = (): string[] => {
  try {
    const raw = globalThis.localStorage?.getItem(DISABLED_PLUGINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => Boolean(id)) : [];
  } catch {
    return [];
  }
};

const persistDisabledPlugins = (ids: string[]) => {
  try {
    globalThis.localStorage?.setItem(DISABLED_PLUGINS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    return;
  }
};

interface IdeState {
  activeSpace: IdeSpaceId;
  history: IdeSpaceId[];
  historyIndex: number;
  modelBrowserOpen: boolean;
  workspacePaneOpen: boolean;
  workspacePaneTab: WorkspacePaneTabId;
  projectsTab: ProjectsTabId;
  computerTab: ComputerTabId;
  integrationsTab: IntegrationsTabId;
  plansTab: PlansTabId;
  showLegacyRightRail: boolean;
  disabledPluginIds: string[];
  setActiveSpace: (space: IdeSpaceId) => void;
  goBack: () => void;
  goForward: () => void;
  setModelBrowserOpen: (open: boolean) => void;
  setWorkspacePaneOpen: (open: boolean) => void;
  toggleWorkspacePane: () => void;
  openWorkspacePaneTab: (tab: WorkspacePaneTabId) => void;
  setProjectsTab: (tab: ProjectsTabId) => void;
  setComputerTab: (tab: ComputerTabId) => void;
  setIntegrationsTab: (tab: IntegrationsTabId) => void;
  setPlansTab: (tab: PlansTabId) => void;
  setShowLegacyRightRail: (open: boolean) => void;
  togglePlugin: (id: string) => void;
  setPluginEnabled: (id: string, enabled: boolean) => void;
}

const initialSpace = readInitialSpace();

export const useIdeStore = create<IdeState>((set, get) => ({
  activeSpace: initialSpace,
  history: [initialSpace],
  historyIndex: 0,
  modelBrowserOpen: false,
  workspacePaneOpen: false,
  workspacePaneTab: 'diffs',
  projectsTab: 'files',
  computerTab: 'desktop',
  integrationsTab: 'plugins',
  plansTab: 'plans',
  showLegacyRightRail: false,
  disabledPluginIds: readDisabledPlugins(),

  setActiveSpace: (space) => {
    const current = get();
    if (current.activeSpace === space) return;
    const nextHistory = [...current.history.slice(0, current.historyIndex + 1), space].slice(-30);
    persistSpace(space);
    set({
      activeSpace: space,
      history: nextHistory,
      historyIndex: nextHistory.length - 1,
    });
  },

  goBack: () => {
    const current = get();
    if (current.historyIndex <= 0) return;
    const nextIndex = current.historyIndex - 1;
    const space = current.history[nextIndex];
    if (!space) return;
    persistSpace(space);
    set({ activeSpace: space, historyIndex: nextIndex });
  },

  goForward: () => {
    const current = get();
    if (current.historyIndex >= current.history.length - 1) return;
    const nextIndex = current.historyIndex + 1;
    const space = current.history[nextIndex];
    if (!space) return;
    persistSpace(space);
    set({ activeSpace: space, historyIndex: nextIndex });
  },

  setModelBrowserOpen: (modelBrowserOpen) => set({ modelBrowserOpen }),
  setWorkspacePaneOpen: (workspacePaneOpen) => set({ workspacePaneOpen }),
  toggleWorkspacePane: () => set((state) => ({ workspacePaneOpen: !state.workspacePaneOpen })),
  openWorkspacePaneTab: (tab) => set({ workspacePaneOpen: true, workspacePaneTab: tab }),
  setProjectsTab: (projectsTab) => set({ projectsTab }),
  setComputerTab: (computerTab) => set({ computerTab }),
  setIntegrationsTab: (integrationsTab) => set({ integrationsTab }),
  setPlansTab: (plansTab) => set({ plansTab }),
  setShowLegacyRightRail: (showLegacyRightRail) => set({ showLegacyRightRail }),
  togglePlugin: (id) => {
    const current = get().disabledPluginIds;
    const exists = current.includes(id);
    const next = exists ? current.filter((item) => item !== id) : [...current, id];
    persistDisabledPlugins(next);
    set({ disabledPluginIds: next });
  },
  setPluginEnabled: (id, enabled) => {
    const current = get().disabledPluginIds;
    const next = enabled ? current.filter((item) => item !== id) : Array.from(new Set([...current, id]));
    persistDisabledPlugins(next);
    set({ disabledPluginIds: next });
  },
}));
