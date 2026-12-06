import type { I18nKey, I18nParams } from '@/lib/i18n';
import { importProviderLabel, type CommandKind, type SpleenCommand } from './registry';

type Translate = (key: I18nKey, params?: I18nParams) => string;

const KIND_LABEL_KEY = {
    'runtime-control': 'commands.kind.runtimeControl',
    'runtime-read': 'commands.kind.runtimeRead',
    'session-action': 'commands.kind.sessionAction',
    'view': 'commands.kind.view',
    'prompt': 'commands.kind.prompt',
} satisfies Record<CommandKind, I18nKey>;

export const commandKindLabel = (t: Translate, command: SpleenCommand): string => t(KIND_LABEL_KEY[command.kind]);

export function commandDescription(t: Translate, command: SpleenCommand): string {
    const provider = importProviderLabel(command.name);
    return provider ? t(command.descriptionKey, { provider }) : t(command.descriptionKey);
}
