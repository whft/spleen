import React from 'react';
import { Button } from '@/components/ui/button';
import { SettingsSection } from '@/components/sections/shared/SettingsSection';
import { useUIStore } from '@/stores/useUIStore';
import { useOnboardingStore } from '@/hooks/useOnboardingController';
import { useSessionImportStore } from '@/hooks/useSessionImportDialog';
import { TOUR_TRACKS } from './tourTracks';

export const OnboardingSettingsSection: React.FC = () => {
  const completedSetup = useOnboardingStore((state) => state.completedSetup);
  const completedTours = useOnboardingStore((state) => state.completedTours);
  const openWelcome = useOnboardingStore((state) => state.openWelcome);
  const openSetup = useOnboardingStore((state) => state.openSetup);
  const startTour = useOnboardingStore((state) => state.startTour);
  const setSettingsDialogOpen = useUIStore((state) => state.setSettingsDialogOpen);

  const launch = (fn: () => void) => {
    setSettingsDialogOpen(false);
    fn();
  };

  return (
    <SettingsSection
      title="Guided Setup & Interactive Tutorials"
      description="Launch the live-validated setup checklist or replay contextual tours for Spleen's core workspace, Computer Use, remote access, and session import."
    >
      <div className="flex flex-wrap items-center gap-2 py-2">
        <Button size="sm" variant="outline" onClick={() => launch(openSetup)}>
          {completedSetup ? 'Re-run Guided Setup' : 'Open Guided Setup'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => launch(openWelcome)}>
          Replay Welcome
        </Button>
        <Button size="sm" variant="outline" onClick={() => launch(() => useSessionImportStore.getState().openDialog({ mode: 'import', provider: 'all' }))}>
          Import External Session
        </Button>
      </div>
      <div className="grid gap-2 pt-1 sm:grid-cols-3">
        {TOUR_TRACKS.map((track) => {
          const done = completedTours.includes(track.id);
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => launch(() => startTour(track.id))}
              className="flex flex-col items-start gap-1 rounded-lg border border-border/60 bg-background/40 p-2.5 text-start transition hover:border-border hover:bg-interactive-hover/30"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="typography-ui-label font-medium text-foreground">{track.title}</span>
                {done ? (
                  <span className="rounded bg-status-success/15 px-1.5 py-0.5 text-[10px] font-medium text-status-success">
                    Done
                  </span>
                ) : null}
              </div>
              <span className="typography-micro text-muted-foreground">{track.subtitle}</span>
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
};
