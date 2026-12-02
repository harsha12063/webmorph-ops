import { Check, CheckCircle2, Building2, Landmark, Headphones } from 'lucide-react';
import {
  impactedMerchants,
  settlementBatches,
  channelBreakdown,
  supportQueue,
} from '../../data/mockData';

export function ImpactedMerchantsWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  if (state === 'compact') {
    const top = impactedMerchants[0];
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-navy">
          <Building2 className="h-3.5 w-3.5" />
          {top.name} ({top.city})
        </span>
        <span className="font-mono-num font-semibold text-alert">
          {top.stuck} stuck
        </span>
      </div>
    );
  }

  return (
    <div className="divide-y divide-hairline border border-hairline">
      {impactedMerchants.map((m) => {
        const notified = liveState.notifiedMerchants.includes(m.name);
        return (
          <div
            key={m.name}
            className="flex flex-wrap items-center justify-between gap-3 bg-surface px-3 py-2.5"
          >
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`font-semibold text-navy ${
                    accessibleMode ? 'text-sm' : 'text-xs'
                  }`}
                >
                  {m.name}
                </span>
                <span className="border border-hairline bg-paper px-1.5 py-0.5 text-[10px] uppercase text-muted">
                  {m.tier}
                </span>
              </div>
              <p className="text-[11px] text-muted">
                {m.city} · {m.failedTxns} failed txns
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono-num text-sm font-semibold text-alert">
                {m.stuck}
              </span>
              {state === 'expanded' && (
                <button
                  onClick={() =>
                    onAction('impacted_merchants', 'notify_merchant', m.name)
                  }
                  disabled={notified}
                  className={`border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    notified
                      ? 'border-ok/30 bg-ok/10 text-ok cursor-default'
                      : 'border-navy text-navy hover:bg-navy hover:text-white'
                  }`}
                >
                  {notified ? 'Notified' : 'Send Advisory'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SettlementBatchesWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  if (state === 'compact') {
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-navy font-medium">
          <Landmark className="h-3.5 w-3.5" />
          3 Payout Batches (NEFT/IMPS/RTGS)
        </span>
        <span className="font-mono-num font-semibold text-ink">₹1.18 Cr</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {settlementBatches.map((batch) => {
        const approved = liveState.approvedBatches.includes(batch.batchId);
        return (
          <div
            key={batch.batchId}
            className="flex flex-wrap items-center justify-between gap-3 border border-hairline bg-surface p-3"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-semibold text-navy">
                  {batch.batchId}
                </span>
                <span className="border border-navy/30 bg-surface-subtle px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-navy">
                  {batch.rail}
                </span>
              </div>
              <p
                className={`mt-1 text-muted ${
                  accessibleMode ? 'text-sm' : 'text-xs'
                }`}
              >
                {batch.merchants} merchants ·{' '}
                <span className={approved ? 'text-ok font-medium' : ''}>
                  {approved ? 'Disbursed' : batch.status}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono-num text-base font-semibold text-ink">
                {batch.amount}
              </span>
              {state === 'expanded' && (
                <button
                  onClick={() =>
                    onAction(
                      'settlement_batches',
                      'approve_batch',
                      batch.batchId
                    )
                  }
                  disabled={approved}
                  className={`inline-flex items-center gap-1 border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    approved
                      ? 'border-ok/30 bg-ok/10 text-ok cursor-default'
                      : 'border-navy bg-navy text-white hover:bg-navy-deep'
                  }`}
                >
                  {approved ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Disbursed
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" /> Approve
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ChannelBreakdownWidget({ state, accessibleMode }) {
  if (state === 'compact') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num text-xs">
        {channelBreakdown.map((c) => (
          <span key={c.channel} className="text-ink">
            {c.channel.split(' ')[0]}: <strong>{c.share}%</strong>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {channelBreakdown.map((c) => (
        <div key={c.channel} className="space-y-1">
          <div
            className={`flex items-center justify-between ${
              accessibleMode ? 'text-sm' : 'text-xs'
            }`}
          >
            <span className="font-medium text-ink">{c.channel}</span>
            <span className="font-mono-num text-navy font-semibold">
              {c.volume} ({c.share}%)
            </span>
          </div>
          <div className="h-2.5 w-full border border-hairline bg-paper">
            <div
              className="h-full bg-navy transition-all duration-500"
              style={{ width: `${c.share}%` }}
            />
          </div>
        </div>
      ))}
      {state === 'expanded' && (
        <p className="border-t border-hairline pt-2.5 text-xs text-muted">
          UPI drives 68% of total daily volume — any latency spike on primary
          UPI switches directly impacts overall success rate.
        </p>
      )}
    </div>
  );
}

export function SupportQueueWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  const urgentCount = supportQueue.filter(
    (t) =>
      t.priority === 'Urgent' && !liveState.escalatedTickets.includes(t.ticket)
  ).length;

  if (state === 'compact') {
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-navy">
          <Headphones className="h-3.5 w-3.5" />
          {urgentCount} Urgent Merchant Tickets
        </span>
        <span className="font-mono-num text-muted">Max wait 7m</span>
      </div>
    );
  }

  return (
    <div className="divide-y divide-hairline border border-hairline">
      {supportQueue.map((item) => {
        const handled = liveState.escalatedTickets.includes(item.ticket);
        return (
          <div
            key={item.ticket}
            className="flex flex-wrap items-center justify-between gap-3 bg-surface p-3"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-[11px] font-semibold text-navy">
                  {item.ticket}
                </span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    handled
                      ? 'bg-ok/15 text-ok'
                      : item.priority === 'Urgent'
                        ? 'bg-alert text-white'
                        : 'bg-surface-subtle text-muted'
                  }`}
                >
                  {handled ? 'Responded' : item.priority}
                </span>
                <span className="font-mono-num text-[11px] text-muted">
                  Wait {item.wait}
                </span>
              </div>
              <p
                className={`mt-1 font-medium text-ink ${
                  accessibleMode ? 'text-sm' : 'text-xs'
                }`}
              >
                {item.merchant} — {item.subject}
              </p>
            </div>

            {state === 'expanded' && (
              <button
                onClick={() =>
                  onAction('support_queue', 'escalate_ticket', item.ticket)
                }
                disabled={handled}
                className={`border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  handled
                    ? 'border-ok/30 bg-ok/10 text-ok cursor-default'
                    : 'border-navy text-navy hover:bg-navy hover:text-white'
                }`}
              >
                {handled ? 'Updated' : 'Send ETA'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
