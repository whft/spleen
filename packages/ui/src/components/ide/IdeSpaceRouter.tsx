import React from 'react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { useIdeStore } from '@/stores/useIdeStore';

const HomeSpace = React.lazy(() => import('./HomeSpace').then((m) => ({ default: m.HomeSpace })));
const SpleenBotSpace = React.lazy(() => import('./SpleenBotSpace').then((m) => ({ default: m.SpleenBotSpace })));
const ProjectsSpace = React.lazy(() => import('./ProjectsSpace').then((m) => ({ default: m.ProjectsSpace })));
const AgentStudioSpace = React.lazy(() => import('./AgentStudioSpace').then((m) => ({ default: m.AgentStudioSpace })));
const PlansAutomationsSpace = React.lazy(() => import('./PlansAutomationsSpace').then((m) => ({ default: m.PlansAutomationsSpace })));
const ResearchSpace = React.lazy(() => import('./ResearchSpace').then((m) => ({ default: m.ResearchSpace })));
const InstructionsStudioSpace = React.lazy(() => import('./InstructionsStudioSpace').then((m) => ({ default: m.InstructionsStudioSpace })));
const IntegrationsSpace = React.lazy(() => import('./IntegrationsSpace').then((m) => ({ default: m.IntegrationsSpace })));
const SettingsSpace = React.lazy(() => import('./SettingsSpace').then((m) => ({ default: m.SettingsSpace })));

const SpaceFallback = (
  <div className="flex h-full w-full items-center justify-center bg-background">
    <Spinner className="size-5" />
  </div>
);

export const IdeSpaceRouter: React.FC = () => {
  const activeSpace = useIdeStore((s) => s.activeSpace);

  if (activeSpace === 'conversations') {
    return null;
  }

  return (
    <div
      data-testid={`ide-space-${activeSpace}`}
      className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-background"
    >
      <ErrorBoundary>
        <React.Suspense fallback={SpaceFallback}>
          {activeSpace === 'home' ? <HomeSpace /> : null}
          {activeSpace === 'bot' ? <SpleenBotSpace /> : null}
          {activeSpace === 'projects' ? <ProjectsSpace /> : null}
          {activeSpace === 'agents' ? <AgentStudioSpace /> : null}
          {activeSpace === 'plans' ? <PlansAutomationsSpace /> : null}
          {activeSpace === 'computer' ? <SpleenBotSpace initialComputerTab="desktop" /> : null}
          {activeSpace === 'research' ? <ResearchSpace /> : null}
          {activeSpace === 'instructions' ? <InstructionsStudioSpace /> : null}
          {activeSpace === 'integrations' ? <IntegrationsSpace /> : null}
          {activeSpace === 'settings' ? <SettingsSpace /> : null}
        </React.Suspense>
      </ErrorBoundary>
    </div>
  );
};
