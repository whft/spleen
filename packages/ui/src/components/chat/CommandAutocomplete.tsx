import React from 'react';
import { cn } from '@/lib/utils';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useChatSessionSelection } from './chatColumnSession';
import { isCommandOfferedInComposer, selectCommandsForComposer, useCommandsStore } from '@/stores/useCommandsStore';
import { useComposerConfigDirectory } from '@/hooks/useComposerConfigDirectory';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';
import { isVSCodeRuntime } from '@/lib/desktop';
import { useMobileAutocompleteMaxHeight } from './useMobileAutocompleteMaxHeight';
import { mergeCommandAutocompleteItems, rankCommandAutocompleteItems, sinkUnavailableCommands } from './commandAutocompleteItems';
import { useGuestCommands } from '@/hooks/useGuestSurfaces';
import { reservedComposerCommandNames } from './composer/submit/guestCommands';
import { AutocompleteRowDetail } from './composer/ui/AutocompleteRowParts';
import { useAutocompleteSelectionScroll } from './composer/ui/useAutocompleteSelectionScroll';
import { useHeightMorph } from '@/lib/motion/useSizeMorph';
import { toast } from '@/components/ui/toast';
import { commandAvailability, SPLEEN_COMMANDS, type CommandContext } from '@/lib/commands/registry';
import { commandDescription } from '@/lib/commands/present';
import { PixelBeeSprite } from '@/components/swarm/PixelBeeSprite';

// Skills are not here: they have their own `$` picker.
type CommandSource = 'spleen' | 'opencode' | 'extension';

export interface CommandInfo {
  id: string;
  name: string;
  source: CommandSource;
  description?: string;
  searchAliases?: string[];
  agent?: string;
  model?: string;
  isBuiltIn?: boolean;
  isSpleen?: boolean;
  scope?: string;
  /** Name of the extension that contributed the command; shown as its badge. */
  extensionName?: string;
  unavailableReason?: string;
}

export interface CommandAutocompleteHandle {
  handleKeyDown: (key: string) => void;
}

interface CommandAutocompleteProps {
  searchQuery: string;
  onCommandSelect: (command: CommandInfo) => void;
  onClose: () => void;
  style?: React.CSSProperties;
  turnRunning?: boolean;
}

