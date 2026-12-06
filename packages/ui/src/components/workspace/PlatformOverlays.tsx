import React from 'react';
import { useHostedPlatformLifecycle } from '@/hooks/useHostedPlatform';
import { useSwarmWorkspaceLifecycle } from '@/hooks/useSwarmWorkspace';
import { useInstructionsInspectorLifecycle } from '@/hooks/useInstructionsInspector';
import { HostedModelSelector } from '@/components/models/HostedModelSelector';
import { OrchestratorDialog } from '@/components/models/OrchestratorDialog';
import { QuotaDrawer } from '@/components/quota/QuotaDrawer';
import { SwarmWorkspaceDrawer } from '@/components/swarm/SwarmWorkspaceDrawer';
import { InstructionsInspectorDialog } from '@/components/instructions/InstructionsInspectorDialog';
import { MissionHubDrawer } from '@/components/workspace/MissionHubDrawer';

export const PlatformOverlays: React.FC = () => {
  useHostedPlatformLifecycle();
  useSwarmWorkspaceLifecycle();
  useInstructionsInspectorLifecycle();

  return (
    <>
      <HostedModelSelector />
      <OrchestratorDialog />
      <QuotaDrawer />
      <SwarmWorkspaceDrawer />
      <InstructionsInspectorDialog />
      <MissionHubDrawer />
    </>
  );
};
