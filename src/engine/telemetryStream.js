import { DEFAULT_ENGINE_WEIGHTS } from './morphEngine';

const INITIAL_BASELINE = [228, 241, 234, 246, 231, 239, 243, 236, 240, 232, 238, 235];

export function computeZScoreStats(baselineSamples, latestValue) {
  const n = baselineSamples.length || 1;
  const mean = baselineSamples.reduce((acc, v) => acc + v, 0) / n;
  const variance =
    baselineSamples.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.max(8, Math.sqrt(variance));
  const zScore = (latestValue - mean) / stdDev;

  return {
    mean: Math.round(mean),
    stdDev: Number(stdDev.toFixed(1)),
    zScore: Number(zScore.toFixed(2)),
    isAnomaly: zScore >= 2.5,
  };
}

export function createInitialTelemetry() {
  const latest = INITIAL_BASELINE[INITIAL_BASELINE.length - 1];
  const stats = computeZScoreStats(INITIAL_BASELINE, latest);
  return {
    baseline: [...INITIAL_BASELINE],
    history: INITIAL_BASELINE.map((ms, idx) => ({
      tick: idx + 1,
      latencyMs: ms,
      zScore: 0,
    })),
    tickCount: INITIAL_BASELINE.length,
    latencyMs: latest,
    tps: 1420,
    errorRate: 0.4,
    ...stats,
  };
}

/**
 * Advances live FinTech rail telemetry by one 2s tick.
 * Keeps healthy observations in the rolling baseline so sustained
 * outages preserve an accurate Z-score instead of masking themselves.
 */
export function stepTelemetry(prev, { spikeActive = false, reroutedToAxis = false } = {}) {
  const nextTick = prev.tickCount + 1;
  const wave = Math.sin(nextTick * 0.9) * 7 + Math.cos(nextTick * 1.7) * 5;

  let nextLatency;
  let nextTps;
  let nextErrorRate;

  if (spikeActive && !reroutedToAxis) {
    nextLatency = Math.round(1420 + Math.abs(wave) * 45 + ((nextTick * 37) % 180));
    nextTps = Math.max(420, Math.round(780 - Math.abs(wave) * 14));
    nextErrorRate = Number((5.8 + (nextTick % 3) * 0.3).toFixed(1));
  } else if (reroutedToAxis) {
    nextLatency = Math.round(212 + wave * 0.6);
    nextTps = Math.round(1380 + wave * 6);
    nextErrorRate = 0.6;
  } else {
    nextLatency = Math.round(236 + wave);
    nextTps = Math.round(1420 + wave * 8);
    nextErrorRate = Number((0.4 + Math.abs(wave % 3) * 0.1).toFixed(1));
  }

  const stats = computeZScoreStats(prev.baseline, nextLatency);
  const nextBaseline = stats.isAnomaly
    ? prev.baseline
    : [...prev.baseline.slice(1), nextLatency];

  const nextHistory = [
    ...prev.history.slice(-15),
    {
      tick: nextTick,
      latencyMs: nextLatency,
      zScore: stats.zScore,
    },
  ];

  return {
    baseline: nextBaseline,
    history: nextHistory,
    tickCount: nextTick,
    latencyMs: nextLatency,
    tps: nextTps,
    errorRate: nextErrorRate,
    ...stats,
  };
}

export function encodeWarRoomUrl({
  activePreset,
  query,
  urgencyMode,
  accessibleMode,
  liveSpike,
  showXray,
  engineWeights,
  pinnedIds,
  lockedSpans,
}) {
  const params = new URLSearchParams();
  if (activePreset && activePreset !== 'overview') params.set('preset', activePreset);
  if (query.trim()) params.set('q', query.trim());
  if (urgencyMode !== 'auto') params.set('urg', urgencyMode);
  if (accessibleMode) params.set('focus', '1');
  if (liveSpike) params.set('spike', '1');
  if (showXray) params.set('xray', '1');

  const wStr = `${engineWeights.intent.toFixed(1)},${engineWeights.urgency.toFixed(1)},${engineWeights.behavior.toFixed(1)}`;
  if (wStr !== '1.0,1.0,1.0') params.set('w', wStr);

  if (pinnedIds.length > 0) params.set('pins', pinnedIds.join(','));

  const spanPairs = Object.entries(lockedSpans).map(([id, sp]) => `${id}:${sp}`);
  if (spanPairs.length > 0) params.set('spans', spanPairs.join(','));

  const qs = params.toString();
  const base = `${window.location.origin}${window.location.pathname}`;
  return qs ? `${base}?${qs}` : base;
}

export function decodeWarRoomUrl(search = window.location.search) {
  try {
    const params = new URLSearchParams(search);
    if ([...params.keys()].length === 0) return null;

    const weightsParam = params.get('w');
    let engineWeights = { ...DEFAULT_ENGINE_WEIGHTS };
    if (weightsParam) {
      const parts = weightsParam.split(',').map((v) => parseFloat(v));
      if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
        engineWeights = {
          intent: Math.min(2, Math.max(0.5, parts[0])),
          urgency: Math.min(2, Math.max(0.5, parts[1])),
          behavior: Math.min(2, Math.max(0.5, parts[2])),
        };
      }
    }

    const pinsParam = params.get('pins');
    const pinnedIds = pinsParam ? pinsParam.split(',').filter(Boolean) : [];

    const spansParam = params.get('spans');
    const lockedSpans = {};
    if (spansParam) {
      for (const pair of spansParam.split(',')) {
        const [id, spRaw] = pair.split(':');
        const sp = parseInt(spRaw, 10);
        if (id && [4, 6, 8, 12].includes(sp)) {
          lockedSpans[id] = sp;
        }
      }
    }

    return {
      activePreset: params.get('preset') || 'overview',
      query: params.get('q') || '',
      urgencyMode: params.get('urg') === 'critical' ? 'critical' : 'auto',
      accessibleMode: params.get('focus') === '1',
      liveSpike: params.get('spike') === '1',
      showXray: params.get('xray') === '1',
      engineWeights,
      pinnedIds,
      lockedSpans,
    };
  } catch {
    return null;
  }
}