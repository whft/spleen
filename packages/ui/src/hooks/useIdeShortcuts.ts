import React from 'react';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';

const DIGIT_SPACE_MAP = new Map<string, IdeSpaceId>([
  ['1', 'home'],
  ['2', 'conversations'],
  ['3', 'projects'],
  ['4', 'agents'],
  ['5', 'plans'],
  ['6', 'computer'],
  ['7', 'research'],
  ['8', 'instructions'],
  ['9', 'integrations'],
  ['0', 'settings'],
]);

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
};

export function useIdeShortcuts(): void {
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && key === 'm') {
        event.preventDefault();
        const store = useIdeStore.getState();
        store.setModelBrowserOpen(!store.modelBrowserOpen);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && key === 'e') {
        event.preventDefault();
        useIdeStore.getState().toggleWorkspacePane();
        return;
      }

      if (isEditableTarget(event.target)) return;

      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const space = DIGIT_SPACE_MAP.get(event.key);
        if (space) {
          event.preventDefault();
          useIdeStore.getState().setActiveSpace(space);
          return;
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          useIdeStore.getState().goBack();
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          useIdeStore.getState().goForward();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
