import { findCatalogModel } from '@/lib/opencode/model';
import { modelVariantNames, type ModelVariantSource } from '@/lib/modelVariants';
import { isAutoModel } from '@/lib/routing/autoModel';
import type { BotModelChoice } from './profile';

type CatalogProvider = {
  readonly id: string;
  readonly models: ReadonlyArray<{ readonly id: string; readonly modelID: string; readonly variants?: ModelVariantSource }>;
};

export type BotModelStatus =
  | { readonly kind: 'unset' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'variant-missing'; readonly variant: string }
  | { readonly kind: 'unavailable' };

export const resolveBotModelStatus = (
  model: BotModelChoice | null,
  providers: readonly CatalogProvider[],
  catalogLoaded: boolean,
): BotModelStatus => {
  if (!model) return { kind: 'unset' };
  if (!catalogLoaded) return { kind: 'checking' };
  if (isAutoModel(model.providerID, model.modelID)) return { kind: 'unavailable' };
  const provider = providers.find((entry) => entry.id === model.providerID);
  const catalogModel = findCatalogModel(provider?.models, model.modelID);
  if (!catalogModel) return { kind: 'unavailable' };
  if (model.variant && !modelVariantNames(catalogModel).includes(model.variant)) {
    return { kind: 'variant-missing', variant: model.variant };
  }
  return { kind: 'ready' };
};

export const botCanRun = (status: BotModelStatus): boolean => status.kind === 'ready';
