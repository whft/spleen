import { describe, expect, test } from 'bun:test';

import { AUTO_MODEL_ID, AUTO_PROVIDER_ID } from '@/lib/routing/autoModel';
import { botCanRun, resolveBotModelStatus } from './modelStatus';

const providers = [
  {
    id: 'anthropic',
    models: [
      { id: 'claude', modelID: 'claude', variants: [{ id: 'low' }, { id: 'high' }] },
      { id: 'haiku', modelID: 'haiku', variants: undefined },
    ],
  },
];

const choice = (providerID: string, modelID: string, variant: string | null = null) => ({ providerID, modelID, variant });

describe('resolveBotModelStatus', () => {
  test('no model chosen', () => {
    expect(resolveBotModelStatus(null, providers, true)).toEqual({ kind: 'unset' });
  });

  test('says "checking" until the provider list has loaded, so a slow start never reads as a missing model', () => {
    expect(resolveBotModelStatus(choice('anthropic', 'claude'), [], false)).toEqual({ kind: 'checking' });
  });

  test('ready when the connected provider offers the model and variant', () => {
    expect(resolveBotModelStatus(choice('anthropic', 'claude', 'high'), providers, true)).toEqual({ kind: 'ready' });
    expect(resolveBotModelStatus(choice('anthropic', 'haiku'), providers, true)).toEqual({ kind: 'ready' });
  });

  test('unavailable when the provider is not connected or the model is gone', () => {
    expect(resolveBotModelStatus(choice('openai', 'gpt'), providers, true)).toEqual({ kind: 'unavailable' });
    expect(resolveBotModelStatus(choice('anthropic', 'opus'), providers, true)).toEqual({ kind: 'unavailable' });
    expect(resolveBotModelStatus(choice('anthropic', 'claude'), [], true)).toEqual({ kind: 'unavailable' });
  });

  test('reports a reasoning level the model no longer offers instead of dropping it', () => {
    expect(resolveBotModelStatus(choice('anthropic', 'claude', 'max'), providers, true)).toEqual({ kind: 'variant-missing', variant: 'max' });
    expect(resolveBotModelStatus(choice('anthropic', 'haiku', 'high'), providers, true)).toEqual({ kind: 'variant-missing', variant: 'high' });
  });

  test('the automatic router is not a model a Bot can pin', () => {
    const withAuto = [...providers, { id: AUTO_PROVIDER_ID, models: [{ id: AUTO_MODEL_ID, modelID: AUTO_MODEL_ID, variants: undefined }] }];
    expect(resolveBotModelStatus(choice(AUTO_PROVIDER_ID, AUTO_MODEL_ID), withAuto, true)).toEqual({ kind: 'unavailable' });
  });
});

describe('botCanRun', () => {
  test('only a ready model can run a task', () => {
    expect(botCanRun({ kind: 'ready' })).toBe(true);
    for (const status of [{ kind: 'unset' }, { kind: 'checking' }, { kind: 'unavailable' }, { kind: 'variant-missing', variant: 'max' }] as const) {
      expect(botCanRun(status)).toBe(false);
    }
  });
});
