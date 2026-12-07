import React from 'react';
import { useHostedPlatformLifecycle } from '@/hooks/useHostedPlatform';
import { useSwarmWorkspaceLifecycle } from '@/hooks/useSwarmWorkspace';
import { useInstructionsInspectorLifecycle } from '@/hooks/useInstructionsInspector';
import { ModelProviderBrowser } from '@/components/ide/ModelProviderBrowser';
import { QuotaDrawer } from '@/components/quota/QuotaDrawer';

export const PlatformOverlays: React.FC = () => {
  useHostedPlatformLifecycle();
  useSwarmWorkspaceLifecycle();
  useInstructionsInspectorLifecycle();

  return (
    <>
      <ModelProviderBrowser />
      <QuotaDrawer />
    </>
  );
};
