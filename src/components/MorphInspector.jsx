import { X, Clock, History, RotateCcw, Lock } from 'lucide-react';

function formatClockTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MorphInspector({
  recipe,
  engineWeights,
  onWeightChange,
  onResetWeights,
  hasQueuedMorph,
  activeLockWidgetId,
  onDemoFocusLock,
  totalLearnedSignals,
  morphHistory,
  onRollback,
  onTogglePin,
  onRestore,
  onClose,
}) {
  return (
    <aside className="border border-hairline bg-surface">
      <div className="flex items-center justify-between border-b border-hairline bg-surface-subtle px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-navy">Inspector</h3>
          <span className="font-mono-num text-[10px] text-muted">
            {totalLearnedSignals} signals
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-muted hover:text-ink cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Anti-Thrash & Decay Guard */}
      <div className="border-b border-hairline p-3 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <Clock className="h-3 w-3 text-navy" />
            Focus Lock & Decay (τ½ 45s)
          </p>
          <span
            className={`font-mono-num text-[10px] font-semibold ${
              hasQueuedMorph ? 'text-warn' : 'text-ok'
            }`}
          >
            {hasQueuedMorph
              ? 'Queued'
              : activeLockWidgetId
                ? 'Guarded'
                : 'Ready'}
          </span>
        </div>
        <p className="text-[11px] text-muted leading-snug">
          Pointer hover pauses reactive layout shifts until exit. Hysteresis
          band: ±4 pts.
        </p>
        <button
          onClick={onDemoFocusLock}
          className="w-full border border-navy bg-surface px-2.5 py-1.5 font-mono-num text-[11px] font-medium text-navy hover:bg-navy hover:text-white transition-colors cursor-pointer"
        >
          Test Focus Lock (4s Spike)
        </button>
      </div>

      {/* Scoring Multipliers */}
      <div className="border-b border-hairline bg-paper/50 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-muted">
            Scoring Weights
          </p>
          <button
            onClick={onResetWeights}
            className="font-mono-num text-[10px] text-muted hover:text-navy underline cursor-pointer"
          >
            Reset 1.0×
          </button>
        </div>

        {[
          { key: 'intent', label: 'Intent' },
          { key: 'urgency', label: 'Urgency' },
          { key: 'behavior', label: 'Behavior' },
        ].map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between font-mono-num text-[10px]">
              <span className="text-ink">{label}</span>
              <span className="font-semibold text-navy">
                {engineWeights[key].toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={engineWeights[key]}
              onChange={(e) => onWeightChange(key, e.target.value)}
              className="w-full accent-navy cursor-pointer h-1 bg-hairline"
            />
          </div>
        ))}
      </div>

      {/* Time-Travel History */}
      <div className="border-b border-hairline p-3 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <History className="h-3 w-3 text-navy" />
            History ({morphHistory.length})
          </p>
          <span className="font-mono-num text-[10px] text-muted">
            Snapshots
          </span>
        </div>

        {morphHistory.length === 0 ? (
          <p className="text-[11px] text-muted leading-snug">
            Layout transitions are captured here with structural diffs and
            one-click rollback.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-0.5">
            {morphHistory.slice(0, 6).map((snap) => (
              <div
                key={snap.id}
                className="border border-hairline bg-paper p-2 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[10px] font-medium text-ink truncate">
                    {snap.label} · {formatClockTime(snap.timestamp)}
                  </span>
                  <button
                    onClick={() => onRollback(snap)}
                    className="inline-flex items-center gap-1 border border-hairline bg-surface px-1.5 py-0.5 font-mono-num text-[9px] font-semibold text-navy hover:border-navy cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Restore
                  </button>
                </div>
                {snap.diffs.length > 0 && (
                  <p className="font-mono-num text-[10px] text-muted leading-snug">
                    {snap.diffs.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Solver Log */}
      <div className="border-b border-hairline bg-paper/50 p-3 space-y-1">
        <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-muted">
          Solver Log
        </p>
        {recipe.decisionLog.map((entry, idx) => (
          <p
            key={idx}
            className="font-mono-num text-[10.5px] leading-relaxed text-ink"
          >
            {entry}
          </p>
        ))}
      </div>

      {/* Module Scores */}
      <div className="divide-y divide-hairline max-h-[340px] overflow-y-auto">
        {recipe.widgets.map((w) => (
          <div
            key={w.id}
            className={`px-3 py-2.5 space-y-1.5 ${
              w.state === 'hidden' ? 'bg-paper/60 opacity-70' : 'bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink truncate flex items-center gap-1">
                {w.isPinned && (
                  <Lock className="h-2.5 w-2.5 text-navy shrink-0" />
                )}
                {w.title}
              </span>
              <span className="font-mono-num text-[11px] font-semibold text-navy">
                {w.score}
              </span>
            </div>

            <div className="h-1 w-full bg-paper">
              <div
                className={`h-full transition-all duration-300 ${
                  w.state === 'hidden'
                    ? 'bg-muted/35'
                    : w.score >= 85
                      ? 'bg-navy'
                      : 'bg-navy/55'
                }`}
                style={{ width: `${w.score}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[10px] text-muted">
                {w.state}
                {w.colSpan > 0 ? ` · ${w.colSpan}/12c` : ''}
                {w.behaviorHeat > 0 ? ` · +${w.behaviorHeat} decay` : ''}
              </span>
              {w.isDismissed ? (
                <button
                  onClick={() => onRestore(w.id)}
                  className="font-mono-num text-[10px] font-medium text-navy hover:underline cursor-pointer"
                >
                  Restore
                </button>
              ) : (
                <button
                  onClick={() => onTogglePin(w.id)}
                  className="font-mono-num text-[10px] font-medium text-navy hover:underline cursor-pointer"
                >
                  {w.isPinned ? 'Unpin' : 'Pin'}
                </button>
              )}
            </div>
            <p className="text-[10.5px] text-muted leading-snug">{w.reason}</p>
          </div>
        ))}
      </div>
    </aside>
  );
}