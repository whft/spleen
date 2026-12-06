import { useSnippetsStore } from '@/stores/useSnippetsStore';

interface SnippetPart {
    text: string;
    synthetic?: boolean;
}

export async function expandOutgoingSnippets(primaryText: string, additionalParts: SnippetPart[]): Promise<string> {
    let expanded = primaryText;
    try {
        const { expandText } = useSnippetsStore.getState();
        expanded = await expandText(expanded);
        for (const part of additionalParts) {
            if (!part.synthetic) part.text = await expandText(part.text);
        }
    } catch (error) {
        console.warn('[ChatInput] Failed to expand snippets, sending original text:', error);
    }
    return expanded;
}
