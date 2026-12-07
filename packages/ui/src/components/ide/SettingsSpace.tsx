import React from 'react';
import { SettingsView } from '@/components/views/SettingsView';

export const SettingsSpace: React.FC = () => (
  <div className="h-full w-full overflow-hidden bg-[var(--surface-background)]">
    <SettingsView isWindowed />
  </div>
);
