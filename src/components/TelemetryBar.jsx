import {
  Radio,
  Pause,
  Play,
  AlertTriangle,
  ChevronRight,
  X,
} from 'lucide-react';

function LatencySparkline({ history, isAnomaly }) {
  const values = history.map((pt) => pt.latencyMs);
  const maxVal = Math.max(400, ...values);
  const minVal = Math.min(180, ...values);
  const range = Math.max(1, maxVal - minVal);
  const width = 92;
  const height = 18;

  const points = values
    .map((v, idx) => {
      const x = (idx / Math.max(1, values.length - 1)) * width;
      const y = height - ((v - minVal) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-label="Live HDFC UPI response trend"
    >
      <polyline
        fill="none"
        stroke={isAnomaly ? '#dc2626' : '#0f766e'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function TelemetryBar({
  telemetry,
  streamRunning,
  onToggleStream,
  reroutedToAxis,
  preMorphSeconds,
  onMorphNow,
  onHoldLayout,
  tourStep,
  tourSteps,
  onNextTourStep,
  onStopTour,
}) {
  const activeTour = tourStep !== null ? tourSteps[tourStep] : null;
  const zSign = telemetry.zScore >= 0 ? '+' : '';

  return (
    <div className="space-y-2 mb-4">
      {/* Ultra-compact Live Gateway Status Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-1.5 shadow-xs transition-colors ${
          telemetry.isAnomaly
            ? 'border-red-300 bg-red-50/85'
            : 'border-slate-200/80 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-500">
          <button
            onClick={onToggleStream}
            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            title={streamRunning ? 'Pause live feed' : 'Resume live feed'}
          >
            <Radio
              className={`h-3 w-3 ${
                telemetry.isAnomaly
                  ? 'text-red-600 animate-pulse'
                  : streamRunning
                    ? 'text-emerald-600'
                    : 'text-slate-400'
              }`}
            />
            <span>{streamRunning ? 'Live' : 'Paused'}</span>
            {streamRunning ? (
              <Pause className="h-2.5 w-2.5 text-slate-400" />
            ) : (
              <Play className="h-2.5 w-2.5 text-slate-400" />
            )}
          </button>

          <span className="text-slate-300">|</span>

          <span className="flex items-center gap-1">
            <span>HDFC UPI Gateway:</span>
            <strong
              className={`rounded-full px-1.5 py-0.25 text-[10px] font-semibold ${
                telemetry.isAnomaly
                  ? 'bg-red-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
              }`}
            >
              {telemetry.isAnomaly ? 'Outage' : 'Healthy'}
            </strong>
          </span>

          <span>
            Response:{' '}
            <strong
              className={`font-mono-num ${
                telemetry.isAnomaly ? 'text-red-700 font-semibold' : 'text-slate-950 font-medium'
              }`}
            >
              {telemetry.latencyMs} ms
            </strong>
          </span>

          {telemetry.isAnomaly && (
            <span className="font-mono-num text-[10.5px] font-semibold text-red-700">
              ({zSign}
              {telemetry.zScore}σ)
            </span>
          )}

          <span className="hidden sm:inline">
            Traffic:{' '}
            <strong className="font-mono-num text-slate-950 font-medium">
              {telemetry.tps} txns/s
            </strong>
          </span>

          <span className="hidden md:inline">
            Failures:{' '}
            <strong
              className={`font-mono-num ${
                telemetry.errorRate > 2 ? 'text-red-700 font-semibold' : 'text-slate-950 font-medium'
              }`}
            >
              {telemetry.errorRate}%
            </strong>
          </span>

          {reroutedToAxis && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
              Axis Backup failover
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <LatencySparkline
            history={telemetry.history}
            isAnomaly={telemetry.isAnomaly}
          />
          <span className="text-[10px] text-slate-400 font-mono-num hidden sm:inline">
            #{telemetry.tickCount}
          </span>
        </div>
      </div>

      {/* 3-Second Pre-Morph Warning */}
      {preMorphSeconds !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-700 bg-red-600 text-white px-4 py-2.5 shadow-md">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Outage Warning:</strong> HDFC UPI slowed to{' '}
              <strong className="font-mono-num">{telemetry.latencyMs} ms</strong>. Adaptive switch in{' '}
              <strong className="font-mono-num underline">
                {preMorphSeconds}s
              </strong>
              .
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onMorphNow}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer transition-colors"
            >
              Switch now
            </button>
            <button
              onClick={onHoldLayout}
              className="rounded-lg border border-white/40 bg-transparent px-2.5 py-1 text-xs font-medium text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              Hold layout
            </button>
          </div>
        </div>
      )}

      {/* Guided Walkthrough Banner */}
      {activeTour && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 text-white px-4 py-2.5 shadow-md">
          <div className="space-y-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              Guided Demo · {activeTour.title}
            </p>
            <p className="text-xs text-slate-100">
              {activeTour.detail}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {tourStep < tourSteps.length - 1 && (
              <button
                onClick={onNextTourStep}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                Next Step
                <ChevronRight className="h-3 w-3" />
              </button>
            )}
            <button
              onClick={onStopTour}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer transition-colors"
            >
              <X className="h-3 w-3" />
              Exit Demo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}