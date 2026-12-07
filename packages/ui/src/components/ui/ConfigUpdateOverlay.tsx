import React from "react";
import {
  getConfigUpdateSnapshot,
  subscribeConfigUpdate,
} from "@/lib/configUpdate";
import { SpleenLogo } from "./SpleenLogo";

export const ConfigUpdateOverlay: React.FC = () => {
  const [{ isUpdating }, setState] = React.useState(() => getConfigUpdateSnapshot());

  React.useEffect(() => {
    return subscribeConfigUpdate(setState);
  }, []);

  if (!isUpdating) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95">
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
        <SpleenLogo width={28} height={28} isAnimated />
        <span className="typography-ui-label text-foreground">Updating workspace configuration…</span>
      </div>
    </div>
  );
};
