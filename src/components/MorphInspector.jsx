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
    <aside className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Engine View</h3>
          <p className="text-[11px] text-slate-500">
            Live scoring, weights &amp; layout history ({totalLearnedSignals}{' '}
            signals)
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          aria-label="Close Engine View"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Anti-Thrash Focus Lock */}
      <div className="border-b border-slate-200 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            Anti-Thrash Focus Lock
          </p>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              hasQueuedMorph
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {hasQueuedMorph
              ? 'Change Queued'
              : activeLockWidgetId
                ? 'Holding Card'
                : 'Active'}
          </span>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Pauses automatic layout shifts while your cursor is inside a card so
          buttons never jump mid-click. Recent clicks decay over a 45s half-life.
        </p>
        <button
          onClick={onDemoFocusLock}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors cursor-pointer"
        >
          Test Focus Lock (Hold 4s During Spike)
        </button>
      </div>

      {/* Ranking Weight Sliders */}
      <div className="border-b border-slate-200 bg-slate-50/50 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800">
            Ranking Weights
          </p>
          <button
            onClick={onResetWeights}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer"
          >
            Reset to 1.0×
          </button>
        </div>

        {[
          { key: 'intent', label: 'Task Match (Intent)' },
          { key: 'urgency', label: 'Outage Urgency' },
          { key: 'behavior', label: 'Recent Clicks (Decay)' },
        ].map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{label}</span>
              <span className="font-mono-num font-semibold text-slate-900">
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
              className="w-full accent-slate-900 cursor-pointer h-1.5 rounded-lg bg-slate-200"
            />
          </div>
        ))}
      </div>

      {/* Layout History & Rollback */}
      <div className="border-b border-slate-200 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-slate-500" />
            Layout History ({morphHistory.length})
          </p>
          <span className="text-[11px] text-slate-400">Time-Travel</span>
        </div>

        {morphHistory.length === 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed">
            Every layout transition is saved here with what moved and one-click
            rollback.
          </p>
        ) : (
          <div className="space-y-2 max-h-[170px] overflow-y-auto pr-0.5">
            {morphHistory.slice(0, 6).map((snap) => (
              <div
                key={snap.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-800 truncate">
                    {snap.label} · {formatClockTime(snap.timestamp)}
                  </span>
                  <button
                    onClick={() => onRollback(snap)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 cursor-pointer shrink-0 transition-colors"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Undo to here
                  </button>
                </div>
                {snap.diffs.length > 0 && (
                  <p className="font-mono-num text-[10px] text-slate-500 leading-snug">
                    {snap.diffs.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Why the Engine Chose This Layout */}
      <div className="border-b border-slate-200 bg-slate-50/50 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-slate-800">
          Engine Decisions
        </p>
        {recipe.decisionLog.map((entry, idx) => (
          <p key={idx} className="text-[11px] leading-relaxed text-slate-600">
            • {entry}
          </p>
        ))}
      </div>

      {/* All 8 Widget Priority Scores */}
      <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
        {recipe.widgets.map((w) => (
          <div
            key={w.id}
            className={`px-4 py-3 space-y-1.5 ${
              w.state === 'hidden' ? 'bg-slate-50/70 opacity-70' : 'bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-900 truncate flex items-center gap-1.5">
                {w.isPinned && (
                  <Lock className="h-3 w-3 text-slate-600 shrink-0" />
                )}
                {w.title}
              </span>
              <span className="font-mono-num text-xs font-semibold text-slate-900">
                {w.score}/100
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  w.state === 'hidden'
                    ? 'bg-slate-300'
                    : w.score >= 85
                      ? 'bg-slate-900'
                      : 'bg-slate-500'
                }`}
                style={{ width: `${w.score}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 capitalize">
                {w.state}
                {w.colSpan > 0 ? ` · ${w.colSpan}/12 cols` : ''}
                {w.behaviorHeat > 0 ? ` · +${w.behaviorHeat} recent boost` : ''}
              </span>
              {w.isDismissed ? (
                <button
                  onClick={() => onRestore(w.id)}
                  className="text-[11px] font-medium text-slate-900 hover:underline cursor-pointer"
                >
                  Show again
                </button>
              ) : (
                <button
                  onClick={() => onTogglePin(w.id)}
                  className="text-[11px] font-medium text-slate-700 hover:text-slate-950 hover:underline cursor-pointer"
                >
                  {w.isPinned ? 'Unpin' : 'Pin to top'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">
              {w.reason}
            </p>
          </div>
        ))}
      </div>
    </aside>
  );
}