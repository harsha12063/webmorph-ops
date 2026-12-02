import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  Terminal,
  Clock,
} from 'lucide-react';
import {
  kpiSummary,
  failedTransactions,
  rootCauseLogs,
  relatedEvents,
  gatewayHealth,
} from '../../data/mockData';

export function KpiSummaryWidget({ state, accessibleMode, liveState }) {
  const rerouted = liveState.reroutedToAxis;
  const remainingFails = Math.max(
    0,
    kpiSummary.failedCount - liveState.retriedIds.length * 5
  );
  const liveSuccessRate = rerouted
    ? '99.1%'
    : liveState.retriedIds.length > 0
      ? '96.8%'
      : kpiSummary.successRate;
  const liveLatency = rerouted ? '228 ms' : `${kpiSummary.avgLatencyMs} ms`;

  if (state === 'compact') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
        <div>
          <span className="text-muted uppercase tracking-wider">Vol: </span>
          <span className="font-mono-num font-semibold text-navy">
            {kpiSummary.dailyVolume}
          </span>
        </div>
        <div>
          <span className="text-muted uppercase tracking-wider">Rate: </span>
          <span
            className={`font-mono-num font-semibold ${
              rerouted ? 'text-ok' : 'text-alert'
            }`}
          >
            {liveSuccessRate}
          </span>
        </div>
        <div>
          <span className="text-muted uppercase tracking-wider">Failed: </span>
          <span className="font-mono-num font-semibold text-ink">
            {remainingFails}
          </span>
        </div>
      </div>
    );
  }

  const metrics = [
    {
      label: 'Daily Volume',
      value: kpiSummary.dailyVolume,
      sub: `${kpiSummary.volumeDelta} vs yesterday`,
      tone: 'text-ok',
    },
    {
      label: 'Success Rate',
      value: liveSuccessRate,
      sub: rerouted ? 'Recovered via Axis Backup' : kpiSummary.successDelta,
      tone: rerouted ? 'text-ok' : 'text-alert',
    },
    {
      label: 'Stuck Volume',
      value: remainingFails === 0 ? '₹0.00' : kpiSummary.stuckAmount,
      sub: `${remainingFails} active failed txns`,
      tone: remainingFails === 0 ? 'text-ok' : 'text-alert',
    },
  ];

  if (state === 'expanded') {
    metrics.push(
      {
        label: 'Avg Switch Latency',
        value: liveLatency,
        sub: rerouted ? 'Within 300 ms SLA' : 'HDFC nodal spike',
        tone: rerouted ? 'text-ok' : 'text-warn',
      },
      {
        label: 'Pending Settlements',
        value: kpiSummary.pendingSettlements,
        sub: `${kpiSummary.activeMerchants} active merchants`,
        tone: 'text-muted',
      }
    );
  }

  return (
    <div
      className={`grid grid-cols-1 ${
        accessibleMode
          ? 'sm:grid-cols-3 gap-4'
          : state === 'expanded'
            ? 'sm:grid-cols-2 lg:grid-cols-5'
            : 'sm:grid-cols-3'
      } divide-y sm:divide-y-0 sm:divide-x divide-hairline border border-hairline bg-surface`}
    >
      {metrics.map((m) => (
        <div key={m.label} className={accessibleMode ? 'p-5' : 'p-4'}>
          <p
            className={`uppercase tracking-wider text-muted font-medium ${
              accessibleMode ? 'text-xs' : 'text-[11px]'
            }`}
          >
            {m.label}
          </p>
          <p
            className={`font-mono-num mt-1.5 font-semibold text-navy ${
              accessibleMode ? 'text-3xl' : 'text-2xl'
            }`}
          >
            {m.value}
          </p>
          <p
            className={`font-mono-num mt-1 ${
              accessibleMode ? 'text-sm' : 'text-xs'
            } ${m.tone}`}
          >
            {m.sub}
          </p>
        </div>
      ))}
    </div>
  );
}

