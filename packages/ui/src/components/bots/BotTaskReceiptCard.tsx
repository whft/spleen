import React from 'react';

import { Button } from '@/components/ui/button';
import { botModelLine } from '@/components/bots/botPresentation';
import type { BotTaskReceipt } from '@/lib/bots/task';
import { useI18n } from '@/lib/i18n';

interface BotTaskReceiptCardProps {
  receipt: BotTaskReceipt;
  botName: string;
  onOpenSession: () => void;
}

const ROW_CLASS = 'flex flex-col gap-0.5 @xl:flex-row @xl:gap-4';
const LABEL_CLASS = 'typography-meta text-muted-foreground @xl:w-24 @xl:shrink-0';
const VALUE_CLASS = 'min-w-0 break-words typography-ui-label text-foreground';

export const BotTaskReceiptCard: React.FC<BotTaskReceiptCardProps> = ({ receipt, botName, onOpenSession }) => {
  const { t } = useI18n();
  const notReported = t('bots.receipt.notReported');
  const model = botModelLine(receipt.model && { providerID: receipt.model.providerID, modelID: receipt.model.modelID, variant: receipt.model.variant });
  const fieldLabels = {
    bot: t('bots.receipt.bot'),
    project: t('bots.receipt.project'),
    model: t('bots.receipt.model'),
  };
  const matches = receipt.differs.length === 0;

  return (
    <section className="oc-tile space-y-3 rounded-xl px-4 py-4" aria-label={t('bots.receipt.title')}>
      <h3 className="typography-ui-label font-semibold text-foreground">{t('bots.receipt.title')}</h3>
      <dl className="space-y-2">
        <div className={ROW_CLASS}>
          <dt className={LABEL_CLASS}>{t('bots.receipt.bot')}</dt>
          <dd className={VALUE_CLASS}>
            {receipt.bot ? t('bots.receipt.botValue', { name: botName, revision: receipt.bot.revision }) : notReported}
          </dd>
        </div>
        <div className={ROW_CLASS}>
          <dt className={LABEL_CLASS}>{t('bots.receipt.project')}</dt>
          <dd className={`${VALUE_CLASS} font-mono`}>{receipt.project}</dd>
        </div>
        <div className={ROW_CLASS}>
          <dt className={LABEL_CLASS}>{t('bots.receipt.model')}</dt>
          <dd className={`${VALUE_CLASS} font-mono`}>{model ?? notReported}</dd>
        </div>
        <div className={ROW_CLASS}>
          <dt className={LABEL_CLASS}>{t('bots.receipt.runsOn')}</dt>
          <dd className={VALUE_CLASS}>{t(receipt.environment === 'local' ? 'bots.receipt.local' : 'bots.receipt.remote')}</dd>
        </div>
        <div className={ROW_CLASS}>
          <dt className={LABEL_CLASS}>{t('bots.receipt.session')}</dt>
          <dd className={`${VALUE_CLASS} font-mono`}>{receipt.sessionId}</dd>
        </div>
      </dl>
      <p className={matches ? 'typography-meta text-status-success' : 'typography-meta text-status-warning'} role="status">
        {matches ? t('bots.receipt.matches') : t('bots.receipt.differs', { fields: receipt.differs.map((field) => fieldLabels[field]).join(', ') })}
      </p>
      <Button variant="outline" size="sm" onClick={onOpenSession}>{t('bots.receipt.open')}</Button>
    </section>
  );
};
