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
    <aside className="border border-navy bg-surface">
      <div className="flex items-center justify-between border-b border-navy bg-navy px-4 py-3 text-white">
        <div>
          <p className="font-mono-num text-[10px] uppercase tracking-widest text-white/70">
            Live Engine Telemetry
          </p>
          <h3 className="text-sm font-semibold">Morph Inspector</h3>
        </div>
        <button
          onClick={onClose}
          className="border border-white/30 p-1 text-white/80 hover:border-white hover:text-white cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Anti-Thrash & Decay Guard Controls */}
      <div className="border-b border-hairline bg-surface-subtle p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-navy flex items-center gap-1.5">
            <Clock className="h-3 w-3" />
            Anti-Thrash & Decay (τ½ 45s)
          </p>
          <span
            className={`font-mono-num text-[10px] font-semibold ${
              hasQueuedMorph ? 'text-warn' : 'text-ok'
            }`}
          >
            {hasQueuedMorph
              ? 'MORPH QUEUED'
              : activeLockWidgetId
                ? 'POINTER GUARDED'
                : 'READY'}
          </span>
        </div>
        <p className="text-[11px] text-muted leading-snug">
          Hovering inside any card holds reactive shifts until cursor exit.
          Hysteresis band: ±4 pts.
        </p>
        <button
          onClick={onDemoFocusLock}
          className="w-full border border-navy bg-navy px-2.5 py-1.5 font-mono-num text-[11px] font-medium text-white hover:bg-navy-deep cursor-pointer"
        >
          Test Focus Lock (4s Queued Spike)
        </button>
      </div>

      {/* Live Engine Weight Tuners */}
      <div className="border-b border-hairline bg-paper/80 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-navy">
            Scoring Multipliers
          </p>
          <button
            onClick={onResetWeights}
            className="font-mono-num text-[10px] text-muted hover:text-navy underline cursor-pointer"
          >
            Default 1.0×
          </button>
        </div>

        {[
          { key: 'intent', label: 'Intent Weight' },
          { key: 'urgency', label: 'Urgency Weight' },
          { key: 'behavior', label: 'Behavior Weight' },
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
              className="w-full accent-navy cursor-pointer h-1.5 bg-hairline"
            />
          </div>
        ))}
      </div>

      {/* Time-Travel Morph History & Rollback */}
      <div className="border-b border-hairline bg-surface p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-navy flex items-center gap-1.5">
            <History className="h-3 w-3" />
            Time-Travel Diff ({morphHistory.length})
          </p>
          <span className="font-mono-num text-[10px] text-muted">
            Immutable snapshots
          </span>
        </div>

        {morphHistory.length === 0 ? (
          <p className="text-[11px] text-muted leading-snug">
            Switch presets, drag weights, or trigger a Z-score spike to capture
            structural layout diffs and enable 1-click rollback.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[165px] overflow-y-auto pr-0.5">
            {morphHistory.slice(0, 6).map((snap) => (
              <div
                key={snap.id}
                className="border border-hairline bg-paper p-2 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[10px] font-semibold text-navy truncate">
                    {snap.label} · {formatClockTime(snap.timestamp)}
                  </span>
                  <button
                    onClick={() => onRollback(snap)}
                    className="inline-flex items-center gap-1 border border-navy bg-surface px-1.5 py-0.5 font-mono-num text-[9px] font-semibold text-navy hover:bg-navy hover:text-white cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Rollback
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

      {/* Engine Decision Log */}
      <div className="border-b border-hairline bg-surface-subtle p-3.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-navy">
            Solver Decisions
          </p>
          <span className="font-mono-num text-[10px] text-ok">
            Memory: {totalLearnedSignals} signals
          </span>
        </div>
        {recipe.decisionLog.map((entry, idx) => (
          <p
            key={idx}
            className="font-mono-num text-[11px] leading-relaxed text-ink"
          >
            → {entry}
          </p>
        ))}
      </div>

      {/* All 8 Widget Scores */}
      <div className="divide-y divide-hairline max-h-[340px] overflow-y-auto">
        {recipe.widgets.map((w) => (
          <div
            key={w.id}
            className={`p-3 space-y-1.5 ${
              w.state === 'hidden' ? 'bg-paper/70 opacity-75' : 'bg-surface'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-navy truncate flex items-center gap-1">
                {w.isPinned && (
                  <Lock className="h-3 w-3 text-navy shrink-0" />
                )}
                {w.title}
              </span>
              <span className="font-mono-num text-xs font-bold text-ink">
                {w.score}/100
              </span>
            </div>

            <div className="h-1.5 w-full bg-paper border border-hairline">
              <div
                className={`h-full transition-all duration-300 ${
                  w.state === 'hidden'
                    ? 'bg-muted/40'
                    : w.score >= 85
                      ? 'bg-navy'
                      : 'bg-navy/60'
                }`}
                style={{ width: `${w.score}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-mono-num text-[10px] uppercase text-muted">
                <strong className="text-ink">{w.state}</strong>
                {w.colSpan > 0 ? ` · ${w.colSpan}/12c` : ''}
                {w.behaviorHeat > 0 ? ` · 🔥+${w.behaviorHeat}` : ''}
              </span>
              {w.isDismissed ? (
                <button
                  onClick={() => onRestore(w.id)}
                  className="font-mono-num text-[10px] font-semibold text-navy underline cursor-pointer"
                >
                  Restore
                </button>
              ) : (
                <button
                  onClick={() => onTogglePin(w.id)}
                  className="font-mono-num text-[10px] font-semibold text-navy underline cursor-pointer"
                >
                  {w.isPinned ? 'Unpin' : 'Pin'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted leading-snug">{w.reason}</p>
          </div>
        ))}
      </div>
    </aside>
  );
}