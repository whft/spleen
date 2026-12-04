import React from 'react';
import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { getTourTrack, type TourTrackId } from '@/components/onboarding/tourTracks';

const STORAGE_KEY = 'spleen.onboarding.v1';

type StoredOnboarding = {
  dismissed: boolean;
  completedSetup: boolean;
  completedTours: TourTrackId[];
};

export type SetupCheckStatus = 'ready' | 'action' | 'optional';

export type SetupCheckItem = {
  id: string;
  label: string;
  required: boolean;
  status: SetupCheckStatus;
  detail: string;
};

type OnboardingMode = 'closed' | 'welcome' | 'setup' | 'tour';

type OnboardingStore = {
  mode: OnboardingMode;
  activeTrackId: TourTrackId;
  stepIndex: number;
  dismissed: boolean;
  completedSetup: boolean;
  completedTours: TourTrackId[];
  checks: SetupCheckItem[];
  checking: boolean;
  openWelcome: () => void;
  openSetup: () => void;
  startTour: (trackId: TourTrackId) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipAll: () => void;
  finishSetup: () => void;
  finishTour: () => void;
  resetOnboarding: () => void;
  setChecks: (checks: SetupCheckItem[], checking: boolean) => void;
};

const readStored = (): StoredOnboarding => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { dismissed: false, completedSetup: false, completedTours: [] };
    const parsed = JSON.parse(raw);
    return {
      dismissed: Boolean(parsed?.dismissed),
      completedSetup: Boolean(parsed?.completedSetup),
      completedTours: Array.isArray(parsed?.completedTours) ? parsed.completedTours : [],
    };
  } catch {
    return { dismissed: false, completedSetup: false, completedTours: [] };
  }
};

const writeStored = (next: StoredOnboarding) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return;
  }
};

const initial = readStored();

export const useOnboardingStore = create<OnboardingStore>((set, get) => ({
  mode: 'closed',
  activeTrackId: 'essentials',
  stepIndex: 0,
  dismissed: initial.dismissed,
  completedSetup: initial.completedSetup,
  completedTours: initial.completedTours,
  checks: [],
  checking: false,
  openWelcome: () => set({ mode: 'welcome' }),
  openSetup: () => set({ mode: 'setup' }),
  startTour: (trackId) => set({ mode: 'tour', activeTrackId: trackId, stepIndex: 0 }),
  nextStep: () => {
    const { activeTrackId, stepIndex, finishTour } = get();
    const track = getTourTrack(activeTrackId);
    if (stepIndex + 1 >= track.steps.length) {
      finishTour();
    } else {
      set({ stepIndex: stepIndex + 1 });
    }
  },
  prevStep: () => set((state) => ({ stepIndex: Math.max(0, state.stepIndex - 1) })),
  skipAll: () => {
    const state = get();
    writeStored({ dismissed: true, completedSetup: state.completedSetup, completedTours: state.completedTours });
    set({ mode: 'closed', dismissed: true });
  },
  finishSetup: () => {
    const state = get();
    writeStored({ dismissed: true, completedSetup: true, completedTours: state.completedTours });
    set({ mode: 'closed', dismissed: true, completedSetup: true });
  },
  finishTour: () => {
    const state = get();
    const completedTours = state.completedTours.includes(state.activeTrackId)
      ? state.completedTours
      : [...state.completedTours, state.activeTrackId];
    writeStored({ dismissed: true, completedSetup: state.completedSetup, completedTours });
    set({ mode: 'closed', dismissed: true, completedTours });
  },
  resetOnboarding: () => {
    writeStored({ dismissed: false, completedSetup: false, completedTours: [] });
    set({ mode: 'welcome', dismissed: false, completedSetup: false, completedTours: [], stepIndex: 0 });
  },
  setChecks: (checks, checking) => set({ checks, checking }),
}));

export async function runLiveSetupChecks(): Promise<SetupCheckItem[]> {
  useOnboardingStore.getState().setChecks(useOnboardingStore.getState().checks, true);
  const projects = useProjectsStore.getState().projects;
  const providers = useConfigStore.getState().providers;
  const currentModelId = useConfigStore.getState().currentModelId;
  const resolver = getRuntimeUrlResolver();

  const health = await runtimeFetch(resolver.api('/health')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const cuStatus = await runtimeFetch(resolver.api('/api/computer-use/status')).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  const openCodeReady = Boolean(health?.isOpenCodeReady || health?.openCodeRunning);
  const hasProvider = providers.length > 0;
  const hasModel = Boolean(currentModelId);
  const hasProject = projects.length > 0;
  const cuAvailable = Boolean(cuStatus?.available);

  const checks: SetupCheckItem[] = [
    {
      id: 'opencode',
      label: 'OpenCode Runtime',
      required: true,
      status: openCodeReady ? 'ready' : 'action',
      detail: openCodeReady ? 'Bundled OpenCode engine is running and ready.' : 'Waiting for OpenCode runtime connection.',
    },
    {
      id: 'provider',
      label: 'AI Provider & Model',
      required: true,
      status: hasProvider && hasModel ? 'ready' : 'action',
      detail: hasProvider && hasModel
        ? `Connected (${providers.length} provider(s), active model ${currentModelId}).`
        : 'Connect a provider or pick a free OpenCode Zen model in Settings → Providers.',
    },
    {
      id: 'project',
      label: 'Project Workspace',
      required: true,
      status: hasProject ? 'ready' : 'action',
      detail: hasProject ? `${projects.length} project(s) ready.` : 'Add or open a local folder to start coding.',
    },
    {
      id: 'computer-use',
      label: 'Windows Computer Use (Optional)',
      required: false,
      status: cuAvailable ? 'ready' : 'optional',
      detail: cuAvailable
        ? 'Native Win32 + IUIAutomation driver connected.'
        : 'Optional — available automatically when running inside the Windows Desktop host.',
    },
  ];

  useOnboardingStore.getState().setChecks(checks, false);
  return checks;
}

export function useOnboardingController() {
  const mode = useOnboardingStore((s) => s.mode);
  const activeTrackId = useOnboardingStore((s) => s.activeTrackId);
  const stepIndex = useOnboardingStore((s) => s.stepIndex);
  const dismissed = useOnboardingStore((s) => s.dismissed);
  const projectsCount = useProjectsStore((s) => s.projects.length);
  const hasActiveSession = useSessionUIStore((s) => Boolean(s.currentSessionId));
  const [targetRect, setTargetRect] = React.useState<DOMRect | null>(null);

  React.useEffect(() => {
    if (dismissed) return;
    if (projectsCount > 0 || hasActiveSession) {
      useOnboardingStore.getState().skipAll();
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const latest = useOnboardingStore.getState();
      if (!latest.dismissed && latest.mode === 'closed' && useProjectsStore.getState().projects.length === 0) {
        latest.openWelcome();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dismissed, projectsCount, hasActiveSession]);

  React.useEffect(() => {
    if (mode === 'setup') {
      void runLiveSetupChecks();
    }
  }, [mode]);

  React.useEffect(() => {
    if (mode !== 'tour') {
      setTargetRect(null);
      return;
    }
    const track = getTourTrack(activeTrackId);
    const step = track.steps[stepIndex];
    const measure = () => {
      if (!step?.targetSelector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(step.targetSelector);
      setTargetRect(el ? el.getBoundingClientRect() : null);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [activeTrackId, mode, stepIndex]);

  return { targetRect };
}
