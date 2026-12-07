const NAME_PREFIX_ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^liquidai\b/i, 'liquidai'],
  [/^google\b|^gemini\b/i, 'google'],
  [/^anthropic\b|^claude\b/i, 'anthropic'],
  [/^openai\b|^gpt\b/i, 'openai'],
  [/^nvidia\b|^nemotron\b/i, 'nvidia'],
  [/^deepseek\b/i, 'deepseek'],
  [/^meta\b|^llama\b/i, 'meta'],
  [/^qwen\b|^alibaba\b/i, 'qwen'],
  [/^mistral\b/i, 'mistral'],
  [/^xai\b|^grok\b/i, 'xai'],
  [/^moonshot\b|^kimi\b/i, 'moonshot'],
  [/^openrouter\b/i, 'openrouter'],
  [/^kilo\b/i, 'kilo'],
];

export const resolveProviderKey = (
  developerId: string,
  modelName: string | undefined,
  knownKeys: ReadonlySet<string>,
): string => {
  const raw = String(developerId || '').trim().toLowerCase();
  if (raw && raw !== 'unknown') {
    if (knownKeys.has(raw)) return raw;
    for (const [pattern, key] of NAME_PREFIX_ALIASES) {
      if (pattern.test(raw)) return key;
    }
    return raw;
  }
  const source = String(modelName || '').trim();
  for (const [pattern, key] of NAME_PREFIX_ALIASES) {
    if (pattern.test(source)) return key;
  }
  return 'unknown';
};