export function FailedTxnsWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  const activeCount = failedTransactions.filter(
    (t) => !liveState.retriedIds.includes(t.id)
  ).length;

  if (state === 'compact') {
    return (
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle
            className={`h-4 w-4 shrink-0 ${
              activeCount > 0 ? 'text-alert' : 'text-ok'
            }`}
          />
          <span className="font-mono-num font-medium truncate">
            {activeCount > 0
              ? `${activeCount} failed txns · ERR_GW_504`
              : 'All queued transactions retried'}
          </span>
        </div>
        {activeCount > 0 && (
          <button
            onClick={() => onAction('failed_txns', 'retry_all')}
            className="shrink-0 border border-navy bg-navy px-2.5 py-1 text-[11px] font-medium text-white hover:bg-navy-deep cursor-pointer"
          >
            Retry All
          </button>
        )}
      </div>
    );
  }

  const rows =
    state === 'expanded'
      ? failedTransactions
      : failedTransactions.slice(0, 3);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`${accessibleMode ? 'text-sm' : 'text-xs'} text-muted`}>
          {activeCount > 0
            ? `${activeCount} high-value UPI/Card failures awaiting recovery`
            : 'Queue cleared — all failed transactions re-queued successfully.'}
        </p>
        {activeCount > 0 && (
          <button
            onClick={() => onAction('failed_txns', 'retry_all')}
            className="inline-flex items-center gap-1.5 border border-navy bg-navy px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-deep cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry All ({activeCount})
          </button>
        )}
      </div>

      <div className="overflow-x-auto border border-hairline">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-hairline bg-surface-subtle text-[11px] uppercase tracking-wider text-muted">
              <th className="px-2.5 py-2 font-medium whitespace-nowrap">Txn ID</th>
              <th className="px-2.5 py-2 font-medium">Merchant</th>
              {state === 'expanded' && (
                <th className="hidden 2xl:table-cell px-2.5 py-2 font-medium whitespace-nowrap">
                  Gateway
                </th>
              )}
              <th className="px-2.5 py-2 font-medium whitespace-nowrap">Error</th>
              <th className="px-2.5 py-2 font-medium text-right whitespace-nowrap">
                Amount
              </th>
              <th className="px-2.5 py-2 font-medium text-right whitespace-nowrap">
                Action
              </th>
            </tr>
          </thead>
          <tbody
            className={`divide-y divide-hairline ${
              accessibleMode ? 'text-sm' : 'text-xs'
            }`}
          >
            {rows.map((txn) => {
              const isRetried = liveState.retriedIds.includes(txn.id);
              return (
                <tr key={txn.id} className="bg-surface hover:bg-paper/60">
                  <td className="px-2.5 py-2.5 font-mono-num font-medium text-navy whitespace-nowrap">
                    {txn.id}
                    <div className="text-[10px] text-muted">{txn.time}</div>
                  </td>
                  <td className="px-2.5 py-2.5 min-w-[130px]">
                    <div className="font-medium text-ink leading-snug">
                      {txn.merchant}
                    </div>
                    <div className="text-[11px] text-muted leading-snug">
                      {txn.method}
                      {state === 'expanded' && (
                        <span className="2xl:hidden"> · {txn.gateway}</span>
                      )}
                    </div>
                  </td>
                  {state === 'expanded' && (
                    <td className="hidden 2xl:table-cell px-2.5 py-2.5 text-muted whitespace-nowrap">
                      {txn.gateway}
                    </td>
                  )}
                  <td className="px-2.5 py-2.5 whitespace-nowrap">
                    <span
                      className={`font-mono-num inline-block border px-1.5 py-0.5 text-[10px] font-medium ${
                        isRetried
                          ? 'border-ok/30 bg-ok/10 text-ok'
                          : 'border-alert/30 bg-alert/10 text-alert'
                      }`}
                    >
                      {isRetried ? 'RECOVERED' : txn.errorCode}
                    </span>
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold text-ink whitespace-nowrap">
                    {txn.amountDisplay}
                  </td>
                  <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                    {isRetried ? (
                      <span className="inline-flex items-center gap-1 text-ok font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </span>
                    ) : (
                      <button
                        onClick={() =>
                          onAction('failed_txns', 'retry_one', txn.id)
                        }
                        className="border border-navy px-2.5 py-1 text-[11px] font-medium text-navy hover:bg-navy hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RootCauseLogsWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  const rerouted = liveState.reroutedToAxis;

  if (state === 'compact') {
    const topLog = rootCauseLogs[0];
    return (
      <div className="flex items-center gap-2 text-xs">
        <Terminal className="h-4 w-4 shrink-0 text-alert" />
        <p className="font-mono-num truncate text-ink">
          {rerouted
            ? '[RESOLVED] Traffic rerouted to Axis-UPI-02 (210ms)'
            : `[${topLog.level}] ${topLog.message}`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rootCauseLogs
          .slice(0, state === 'expanded' ? 4 : 3)
          .map((log, idx) => (
            <div
              key={idx}
              className="border border-hairline bg-paper p-3 font-mono-num"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-navy">{log.service}</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold ${
                      log.level === 'CRITICAL' || log.level === 'ERROR'
                        ? 'bg-alert text-white'
                        : log.level === 'WARN'
                          ? 'bg-warn text-white'
                          : 'bg-navy text-white'
                    }`}
                  >
                    {log.level}
                  </span>
                  <span className="text-muted">{log.timestamp}</span>
                </div>
              </div>
              <p
                className={`mt-1.5 text-ink ${
                  accessibleMode ? 'text-sm' : 'text-xs'
                }`}
              >
                {log.message}
              </p>
            </div>
          ))}
      </div>

      {state === 'expanded' && (
        <div className="border-t border-hairline pt-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Correlated Events
            </p>
            <button
              onClick={() => onAction('root_cause_logs', 'toggle_reroute')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium cursor-pointer border ${
                rerouted
                  ? 'border-ok bg-ok text-white'
                  : 'border-alert bg-alert text-white hover:opacity-90'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {rerouted
                ? 'Active: Rerouted to Axis UPI'
                : 'Failover HDFC → Axis UPI'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {relatedEvents.slice(0, 2).map((ev, i) => (
              <div key={i} className="border border-hairline bg-surface p-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono-num text-muted">
                  <span>{ev.type}</span>
                  <span>{ev.time}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-navy">
                  {ev.title}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">{ev.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GatewayHealthWidget({
  state,
  accessibleMode,
  liveState,
  onAction,
}) {
  const rerouted = liveState.reroutedToAxis;

  const gateways = gatewayHealth.map((gw) => {
    if (rerouted && gw.name === 'HDFC Nodal UPI') {
      return {
        ...gw,
        uptime: 'STANDBY',
        latency: 'Traffic Rerouted',
        status: 'rerouted',
      };
    }
    return gw;
  });

  if (state === 'compact') {
    return (
      <div className="flex flex-wrap gap-2">
        {gateways.map((gw) => (
          <span
            key={gw.name}
            className={`font-mono-num border px-2 py-1 text-[11px] ${
              gw.status === 'degraded'
                ? 'border-alert bg-alert/10 text-alert font-semibold'
                : gw.status === 'rerouted'
                  ? 'border-navy bg-surface-subtle text-navy'
                  : 'border-hairline bg-surface text-ink'
            }`}
          >
            {gw.name.split(' ')[0]} · {gw.uptime}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {gateways.map((gw) => (
          <div
            key={gw.name}
            className={`border p-3 ${
              gw.status === 'degraded'
                ? 'border-alert bg-alert/5'
                : 'border-hairline bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-semibold text-navy ${
                  accessibleMode ? 'text-sm' : 'text-xs'
                }`}
              >
                {gw.name}
              </span>
              <span
                className={`font-mono-num px-1.5 py-0.5 text-[10px] uppercase font-semibold ${
                  gw.status === 'degraded'
                    ? 'bg-alert text-white'
                    : gw.status === 'rerouted'
                      ? 'bg-navy text-white'
                      : 'bg-ok/15 text-ok'
                }`}
              >
                {gw.status}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between font-mono-num">
              <span
                className={`font-semibold ${
                  accessibleMode ? 'text-xl' : 'text-lg'
                } ${gw.status === 'degraded' ? 'text-alert' : 'text-ink'}`}
              >
                {gw.uptime}
              </span>
              <span className="text-xs text-muted">{gw.latency}</span>
            </div>
          </div>
        ))}
      </div>

      {state === 'expanded' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-surface-subtle px-3 py-2.5">
          <p className="text-xs text-ink">
            {rerouted
              ? 'Primary UPI traffic is running cleanly on Axis Backup Switch.'
              : 'Axis Backup UPI is healthy (210 ms) and ready for instant failover.'}
          </p>
          <button
            onClick={() => onAction('gateway_health', 'toggle_reroute')}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer ${
              rerouted
                ? 'border-navy bg-surface text-navy hover:bg-paper'
                : 'border-navy bg-navy text-white hover:bg-navy-deep'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {rerouted ? 'Restore HDFC Primary' : 'Reroute HDFC → Axis'}
          </button>
        </div>
      )}
    </div>
  );
}