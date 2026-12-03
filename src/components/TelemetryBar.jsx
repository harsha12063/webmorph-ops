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
  const width = 112;
  const height = 22;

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
        stroke={isAnomaly ? '#b91c1c' : '#1e3a5f'}
        strokeWidth="1.75"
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
    <div className="space-y-3 mb-4">
      {/* Live Rolling Z-Score Telemetry Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-2 ${
          telemetry.isAnomaly
            ? 'border-alert bg-alert/5'
            : 'border-hairline bg-surface'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-num text-[11px]">
          <button
            onClick={onToggleStream}
            className="inline-flex items-center gap-1.5 font-semibold text-navy hover:underline cursor-pointer"
            title={streamRunning ? 'Pause live telemetry' : 'Resume live telemetry'}
          >
            <Radio
              className={`h-3.5 w-3.5 ${
                telemetry.isAnomaly
                  ? 'text-alert animate-pulse'
                  : streamRunning
                    ? 'text-ok'
                    : 'text-muted'
              }`}
            />
            {streamRunning ? 'TELEMETRY LIVE' : 'STREAM PAUSED'}
            {streamRunning ? (
              <Pause className="h-3 w-3 text-muted" />
            ) : (
              <Play className="h-3 w-3 text-muted" />
            )}
          </button>

          <span className="text-hairline">|</span>

          <span>
            <span className="text-muted">HDFC UPI: </span>
            <strong className={telemetry.isAnomaly ? 'text-alert' : 'text-navy'}>
              {telemetry.latencyMs} ms
            </strong>
            <span className="text-muted"> (μ={telemetry.mean}ms)</span>
          </span>

          <span>
            <span className="text-muted">Z-SCORE: </span>
            <span
              className={`px-1.5 py-0.5 font-semibold ${
                telemetry.isAnomaly
                  ? 'bg-alert text-white'
                  : 'bg-paper border border-hairline text-ink'
              }`}
            >
              {zSign}
              {telemetry.zScore}σ{telemetry.isAnomaly ? ' ANOMALY' : ''}
            </span>
          </span>

          <span className="hidden sm:inline">
            <span className="text-muted">TPS: </span>
            <strong className="text-ink">{telemetry.tps}</strong>
          </span>

          <span className="hidden md:inline">
            <span className="text-muted">ERR: </span>
            <strong className={telemetry.errorRate > 2 ? 'text-alert' : 'text-ok'}>
              {telemetry.errorRate}%
            </strong>
          </span>

          {reroutedToAxis && (
            <span className="border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-[10px] font-semibold text-ok">
              AXIS FAILOVER ACTIVE
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <LatencySparkline
            history={telemetry.history}
            isAnomaly={telemetry.isAnomaly}
          />
          <span className="font-mono-num text-[10px] text-muted hidden sm:inline">
            tick #{telemetry.tickCount}
          </span>
        </div>
      </div>

      {/* 3-Second Pre-Morph Human-in-the-Loop Consent Banner */}
      {preMorphSeconds !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-alert bg-alert text-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-mono-num font-bold uppercase tracking-wider">
              Z-SCORE ANOMALY ({zSign}
              {telemetry.zScore}σ &gt; 2.5σ):
            </span>
            <span>
              HDFC Nodal UPI latency surged to{' '}
              <strong className="font-mono-num">{telemetry.latencyMs} ms</strong>.
              Auto-morphing to <strong>UPI Incident Triage</strong> in{' '}
              <strong className="font-mono-num underline">
                {preMorphSeconds}s
              </strong>
              ...
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onMorphNow}
              className="border border-white bg-white px-3 py-1 font-mono-num text-[11px] font-bold text-alert hover:bg-paper cursor-pointer"
            >
              Morph Now
            </button>
            <button
              onClick={onHoldLayout}
              className="border border-white/70 bg-transparent px-3 py-1 font-mono-num text-[11px] font-medium text-white hover:bg-white/10 cursor-pointer"
            >
              Hold Layout
            </button>
          </div>
        </div>
      )}

      {/* 1-Click Guided Incident Tour Bar */}
      {activeTour && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-navy bg-navy text-white px-4 py-2.5">
          <div className="space-y-0.5">
            <p className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-white/80">
              Guided Architecture Tour · {activeTour.title}
            </p>
            <p className="text-xs text-white/95">{activeTour.detail}</p>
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
              Exit Tour
            </button>
          </div>
        </div>
      )}
    </div>
  );
}