export const CommandAutocomplete = React.forwardRef<CommandAutocompleteHandle, CommandAutocompleteProps>(({
  searchQuery,
  onCommandSelect,
  onClose,
  style,
  turnRunning = false,
}, ref) => {
  const { t } = useI18n();
  const currentSessionId = useChatSessionSelection().sessionId;
  const hasSession = Boolean(currentSessionId);
  const hasNewSessionDraft = useSessionUIStore((state) => Boolean(state.newSessionDraft?.open));
  const isMobile = useUIStore((state) => state.isMobile);
  const fullLayout = !isMobile && !isVSCodeRuntime();

  // Commands belong to the directory the composer sends to — the session's
  // own directory, or the Chats root for a chat draft — not to the project
  // the app was on last.
  const effectiveDirectory = useEffectiveDirectory();
  const commandsTarget = useComposerConfigDirectory(effectiveDirectory);
  const commandsWithMetadata = useCommandsStore((s) => selectCommandsForComposer(s, commandsTarget));
  const loadCommandsForDirectory = useCommandsStore((s) => s.loadCommands);
  const refreshCommands = React.useCallback(() => {
    if (commandsTarget.status === 'pending') return;
    return loadCommandsForDirectory(commandsTarget.directory);
  }, [commandsTarget, loadCommandsForDirectory]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const selectedIndexRef = React.useRef(0);
  const itemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const { listRef, onKeyboardNavigate } = useAutocompleteSelectionScroll(selectedIndex, itemRefs);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  // Narrowing as the user types, the box eases into its new height; the
  // edge it is anchored to stays put.
  useHeightMorph(containerRef);
  // A caret placement brings its own max-height.
  const mobileMaxHeight = useMobileAutocompleteMaxHeight(containerRef, style?.maxHeight === undefined);
  const ignoreClickRef = React.useRef(false);
  const pointerStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const pointerMovedRef = React.useRef(false);

  React.useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target || !containerRef.current) {
        return;
      }
      if (containerRef.current.contains(target)) {
        return;
      }
      onClose();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [onClose]);

  React.useEffect(() => {
    // Force refresh to get latest project context when mounting
    void refreshCommands();
  }, [refreshCommands]);

  const reservedCommandNames = React.useMemo(
    () => reservedComposerCommandNames(commandsWithMetadata),
    [commandsWithMetadata],
  );
  const guestCommands = useGuestCommands(reservedCommandNames);

  // The list depends on the registries, not on what is typed: it is built
  // once per registry change, and only the ranking follows the query.
  const allCommands = React.useMemo<CommandInfo[]>(() => {
    const customCommands: CommandInfo[] = commandsWithMetadata.filter(isCommandOfferedInComposer).map((cmd, index) => ({
      id: `opencode:${cmd.scope ?? 'global'}:${cmd.name}:${cmd.agent ?? ''}:${cmd.model ?? ''}:${index}`,
      name: cmd.name,
      source: 'opencode',
      description: cmd.description,
      agent: cmd.agent ?? undefined,
      model: cmd.model ?? undefined,
      isBuiltIn: cmd.name === 'init' || cmd.name === 'review',
      // It reaches OpenCode through our managed config, but it is ours.
      isSpleen: cmd.name === 'new-extension',
      scope: cmd.scope,
    }));

    const commandContext: CommandContext = { hasSession, hasDraft: hasNewSessionDraft, turnRunning, fullLayout };
    const builtInCommands: CommandInfo[] = [
      ...(hasSession
        ? [{ id: 'spleen:init', name: 'init', source: 'spleen' as const, description: t('chat.commandAutocomplete.command.initDescription'), isBuiltIn: true }]
        : []
      ),
      ...SPLEEN_COMMANDS.map((command): CommandInfo => {
        const availability = commandAvailability(command, commandContext);
        return {
          id: command.id,
          name: command.name,
          source: 'spleen',
          description: commandDescription(t, command),
          searchAliases: command.aliases.length > 0 ? [...command.aliases] : undefined,
          isBuiltIn: command.opencodeBuiltIn,
          isSpleen: !command.opencodeBuiltIn,
          unavailableReason: availability.available ? undefined : t(availability.reasonKey),
        };
      }),
    ];
    const extensionCommands: CommandInfo[] = guestCommands.map((entry) => ({
      id: `extension:${entry.guestId}:${entry.command.name}`,
      name: entry.command.name,
      source: 'extension',
      description: entry.command.description,
      extensionName: entry.guestName,
    }));
    return [
      ...mergeCommandAutocompleteItems(builtInCommands, customCommands),
      ...extensionCommands,
    ];
  }, [hasSession, hasNewSessionDraft, turnRunning, fullLayout, commandsWithMetadata, guestCommands, t]);
  const commands = React.useMemo(() => {
    return sinkUnavailableCommands(rankCommandAutocompleteItems(allCommands, searchQuery), searchQuery);
  }, [allCommands, searchQuery]);

  const selectCommand = React.useCallback((command: CommandInfo) => {
    if (command.unavailableReason) {
      toast.info(`/${command.name}: ${command.unavailableReason}`);
      return;
    }
    onCommandSelect(command);
  }, [onCommandSelect]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [commands]);

  React.useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  React.useImperativeHandle(ref, () => ({
    handleKeyDown: (key: string) => {
      const total = commands.length;
      if (key === 'Escape') {
        onClose();
        return;
      }

      if (total === 0) {
        return;
      }

      if (key === 'ArrowDown') {
        onKeyboardNavigate();
        setSelectedIndex((prev) => (prev + 1) % total);
        return;
      }

      if (key === 'ArrowUp') {
        onKeyboardNavigate();
        setSelectedIndex((prev) => (prev - 1 + total) % total);
        return;
      }

      if (key === 'Enter' || key === 'Tab') {
        const safeIndex = ((selectedIndexRef.current % total) + total) % total;
        const command = commands[safeIndex];
        if (command) {
          selectCommand(command);
        }
      }
    }
  }), [commands, onClose, selectCommand, onKeyboardNavigate]);


  return (
    <div
      ref={containerRef}
      className="absolute z-[100] min-w-0 w-full max-w-[560px] max-h-64 oc-glass-popover oc-glass-floating rounded-xl bottom-full mb-2 inset-s-0 flex flex-col"
      style={mobileMaxHeight !== undefined ? { ...style, maxHeight: mobileMaxHeight } : style}
    >
      <ScrollableOverlay ref={listRef} preventOverscroll outerClassName="flex-1 min-h-0" className="p-1">
          <div>
            {commands.map((command, index) => {
              return (
                <div
                  key={command.id}
                  ref={(el) => { itemRefs.current[index] = el; }}
                  className={cn(
                    "flex items-center gap-2 px-2 py-1.5 cursor-pointer rounded-lg typography-ui-label",
                    index === selectedIndex && "bg-interactive-selection",
                    command.unavailableReason && "opacity-60"
                  )}
                  aria-disabled={command.unavailableReason ? true : undefined}
                  // Block the focus transfer the tap would perform: the textarea
                  // must stay focused so selecting a command doesn't dismiss the
                  // soft keyboard (the blur raced the keyboard-hide trigger and
                  // won against the deferred refocus).
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerDown={(event) => {
                    if (event.pointerType !== 'touch') {
                      return;
                    }
                    pointerStartRef.current = { x: event.clientX, y: event.clientY };
                    pointerMovedRef.current = false;
                  }}
                  onPointerMove={(event) => {
                    if (event.pointerType !== 'touch' || !pointerStartRef.current) {
                      return;
                    }
                    const dx = event.clientX - pointerStartRef.current.x;
                    const dy = event.clientY - pointerStartRef.current.y;
                    if (Math.hypot(dx, dy) > 6) {
                      pointerMovedRef.current = true;
                    }
                  }}
                  onPointerUp={(event) => {
                    if (event.pointerType !== 'touch') {
                      return;
                    }
                    const didMove = pointerMovedRef.current;
                    pointerStartRef.current = null;
                    pointerMovedRef.current = false;
                    if (didMove) {
                      return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    ignoreClickRef.current = true;
                    selectCommand(command);
                  }}
                  onPointerCancel={() => {
                    pointerStartRef.current = null;
                    pointerMovedRef.current = false;
                  }}
                  onClick={() => {
                    if (ignoreClickRef.current) {
                      ignoreClickRef.current = false;
                      return;
                    }
                    selectCommand(command);
                  }}
                  onMouseMove={() => {
                    setSelectedIndex(index);
                  }}
                >
                  {command.name === 'swarm' ? (
                    <>
                      <PixelBeeSprite state="coding" size={18} className="shrink-0" />
                      <span className="shrink-0 font-semibold text-[#58a6ff]">swarm</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {command.unavailableReason ?? command.description}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="max-w-[60%] shrink-0 truncate font-medium">/{command.name}</span>
                      <AutocompleteRowDetail
                        scope={command.isSpleen ? 'spleen' : command.isBuiltIn ? 'opencode' : command.scope === 'project' ? 'project' : command.scope ? 'user' : null}
                        extension={command.extensionName}
                        description={command.unavailableReason ?? command.description}
                      />
                    </>
                  )}
                </div>
              );
            })}
            {commands.length === 0 && (
              <div className="px-2 py-1.5 typography-ui-label text-muted-foreground">
                {t('chat.commandAutocomplete.empty')}
              </div>
            )}
          </div>
      </ScrollableOverlay>
      {!isMobile && (
        <div className="px-3 py-1.5 border-t typography-meta text-muted-foreground">
          {t('chat.autocomplete.keyboardHint')}
        </div>
      )}
    </div>
  );
});

CommandAutocomplete.displayName = 'CommandAutocomplete';
