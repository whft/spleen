import type { useComposerSessionScope } from './useComposerSessionScope';
import type { useComposerSelection } from './useComposerSelection';
import type { useComposerDraftText } from './useComposerDraftText';
import type { useComposerHistorySearchState } from './useComposerHistorySearchState';
import type { useComposerEditorState } from './useComposerEditorState';
import type { useComposerColumn } from './useComposerColumn';
import type { useComposerExpansion } from './useComposerExpansion';
import type { useComposerPreferences } from './useComposerPreferences';
import type { useI18n } from '@/lib/i18n';
import type { useComposerDraftHistory } from './useComposerDraftHistory';
import { type QueuedMessage } from '@/stores/messageQueueStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import * as sessionActions from '@/sync/session-actions';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { createChatDraftIdentity, type ChatDraftIdentity } from '@/lib/chatDraftPersistence';
import { toast } from '@/components/ui';
import { planLocalSlashCommand, SESSION_IMPORT_COMMANDS } from '../../composer/submit/slashCommands';
import { useSessionImportStore, type ImportProvider } from '@/hooks/useSessionImportDialog';
import { createNewSwarm, useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { createOrchestratorPlan, useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { setSessionGoal } from '@/lib/sessionGoalActions';
import { useIdeStore } from '@/stores/useIdeStore';
import { runForkCommand } from '../../composer/submit/forkCommand';
import type { ChatInputProps } from './chatInputProps';
import type { createComposerSubmitErrorMessage } from './createComposerSubmitErrorMessage';

type ActionCommandContext = Pick<ReturnType<typeof useComposerDraftText>, 'setMessage' | 'confirmedMentionsRef'>
    & Pick<ReturnType<typeof useComposerHistorySearchState>, 'setPromptHistorySearch'>
    & Pick<ReturnType<typeof useComposerEditorState>, 'composerRef'>
    & Pick<ReturnType<typeof useComposerColumn>, 'openTimelineDialog'>
    & Pick<ReturnType<typeof useI18n>, 't'>
    & Pick<ReturnType<typeof useComposerDraftHistory>, 'persistDraftImmediately' | 'messageHistory'>
    & Pick<ReturnType<typeof useComposerSessionScope>, 'chatDraftIdentity' | 'isBtwActive' | 'setReviewDialogOpen' | 'currentDirectory'>
    & Pick<ReturnType<typeof useComposerExpansion>, 'setExpandedInput'>
    & Pick<ReturnType<typeof useComposerPreferences>, 'isMobile'>
    & Pick<ChatInputProps, 'scrollToBottom'>
    & Pick<ReturnType<typeof useComposerSelection>, 'currentProviderId' | 'currentModelId' | 'currentAgentName' | 'currentVariant'>
    & {
    commandPlan: NonNullable<ReturnType<typeof planLocalSlashCommand>>;
    currentSessionId: string;
    capturedSendConfig: QueuedMessage['sendConfig'];
    restoreComposerText: (target?: ChatDraftIdentity | null) => void;
    getSubmitErrorMessage: ReturnType<typeof createComposerSubmitErrorMessage>;
};

export async function runComposerActionCommand({
    setMessage, confirmedMentionsRef, persistDraftImmediately, chatDraftIdentity, messageHistory,
    setPromptHistorySearch, isBtwActive, setExpandedInput, isMobile, composerRef, currentSessionId,
    scrollToBottom, openTimelineDialog, setReviewDialogOpen, currentProviderId, currentModelId,
    currentAgentName, currentVariant, t, currentDirectory, getSubmitErrorMessage, commandPlan,
    capturedSendConfig, restoreComposerText,
}: ActionCommandContext) {
        const actionName = commandPlan.command.name;
        setMessage('');
        confirmedMentionsRef.current.clear();
        persistDraftImmediately(chatDraftIdentity, '');
        messageHistory.reset();
        setPromptHistorySearch(null);
        if (!isBtwActive) setExpandedInput(false);
        if (isMobile) composerRef.current?.blur();
        try {
            const parseImportTarget = (cmdName: string, rawArg: string): { mode: 'import' | 'resume'; provider: ImportProvider; arg: string } | null => {
                if (cmdName === 'resume') {
                    const parts = rawArg.trim().split(/\s+/);
                    const first = (parts[0] || '').toLowerCase();
                    if (first === 'claude' || first === 'codex' || first === 'copilot' || first === 'gemini') {
                        return { mode: 'resume', provider: first, arg: parts.slice(1).join(' ').trim() };
                    }
                    return { mode: 'resume', provider: 'all', arg: rawArg.trim() };
                }
                if (SESSION_IMPORT_COMMANDS.has(cmdName)) {
                    const isResume = cmdName.startsWith('resume-');
                    const suffix = cmdName.includes('-') ? cmdName.split('-')[1] : '';
                    if (suffix === 'claude' || suffix === 'codex' || suffix === 'copilot' || suffix === 'gemini') {
                        return { mode: isResume ? 'resume' : 'import', provider: suffix, arg: rawArg.trim() };
                    }
                    const parts = rawArg.trim().split(/\s+/);
                    const first = (parts[0] || '').toLowerCase();
                    if (first === 'claude' || first === 'codex' || first === 'copilot' || first === 'gemini') {
                        return { mode: 'import', provider: first, arg: parts.slice(1).join(' ').trim() };
                    }
                    return { mode: 'import', provider: 'all', arg: rawArg.trim() };
                }
                return null;
            };
            const importTarget = parseImportTarget(actionName, commandPlan.command.argument);
            if (importTarget) {
                useSessionImportStore.getState().openDialog({
                    mode: importTarget.mode,
                    provider: importTarget.provider,
                    filePathOrId: importTarget.arg,
                    directory: currentDirectory || '',
                });
                return;
            }
            if (actionName === 'swarm') {
                const rawArg = commandPlan.command.argument.trim();
                useIdeStore.getState().setActiveSpace('agents');
                if (rawArg && rawArg.toLowerCase() !== 'board' && rawArg.toLowerCase() !== 'graph' && rawArg.toLowerCase() !== 'hive') {
                    await createNewSwarm(rawArg, currentDirectory || undefined, ['type-check', 'unit-tests']);
                } else {
                    useSwarmWorkspaceStore.getState().setOpen(true);
                }
                return;
            }
            if (actionName === 'model') {
                useIdeStore.getState().setModelBrowserOpen(true);
                return;
            }
            if (actionName === 'quota') {
                useHostedPlatformStore.getState().setQuotaDrawerOpen(true);
                return;
            }
            if (actionName === 'plan') {
                const goalArg = commandPlan.command.argument.trim();
                useIdeStore.getState().setPlansTab('plans');
                useIdeStore.getState().setActiveSpace('plans');
                if (goalArg) {
                    await createOrchestratorPlan(goalArg, currentDirectory || undefined);
                }
                return;
            }
            if (actionName === 'goal') {
                const goalArg = commandPlan.command.argument.trim();
                if (goalArg && currentSessionId) {
                    await setSessionGoal(
                        currentSessionId,
                        currentDirectory || undefined,
                        { objective: goalArg, tokenBudget: null },
                        null,
                    );
                    void useMissionHubStore.getState().startWorkflow(goalArg).catch(() => undefined);
                    toast.success('Goal started — running timer active');
                    return;
                }
                useIdeStore.getState().setPlansTab('workflows');
                useIdeStore.getState().setActiveSpace('plans');
                if (goalArg) {
                    await useMissionHubStore.getState().startWorkflow(goalArg);
                }
                return;
            }
            if (actionName === 'loop') {
                const loopArg = commandPlan.command.argument.trim();
                useIdeStore.getState().setPlansTab('automations');
                useIdeStore.getState().setActiveSpace('plans');
                if (loopArg) {
                    await useMissionHubStore.getState().startWorkflow(`Loop: ${loopArg}`);
                    toast.success(`Loop created: ${loopArg}`);
                }
                return;
            }
            if (actionName === 'schedule') {
                useIdeStore.getState().setPlansTab('automations');
                useIdeStore.getState().setActiveSpace('plans');
                return;
            }
            if (actionName === 'plugins') {
                useIdeStore.getState().setIntegrationsTab('plugins');
                useIdeStore.getState().setActiveSpace('integrations');
                return;
            }
            if (actionName === 'agents' || actionName === 'rules') {
                useIdeStore.getState().setActiveSpace('instructions');
                return;
            }
            if (actionName === 'mission') {
                useIdeStore.getState().setPlansTab('workflows');
                useIdeStore.getState().setActiveSpace('plans');
                return;
            }
            if (actionName === 'research') {
                const topicArg = commandPlan.command.argument.trim();
                if (topicArg) {
                    useMissionHubStore.getState().setPendingResearchQuery(topicArg);
                }
                useIdeStore.getState().setActiveSpace('research');
                return;
            }
            if (actionName === 'computer') {
                useIdeStore.getState().setActiveSpace('bot');
                return;
            }
            if (actionName === 'undo') {
                await useSessionUIStore.getState().handleSlashUndo(currentSessionId);
                scrollToBottom?.();
            } else if (actionName === 'redo') {
                await useSessionUIStore.getState().handleSlashRedo(currentSessionId);
                scrollToBottom?.();
            } else if (actionName === 'timeline') {
                openTimelineDialog();
            } else if (actionName === 'handoff-review') {
                setReviewDialogOpen(true);
            } else if (actionName === 'fork') {
                const forkOutcome = await runForkCommand(currentSessionId, commandPlan.command.argument, {
                    // The fork branches the main session, so it keeps that session's
                    // selection even while the btw panel owns the composer.
                    providerID: capturedSendConfig?.providerID ?? currentProviderId,
                    modelID: capturedSendConfig?.modelID ?? currentModelId,
                    agent: capturedSendConfig?.agent ?? currentAgentName,
                    variant: capturedSendConfig?.variant ?? currentVariant ?? undefined,
                }, {
                    fork: sessionActions.forkFromLastCompletedTurn,
                    directoryFor: (session) => useSessionUIStore.getState().getDirectoryForSession(session.id) || session.directory || null,
                    send: (text, selection, target) => useSessionUIStore.getState().sendMessage(
                        text,
                        selection.providerID,
                        selection.modelID,
                        selection.agent,
                        undefined,
                        undefined,
                        undefined,
                        selection.variant,
                        'normal',
                        target,
                    ),
                    draftIdentity: (directory, sessionId) => createChatDraftIdentity(getRuntimeKey(), directory, sessionId),
                    restoreText: (target, text) => useInputStore.setState({ pendingComposerRestore: { target, text, files: [] } }),
                });
                if (forkOutcome === 'send-failed') toast.error(t('chat.chatInput.toast.forkSendFailed'));
            } else if (actionName === 'compact') {
                await sessionActions.waitForConnectionOrThrow();
                const compactDirectory = useSessionUIStore.getState().getDirectoryForSession(currentSessionId) || currentDirectory || undefined;
                // Compaction belongs to the main session, including its
                // model and effort while BTW owns the composer.
                await sessionActions.compactSession(
                    currentSessionId,
                    currentProviderId && currentModelId
                        ? { providerID: currentProviderId, modelID: currentModelId, variant: currentVariant }
                        : null,
                    compactDirectory,
                );
            }
        } catch (error) {
            restoreComposerText();
            if (actionName === 'fork') {
                toast.error(error instanceof sessionActions.NothingToForkError
                    ? t('chat.chatInput.toast.forkNothingToFork')
                    : getSubmitErrorMessage(error, t('chat.chatInput.toast.forkFailed')));
                return;
            }
            if (actionName !== 'compact') throw error;
            toast.error(getSubmitErrorMessage(error, t('chat.chatInput.toast.compactFailed')));
        }
        return;
    }
