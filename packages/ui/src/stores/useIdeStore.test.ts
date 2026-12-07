import { describe, expect, test } from 'bun:test';
import { useIdeStore } from './useIdeStore';

describe('useIdeStore', () => {
  test('tracks space navigation history with back and forward', () => {
    useIdeStore.setState({ activeSpace: 'home', history: ['home'], historyIndex: 0 });

    useIdeStore.getState().setActiveSpace('agents');
    useIdeStore.getState().setActiveSpace('plans');
    expect(useIdeStore.getState().activeSpace).toBe('plans');
    expect(useIdeStore.getState().history).toEqual(['home', 'agents', 'plans']);

    useIdeStore.getState().goBack();
    expect(useIdeStore.getState().activeSpace).toBe('agents');

    useIdeStore.getState().goBack();
    expect(useIdeStore.getState().activeSpace).toBe('home');

    useIdeStore.getState().goForward();
    expect(useIdeStore.getState().activeSpace).toBe('agents');
  });

  test('manages workspace split pane and model browser state', () => {
    useIdeStore.getState().openWorkspacePaneTab('terminal');
    expect(useIdeStore.getState().workspacePaneOpen).toBe(true);
    expect(useIdeStore.getState().workspacePaneTab).toBe('terminal');

    useIdeStore.getState().toggleWorkspacePane();
    expect(useIdeStore.getState().workspacePaneOpen).toBe(false);

    useIdeStore.getState().setModelBrowserOpen(true);
    expect(useIdeStore.getState().modelBrowserOpen).toBe(true);
  });

  test('opens reader pane tabs and toggles plugins', () => {
    useIdeStore.getState().openWorkspacePaneTab('discord');
    expect(useIdeStore.getState().workspacePaneOpen).toBe(true);
    expect(useIdeStore.getState().workspacePaneTab).toBe('discord');

    useIdeStore.getState().openWorkspacePaneTab('unknowncheats');
    expect(useIdeStore.getState().workspacePaneTab).toBe('unknowncheats');

    useIdeStore.getState().setPluginEnabled('discord', false);
    expect(useIdeStore.getState().disabledPluginIds).toContain('discord');

    useIdeStore.getState().togglePlugin('discord');
    expect(useIdeStore.getState().disabledPluginIds).not.toContain('discord');
  });
});
