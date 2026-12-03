import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { useUIStore } from '@/stores/useUIStore';
import { getTourTrack, TOUR_TRACKS } from './tourTracks';
import { runLiveSetupChecks, useOnboardingController, useOnboardingStore } from '@/hooks/useOnboardingController';

export const OnboardingExperience: React.FC = () => {
  const { targetRect } = useOnboardingController();
  const mode = useOnboardingStore((s) => s.mode);
  const activeTrackId = useOnboardingStore((s) => s.activeTrackId);
  const stepIndex = useOnboardingStore((s) => s.stepIndex);
  const checks = useOnboardingStore((s) => s.checks);
  const checking = useOnboardingStore((s) => s.checking);
  const openSetup = useOnboardingStore((s) => s.openSetup);
  const startTour = useOnboardingStore((s) => s.startTour);
  const nextStep = useOnboardingStore((s) => s.nextStep);
  const prevStep = useOnboardingStore((s) => s.prevStep);
  const skipAll = useOnboardingStore((s) => s.skipAll);
  const finishSetup = useOnboardingStore((s) => s.finishSetup);

  if (mode === 'closed') return null;

  if (mode === 'welcome') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div className="oc-glass-popover oc-modal-shadow oc-window-corners w-full max-w-md border border-border p-5 text-foreground">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="typography-settings-page-title">Welcome to Spleen</h2>
              <p className="mt-1 typography-meta text-muted-foreground">
                Your persistent autonomous AI workspace. Configure your environment in seconds or take a quick interactive tour.
              </p>
            </div>
            <button
              type="button"
              onClick={skipAll}
              className="rounded-md p-1 text-muted-foreground hover:bg-interactive-hover/50 hover:text-foreground"
              aria-label="Skip onboarding"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={openSetup}
              className="w-full rounded-lg bg-primary px-3.5 py-2 typography-ui-label font-medium text-primary-foreground hover:opacity-95"
            >
              Get Started (Guided Setup)
            </button>
            <button
              type="button"
              onClick={() => startTour('essentials')}
              className="w-full rounded-lg border border-border bg-card px-3.5 py-2 typography-ui-label font-medium hover:bg-interactive-hover/50"
            >
              Take a Quick Tour
            </button>
            <button
              type="button"
              onClick={skipAll}
              className="w-full rounded-lg px-3.5 py-1.5 typography-meta text-muted-foreground hover:text-foreground"
            >
              Skip for Now
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'setup') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div className="oc-glass-popover oc-modal-shadow oc-window-corners w-full max-w-lg border border-border p-5 text-foreground">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="typography-settings-page-title">Guided Setup</h2>
              <p className="mt-1 typography-meta text-muted-foreground">
                Live validation checks your real OpenCode runtime, providers, and workspace state.
              </p>
            </div>
            <button
              type="button"
              onClick={skipAll}
              className="rounded-md p-1 text-muted-foreground hover:bg-interactive-hover/50 hover:text-foreground"
              aria-label="Close setup"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-2">
            {checks.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="typography-ui-label font-medium">{item.label}</span>
                    <span className="rounded border border-border px-1.5 py-0.5 typography-micro text-muted-foreground">
                      {item.required ? 'Required' : 'Optional'}
                    </span>
                  </div>
                  <p className="mt-0.5 typography-micro text-muted-foreground">{item.detail}</p>
                </div>
                <span
                  className={
                    item.status === 'ready'
                      ? 'shrink-0 rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-background)] px-2 py-0.5 typography-micro text-[var(--status-success)]'
                      : item.status === 'action'
                        ? 'shrink-0 rounded-full border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] px-2 py-0.5 typography-micro text-[var(--status-warning)]'
                        : 'shrink-0 rounded-full border border-border bg-surface-muted px-2 py-0.5 typography-micro text-muted-foreground'
                  }
                >
                  {item.status === 'ready' ? 'Ready' : item.status === 'action' ? 'Needs setup' : 'Optional'}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checking}
                onClick={() => void runLiveSetupChecks()}
                className="rounded-md border border-border bg-card px-2.5 py-1.5 typography-micro font-medium hover:bg-interactive-hover/50"
              >
                {checking ? 'Checking...' : 'Re-check Status'}
              </button>
              <button
                type="button"
                onClick={() => {
                  finishSetup();
                  useUIStore.getState().setSettingsDialogOpen(true);
                }}
                className="rounded-md border border-border bg-card px-2.5 py-1.5 typography-micro font-medium hover:bg-interactive-hover/50"
              >
                Open Settings
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startTour('essentials')}
                className="rounded-md border border-border px-2.5 py-1.5 typography-micro font-medium hover:bg-interactive-hover/50"
              >
                Take Tour
              </button>
              <button
                type="button"
                onClick={finishSetup}
                className="rounded-md bg-primary px-3 py-1.5 typography-micro font-medium text-primary-foreground"
              >
                Finish
              </button>
            </div>
          </div>

          <div className="mt-3 border-t border-border pt-3">
            <p className="typography-micro text-muted-foreground">Optional Feature Tutorials:</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {TOUR_TRACKS.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => startTour(track.id)}
                  className="rounded-md border border-border bg-background px-2 py-1 typography-micro hover:bg-interactive-hover/50"
                >
                  {track.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const track = getTourTrack(activeTrackId);
  const step = track.steps[stepIndex] ?? track.steps[0];
  const isLast = stepIndex + 1 >= track.steps.length;

  const cardStyle: React.CSSProperties = targetRect
    ? {
        position: 'fixed',
        top: Math.min(window.innerHeight - 230, Math.max(16, targetRect.bottom + 12)),
        left: Math.min(window.innerWidth - 380, Math.max(16, targetRect.left)),
      }
    : {
        position: 'fixed',
        bottom: 24,
        right: 24,
      };

  return (
    <>
      {targetRect ? (
        <div
          style={{
            position: 'fixed',
            top: Math.max(0, targetRect.top - 4),
            left: Math.max(0, targetRect.left - 4),
            width: targetRect.width + 8,
            height: targetRect.height + 8,
            pointerEvents: 'none',
            zIndex: 49,
          }}
          className="rounded-lg border-2 border-primary shadow-[0_0_0_9999px_rgba(5,8,15,0.45)] transition-all duration-150"
        />
      ) : null}

      <div
        style={cardStyle}
        className="oc-glass-popover oc-modal-shadow oc-window-corners z-50 w-[360px] max-w-[calc(100vw-2rem)] border border-border p-4 text-foreground"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="typography-micro font-medium text-primary">
            {track.title} · Step {stepIndex + 1} of {track.steps.length}
          </span>
          <button
            type="button"
            onClick={skipAll}
            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Skip tutorial"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>

        <h3 className="mt-1.5 typography-ui-header font-semibold">{step.title}</h3>
        <p className="mt-1 typography-meta text-muted-foreground">{step.description}</p>
        {step.actionHint ? (
          <p className="mt-2 rounded-md border border-border bg-card px-2.5 py-1.5 typography-micro text-foreground">
            {step.actionHint}
          </p>
        ) : null}

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={skipAll}
            className="typography-micro text-muted-foreground hover:text-foreground"
          >
            Skip Tutorial
          </button>
          <div className="flex items-center gap-1.5">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={prevStep}
                className="rounded-md border border-border bg-card px-2.5 py-1 typography-micro font-medium hover:bg-interactive-hover/50"
              >
                Back
              </button>
            ) : null}
            {!isLast ? (
              <button
                type="button"
                onClick={nextStep}
                className="rounded-md border border-border px-2.5 py-1 typography-micro text-muted-foreground hover:text-foreground"
              >
                Skip Step
              </button>
            ) : null}
            <button
              type="button"
              onClick={nextStep}
              className="rounded-md bg-primary px-3 py-1 typography-micro font-medium text-primary-foreground"
            >
              {isLast ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
