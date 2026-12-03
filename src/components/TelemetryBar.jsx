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
  const width = 96;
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
      aria-label="Live HDFC latency sparkline"
    >
      <polyline
        fill="none"
        stroke={isAnomaly ? '#b91c1c' : '#475569'}
        strokeWidth="1.5"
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
    <div className="space-y-2.5 mb-4">
      {/* Slim Baseline Telemetry Ticker */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border px-3.5 py-1.5 ${
          telemetry.isAnomaly
            ? 'border-alert/60 bg-alert/5'
            : 'border-hairline bg-surface'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono-num text-[11px] text-muted">
          <button
            onClick={onToggleStream}
            className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-navy cursor-pointer"
            title={streamRunning ? 'Pause live stream' : 'Resume live stream'}
          >
            <Radio
              className={`h-3 w-3 ${
                telemetry.isAnomaly
                  ? 'text-alert animate-pulse'
                  : streamRunning
                    ? 'text-ok'
                    : 'text-muted'
              }`}
            />
            <span>{streamRunning ? 'Live' : 'Paused'}</span>
            {streamRunning ? (
              <Pause className="h-2.5 w-2.5 text-muted" />
            ) : (
              <Play className="h-2.5 w-2.5 text-muted" />
            )}
          </button>

          <span className="text-hairline">|</span>

          <span>
            HDFC UPI{' '}
            <strong className={telemetry.isAnomaly ? 'text-alert' : 'text-ink'}>
              {telemetry.latencyMs} ms
            </strong>{' '}
            <span>(μ {telemetry.mean} ms)</span>
          </span>

          <span>
            Z{' '}
            <strong
              className={
                telemetry.isAnomaly
                  ? 'bg-alert px-1.5 py-0.5 text-white'
                  : 'text-ink'
              }
            >
              {zSign}
              {telemetry.zScore}σ
            </strong>
          </span>

          <span className="hidden sm:inline">
            TPS <strong className="text-ink">{telemetry.tps}</strong>
          </span>

          <span className="hidden md:inline">
            Err{' '}
            <strong className={telemetry.errorRate > 2 ? 'text-alert' : 'text-ink'}>
              {telemetry.errorRate}%
            </strong>
          </span>

          {reroutedToAxis && (
            <span className="border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-[10px] font-medium text-ok">
              Axis failover
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <LatencySparkline
            history={telemetry.history}
            isAnomaly={telemetry.isAnomaly}
          />
          <span className="font-mono-num text-[10px] text-muted hidden sm:inline">
            #{telemetry.tickCount}
          </span>
        </div>
      </div>

      {/* 3-Second Pre-Morph Consent Banner */}
      {preMorphSeconds !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-alert bg-alert text-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-mono-num font-semibold">
              {zSign}
              {telemetry.zScore}σ anomaly
            </span>
            <span>
              HDFC UPI latency reached{' '}
              <strong className="font-mono-num">{telemetry.latencyMs} ms</strong>.
              Switching to Incident Triage in{' '}
              <strong className="font-mono-num underline">
                {preMorphSeconds}s
              </strong>
              .
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onMorphNow}
              className="border border-white bg-white px-3 py-1 font-mono-num text-[11px] font-semibold text-alert hover:bg-paper cursor-pointer"
            >
              Morph Now
            </button>
            <button
              onClick={onHoldLayout}
              className="border border-white/60 bg-transparent px-3 py-1 font-mono-num text-[11px] text-white hover:bg-white/10 cursor-pointer"
            >
              Hold Layout
            </button>
          </div>
        </div>
      )}

      {/* Guided Tour Strip */}
      {activeTour && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-navy bg-navy text-white px-4 py-2.5">
          <div className="flex flex-wrap items-baseline gap-2 text-xs">
            <span className="font-mono-num text-[11px] font-semibold text-white/80">
              {activeTour.title}
            </span>
            <span className="text-white/95">{activeTour.detail}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {tourStep < tourSteps.length - 1 && (
              <button
                onClick={onNextTourStep}
                className="inline-flex items-center gap-1 border border-white bg-white px-2.5 py-1 font-mono-num text-[11px] font-semibold text-navy hover:bg-paper cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={onStopTour}
              className="inline-flex items-center gap-1 border border-white/40 px-2.5 py-1 font-mono-num text-[11px] text-white/90 hover:border-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Exit
            </button>
          </div>
        </div>
      )}
    </div>
  );
}