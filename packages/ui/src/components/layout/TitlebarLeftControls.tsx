import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Icon } from '@/components/icon/Icon';
import { SpleenLogo } from '@/components/ui/SpleenLogo';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/useUIStore';
import { useIdeStore } from '@/stores/useIdeStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { getInlineStartSide, useI18n } from '@/lib/i18n';
import { WindowsWindowControls } from '@/components/desktop/WindowsWindowControls';
import { formatShortcutForDisplay, getEffectiveShortcutCombo } from '@/lib/shortcuts';
import { invokeDesktop } from '@/lib/desktop';
import { useDesktopWindowControlsLayout } from '@/hooks/useDesktopWindowControlsLayout';
import { publishTitlebarControlsWidth } from './titlebarControlsWidth';
import { TooltipLabelWithShortcut } from '@/components/ui/action-toolbar';

const ICON_BUTTON_CLASS =
  'app-region-no-drag inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-interactive-hover hover:text-foreground focus-visible:bg-interactive-hover focus-visible:text-foreground motion-reduce:transition-none';

export const TitlebarLeftControls: React.FC = () => {
  const { t, locale, direction } = useI18n();
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const isSidebarOpen = useUIStore((state) => state.isSidebarOpen);
  const setCommandPaletteOpen = useUIStore((state) => state.setCommandPaletteOpen);
  const canGoBack = useIdeStore((state) => state.historyIndex > 0);
  const canGoForward = useIdeStore((state) => state.historyIndex < state.history.length - 1);
  const goBack = useIdeStore((state) => state.goBack);
  const goForward = useIdeStore((state) => state.goForward);
  const setActiveSpace = useIdeStore((state) => state.setActiveSpace);
  const shortcutOverrides = useUIStore((state) => state.shortcutOverrides);
  const clusterRef = React.useRef<HTMLDivElement | null>(null);

  const toggleShortcut = formatShortcutForDisplay(getEffectiveShortcutCombo('toggle_sidebar', shortcutOverrides));
  const handleNewSession = React.useCallback(() => {
    useUIStore.getState().closeMainSurfaces();
    useSessionUIStore.getState().openNewSessionDraft();
  }, []);
  const tabsShown = useUIStore((state) => state.sessionTabsEnabled && !(
    state.isScheduledTasksDialogOpen || state.isArchivePageOpen || state.isIntegrationsCatalogOpen
    || state.isUsageStatsPageOpen || state.isSourceBoardOpen || state.isOverviewOpen
    || state.worktreesPageProjectId !== null || (state.isolatedSpacesEnabled && state.spacesPageProjectId !== null)
    || state.runOverviewKey !== null || state.openGuestPageId !== null
  ));
  const { usesFramelessChrome, side: windowControlsSide } = useDesktopWindowControlsLayout();

  const handleOpenWindowsAppMenu = React.useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    void invokeDesktop('desktop_show_app_menu', {
      x: rect.left,
      y: rect.bottom,
      locale,
    }).catch((error) => {
      console.warn('[titlebar] failed to open app menu', error);
    });
  }, [locale]);

  React.useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const node = clusterRef.current;
    if (!node) {
      return;
    }

    const publishWidth = () => {
      const width = Math.max(node.getBoundingClientRect().width, node.scrollWidth);
      publishTitlebarControlsWidth(width);
    };

    publishWidth();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(publishWidth);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      data-titlebar-left-controls=""
      className="app-region-no-drag absolute inset-s-0 top-0 z-30 flex select-none items-center pe-2"
      style={{
        height: 'var(--oc-header-height, 3rem)',
        paddingInlineStart: 'var(--oc-titlebar-start-inset, 0.75rem)',
        maxWidth: isSidebarOpen ? 'var(--oc-left-sidebar-width, 100%)' : undefined,
      }}
    >
      <div ref={clusterRef} className="flex min-w-0 items-center gap-1.5">
        {usesFramelessChrome && windowControlsSide === getInlineStartSide(direction) ? (
          <WindowsWindowControls visible position={windowControlsSide} />
        ) : null}

        {usesFramelessChrome ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleOpenWindowsAppMenu}
                aria-label={t('header.actions.openAppMenuAria')}
                className={cn(ICON_BUTTON_CLASS, 'shrink-0')}
              >
                <SpleenLogo width={21} height={21} />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p>{t('header.actions.openAppMenu')}</p>
            </TooltipContent>
          </Tooltip>
        ) : null}

        {isSidebarOpen ? (
          <button
            type="button"
            onClick={() => setActiveSpace('home')}
            aria-label="Go to Home"
            className="group oc-sidebar-brand me-1 inline-flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 font-semibold tracking-tight text-foreground hover:bg-interactive-hover"
          >
            {usesFramelessChrome ? null : (
              <span className="oc-sidebar-brand-tile inline-flex items-center justify-center">
                <SpleenLogo width={20} height={20} variant="auto" />
              </span>
            )}
            <span className="oc-sidebar-brand-name truncate text-xs">Spleen</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={goBack}
          disabled={!canGoBack}
          aria-label="Back"
          className={cn(ICON_BUTTON_CLASS, 'shrink-0 disabled:opacity-35')}
        >
          <Icon name="arrow-left" className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={goForward}
          disabled={!canGoForward}
          aria-label="Forward"
          className={cn(ICON_BUTTON_CLASS, 'shrink-0 disabled:opacity-35')}
        >
          <Icon name="arrow-right" className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Global Search (Ctrl+K)"
          className={cn(ICON_BUTTON_CLASS, 'shrink-0')}
        >
          <Icon name="search" className="size-3.5" />
        </button>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleSidebar}
              data-sidebar-toggle=""
              aria-label={t('header.actions.openSessionsAria')}
              aria-pressed={isSidebarOpen}
              className={cn(ICON_BUTTON_CLASS, 'shrink-0', isSidebarOpen && 'text-foreground')}
            >
              <Icon name="panel-left" className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{t('header.actions.openSessionsWithShortcut', { shortcut: toggleShortcut })}</p>
          </TooltipContent>
        </Tooltip>

        {tabsShown ? null : (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleNewSession}
                aria-label={t('sessions.sidebar.header.actions.newSession')}
                className={cn(ICON_BUTTON_CLASS, '-ms-1 shrink-0')}
              >
                <Icon name="edit-box" className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <TooltipLabelWithShortcut label={t('sessions.sidebar.header.actions.newSession')} shortcut={formatShortcutForDisplay(getEffectiveShortcutCombo('new_chat', shortcutOverrides), '')} />
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );
};
