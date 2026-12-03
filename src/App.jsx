import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  Search,
  X,
  Pin,
  EyeOff,
  Eye,
  RotateCcw,
  SlidersHorizontal,
  AlertTriangle,
  Activity,
  Layers,
  CheckCircle2,
  Columns2,
  Sparkles,
  Zap,
  ScanSearch,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Flame,
  Clock,
} from 'lucide-react';
import { failedTransactions } from './data/mockData';
import {
  WIDGET_CATALOG,
  PRESET_INTENTS,
  DEFAULT_ENGINE_WEIGHTS,
  BEHAVIOR_HALF_LIFE_MS,
  computeMorphRecipe,
} from './engine/morphEngine';
import {
  KpiSummaryWidget,
  FailedTxnsWidget,
  RootCauseLogsWidget,
  GatewayHealthWidget,
} from './components/widgets/CoreWidgets';
import {
  ImpactedMerchantsWidget,
  SettlementBatchesWidget,
  ChannelBreakdownWidget,
  SupportQueueWidget,
} from './components/widgets/OpsWidgets';

const STORAGE_KEY = 'webmorph_ops_signals_v3';

const WIDGET_COMPONENTS = {
  kpi_summary: KpiSummaryWidget,
  failed_txns: FailedTxnsWidget,
  root_cause_logs: RootCauseLogsWidget,
  gateway_health: GatewayHealthWidget,
  impacted_merchants: ImpactedMerchantsWidget,
  settlement_batches: SettlementBatchesWidget,
  channel_breakdown: ChannelBreakdownWidget,
  support_queue: SupportQueueWidget,
};

const COL_SPAN_CLASSES = {
  1: 'col-span-1',
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  8: 'lg:col-span-8',
  12: 'lg:col-span-12',
};

const SPAN_OPTIONS = [4, 6, 8, 12];

const QUICK_PROMPTS = [
  'Why are HDFC UPI payments failing?',
  'Approve pending NEFT payouts',
  'Check Deccan Electronics complaints',
  'Simplify screen for calm reading',
];

const INITIAL_LIVE_STATE = {
  reroutedToAxis: false,
  retriedIds: [],
  notifiedMerchants: [],
  approvedBatches: [],
  escalatedTickets: [],
};

function getLayoutSignature(recipe) {
  if (!recipe) return '';
  const visibleSig = recipe.widgets
    .filter((w) => w.state !== 'hidden')
    .map((w) => `${w.id}:${w.state}:${w.colSpan}`)
    .join('|');
  return `${recipe.themeMood}::${recipe.gridColumns}::${visibleSig}`;
}

function getWidgetTitle(widgetId) {
  return WIDGET_CATALOG.find((w) => w.id === widgetId)?.title || widgetId;
}

function loadSavedSignals() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        pinnedIds: [],
        dismissedIds: [],
        behaviorEvents: [],
        lockedSpans: {},
        engineWeights: { ...DEFAULT_ENGINE_WEIGHTS },
      };
    }
    const parsed = JSON.parse(raw);
    const cutoff = Date.now() - BEHAVIOR_HALF_LIFE_MS * 4;
    return {
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      behaviorEvents: Array.isArray(parsed.behaviorEvents)
        ? parsed.behaviorEvents.filter((ev) => ev && ev.timestamp > cutoff)
        : [],
      lockedSpans:
        parsed.lockedSpans && typeof parsed.lockedSpans === 'object'
          ? parsed.lockedSpans
          : {},
      engineWeights:
        parsed.engineWeights && typeof parsed.engineWeights === 'object'
          ? { ...DEFAULT_ENGINE_WEIGHTS, ...parsed.engineWeights }
          : { ...DEFAULT_ENGINE_WEIGHTS },
    };
  } catch {
    return {
      pinnedIds: [],
      dismissedIds: [],
      behaviorEvents: [],
      lockedSpans: {},
      engineWeights: { ...DEFAULT_ENGINE_WEIGHTS },
    };
  }
}

export default function App() {
  const savedSignals = useMemo(() => loadSavedSignals(), []);

  const [query, setQuery] = useState('');
  const [activePreset, setActivePreset] = useState('overview');
  const [urgencyMode, setUrgencyMode] = useState('auto');
  const [accessibleMode, setAccessibleMode] = useState(false);
  const [liveSpike, setLiveSpike] = useState(false);
  const [isStaticCompare, setIsStaticCompare] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [showXray, setShowXray] = useState(false);

  const [pinnedIds, setPinnedIds] = useState(savedSignals.pinnedIds);
  const [dismissedIds, setDismissedIds] = useState(savedSignals.dismissedIds);
  const [behaviorEvents, setBehaviorEvents] = useState(
    savedSignals.behaviorEvents
  );
  const [lockedSpans, setLockedSpans] = useState(savedSignals.lockedSpans);
  const [engineWeights, setEngineWeights] = useState(
    savedSignals.engineWeights
  );
  const [liveState, setLiveState] = useState(INITIAL_LIVE_STATE);
  const [lastFeedback, setLastFeedback] = useState('');

  // Exponential decay clock + Anti-Thrash Focus Lock state
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [antiThrashEnabled, setAntiThrashEnabled] = useState(true);
  const [hoveredWidgetId, setHoveredWidgetId] = useState(null);
  const [demoLockWidgetId, setDemoLockWidgetId] = useState(null);
  const [stableStates, setStableStates] = useState({});

  const bypassLockRef = useRef(false);
  const demoTimerRef = useRef(null);

  // Tick decay clock every 3s while active behavioral signals exist
  useEffect(() => {
    if (behaviorEvents.length === 0) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowTs(current);
      setBehaviorEvents((prev) => {
        const fresh = prev.filter(
          (ev) => current - ev.timestamp < BEHAVIOR_HALF_LIFE_MS * 4
        );
        return fresh.length === prev.length ? prev : fresh;
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [behaviorEvents.length]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          pinnedIds,
          dismissedIds,
          behaviorEvents,
          lockedSpans,
          engineWeights,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [pinnedIds, dismissedIds, behaviorEvents, lockedSpans, engineWeights]);

  // Live recipe computed continuously by the Morph Engine
  const liveRecipe = useMemo(
    () =>
      computeMorphRecipe({
        query,
        activePreset,
        urgencyMode,
        accessibleMode,
        liveSpike,
        engineWeights,
        userSignals: { pinnedIds, dismissedIds, behaviorEvents, lockedSpans },
        previousStates: stableStates,
        nowTs,
      }),
    [
      query,
      activePreset,
      urgencyMode,
      accessibleMode,
      liveSpike,
      engineWeights,
      pinnedIds,
      dismissedIds,
      behaviorEvents,
      lockedSpans,
      stableStates,
      nowTs,
    ]
  );

  // Committed recipe rendered on screen (frozen during Anti-Thrash Focus Lock)
  const [committedRecipe, setCommittedRecipe] = useState(liveRecipe);
  const activeLockWidgetId = antiThrashEnabled
    ? demoLockWidgetId || hoveredWidgetId
    : null;

  const hasQueuedMorph =
    !isStaticCompare &&
    Boolean(activeLockWidgetId) &&
    getLayoutSignature(liveRecipe) !== getLayoutSignature(committedRecipe);

  useEffect(() => {
    const layoutChanged =
      getLayoutSignature(liveRecipe) !== getLayoutSignature(committedRecipe);

    if (!activeLockWidgetId || !layoutChanged || bypassLockRef.current) {
      bypassLockRef.current = false;
      setCommittedRecipe(liveRecipe);

      setStableStates((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const w of liveRecipe.widgets) {
          if (next[w.id] !== w.state) {
            next[w.id] = w.state;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [liveRecipe, committedRecipe, activeLockWidgetId]);

  const recipe = committedRecipe;

  // Human-readable diff of what's queued behind the Focus Lock
  const queuedDiffs = useMemo(() => {
    if (!hasQueuedMorph) return [];
    const committedMap = Object.fromEntries(
      committedRecipe.widgets.map((w) => [w.id, w])
    );
    const diffs = [];
    for (const nextW of liveRecipe.widgets) {
      const curW = committedMap[nextW.id];
      if (!curW) continue;
      if (curW.state !== nextW.state || curW.colSpan !== nextW.colSpan) {
        diffs.push(
          `${nextW.title.split(' ')[0]}: ${curW.state}(${curW.colSpan}c) → ${nextW.state}(${nextW.colSpan}c)`
        );
      }
    }
    return diffs.slice(0, 3);
  }, [hasQueuedMorph, committedRecipe, liveRecipe]);

  const displayedWidgets = useMemo(() => {
    if (!isStaticCompare) {
      return recipe.widgets.filter((w) => w.state !== 'hidden');
    }
    return WIDGET_CATALOG.map((w, idx) => ({
      ...w,
      score: 50,
      behaviorHeat: 0,
      hysteresisHeld: false,
      scoreBreakdown: {
        base: 50,
        intentBoost: 0,
        urgencyBoost: 0,
        behaviorBoost: 0,
        pinDelta: 0,
        rawTotal: 50,
        finalScore: 50,
      },
      state: 'standard',
      colSpan: 6,
      rowIndex: Math.floor(idx / 2) + 1,
      constraintMode: 'STATIC-FIXED',
      isPinned: false,
      isDismissed: false,
      lockedSpan: null,
      reason: 'Static legacy grid — no intent filtering or layout morphing',
    }));
  }, [isStaticCompare, recipe.widgets]);

  const isAlertMood = !isStaticCompare && recipe.themeMood === 'alert';
  const isFocusMood = !isStaticCompare && recipe.themeMood === 'accessible';

  function flushQueuedMorphNow() {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    setDemoLockWidgetId(null);
    bypassLockRef.current = true;
    setCommittedRecipe(liveRecipe);
    setLastFeedback('Focus Lock released — queued morph applied cleanly.');
  }

  function handleDemoFocusLock() {
    setIsStaticCompare(false);
    setAccessibleMode(false);
    setAntiThrashEnabled(true);
    const targetId =
      displayedWidgets.find((w) => w.id === 'failed_txns')?.id ||
      displayedWidgets[0]?.id ||
      'kpi_summary';

    setDemoLockWidgetId(targetId);
    setNowTs(Date.now());
    setBehaviorEvents((prev) => [
      ...prev,
      {
        widgetId: 'failed_txns',
        actionType: 'retry_burst',
        weight: 16,
        timestamp: Date.now(),
      },
    ]);
    setLiveSpike(true);
    setLastFeedback(
      `Anti-Thrash Demo: Locked "${getWidgetTitle(targetId)}" for 4s while spike arrived — layout queued safely.`
    );

    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    demoTimerRef.current = setTimeout(() => {
      setDemoLockWidgetId(null);
      setLastFeedback(
        'Anti-Thrash Demo: Lock released — queued Incident morph applied without interrupting active clicks.'
      );
    }, 4000);
  }

  function handleQueryChange(nextText) {
    bypassLockRef.current = true;
    setDemoLockWidgetId(null);
    setIsStaticCompare(false);
    setQuery(nextText);
    if (nextText.trim() && accessibleMode) {
      setAccessibleMode(false);
    }
  }

  function handlePresetSelect(presetId) {
    bypassLockRef.current = true;
    setDemoLockWidgetId(null);
    setIsStaticCompare(false);
    setLiveSpike(false);
    setQuery('');
    setActivePreset(presetId);
    setAccessibleMode(presetId === 'focus');
  }

  function handleToggleFocus() {
    bypassLockRef.current = true;
    setDemoLockWidgetId(null);
    setIsStaticCompare(false);
    if (accessibleMode) {
      setAccessibleMode(false);
      if (activePreset === 'focus') setActivePreset('overview');
    } else {
      setQuery('');
      setAccessibleMode(true);
    }
  }

  function handleToggleLiveSpike() {
    setIsStaticCompare(false);
    setAccessibleMode(false);
    setQuery('');
    setLiveSpike((prev) => {
      const next = !prev;
      if (next) {
        setActivePreset('overview');
        setLastFeedback(
          'Telemetry Spike Injected (14,200 ms) — WebMorph auto-reconfigured to Incident Triage.'
        );
      } else {
        setLastFeedback(
          'Live spike resolved — workspace morphed back to Executive Overview.'
        );
      }
      return next;
    });
  }

  function handleTogglePin(widgetId) {
    bypassLockRef.current = true;
    setDismissedIds((prev) => prev.filter((id) => id !== widgetId));
    setPinnedIds((prev) => {
      const exists = prev.includes(widgetId);
      if (exists) {
        setLockedSpans((spans) => {
          const nextSpans = { ...spans };
          delete nextSpans[widgetId];
          return nextSpans;
        });
        return prev.filter((id) => id !== widgetId);
      }
      setLastFeedback(
        `Constraint Solver locked "${getWidgetTitle(widgetId)}" — surrounding rows rebalanced to 12 cols.`
      );
      return [...prev, widgetId];
    });
  }

  function handleSpanLockChange(widgetId, nextSpan) {
    bypassLockRef.current = true;
    if (!pinnedIds.includes(widgetId)) {
      setPinnedIds((prev) => [...prev, widgetId]);
    }
    setLockedSpans((prev) => ({
      ...prev,
      [widgetId]: nextSpan,
    }));
    setLastFeedback(
      `Locked ${getWidgetTitle(widgetId)} to ${nextSpan}/12 cols — free modules repacked around constraint.`
    );
  }

  function handleDismiss(widgetId) {
    bypassLockRef.current = true;
    setPinnedIds((prev) => prev.filter((id) => id !== widgetId));
    setLockedSpans((prev) => {
      const nextSpans = { ...prev };
      delete nextSpans[widgetId];
      return nextSpans;
    });
    setDismissedIds((prev) =>
      prev.includes(widgetId) ? prev : [...prev, widgetId]
    );
  }

  function handleRestore(widgetId) {
    bypassLockRef.current = true;
    setDismissedIds((prev) => prev.filter((id) => id !== widgetId));
  }

  function handleWeightChange(key, value) {
    bypassLockRef.current = true;
    setIsStaticCompare(false);
    setEngineWeights((prev) => ({
      ...prev,
      [key]: parseFloat(value),
    }));
  }

  function handleWidgetAction(widgetId, actionType, payload) {
    const now = Date.now();
    const actionWeight =
      actionType === 'retry_all' || actionType === 'toggle_reroute' ? 12 : 8;

    setNowTs(now);
    setBehaviorEvents((prev) => [
      ...prev,
      { widgetId, actionType, weight: actionWeight, timestamp: now },
    ]);

    if (actionType === 'retry_all') {
      setLiveState((prev) => ({
        ...prev,
        retriedIds: failedTransactions.map((t) => t.id),
      }));
      setLastFeedback(
        'Re-queued all failed UPI/Card txns · +12 decaying heat propagated to correlated logs & rail health.'
      );
    } else if (actionType === 'retry_one') {
      setLiveState((prev) => ({
        ...prev,
        retriedIds: prev.retriedIds.includes(payload)
          ? prev.retriedIds
          : [...prev.retriedIds, payload],
      }));
      setLastFeedback(
        `Retried ${payload} · +8 behavioral heat logged (Focus Lock protecting active table).`
      );
    } else if (actionType === 'toggle_reroute') {
      setLiveState((prev) => {
        const next = !prev.reroutedToAxis;
        setLastFeedback(
          next
            ? 'Failover active: UPI traffic rerouted from HDFC Nodal Switch to Axis Backup.'
            : 'Restored primary routing back to HDFC Nodal Switch.'
        );
        return { ...prev, reroutedToAxis: next };
      });
    } else if (actionType === 'notify_merchant') {
      setLiveState((prev) => ({
        ...prev,
        notifiedMerchants: prev.notifiedMerchants.includes(payload)
          ? prev.notifiedMerchants
          : [...prev.notifiedMerchants, payload],
      }));
      setLastFeedback(`Sent outage advisory to ${payload}.`);
    } else if (actionType === 'approve_batch') {
      setLiveState((prev) => ({
        ...prev,
        approvedBatches: prev.approvedBatches.includes(payload)
          ? prev.approvedBatches
          : [...prev.approvedBatches, payload],
      }));
      setLastFeedback(`Approved and queued payout batch ${payload}.`);
    } else if (actionType === 'escalate_ticket') {
      setLiveState((prev) => ({
        ...prev,
        escalatedTickets: prev.escalatedTickets.includes(payload)
          ? prev.escalatedTickets
          : [...prev.escalatedTickets, payload],
      }));
      setLastFeedback(`Sent live recovery ETA on ticket ${payload}.`);
    }
  }

  function handleResetSession() {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    bypassLockRef.current = true;
    setDemoLockWidgetId(null);
    setHoveredWidgetId(null);
    setQuery('');
    setActivePreset('overview');
    setUrgencyMode('auto');
    setAccessibleMode(false);
    setLiveSpike(false);
    setIsStaticCompare(false);
    setPinnedIds([]);
    setDismissedIds([]);
    setBehaviorEvents([]);
    setLockedSpans({});
    setStableStates({});
    setEngineWeights({ ...DEFAULT_ENGINE_WEIGHTS });
    setLiveState(INITIAL_LIVE_STATE);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setLastFeedback('Workspace, behavioral decay memory & constraint locks reset.');
  }

  const totalLearnedSignals =
    pinnedIds.length + dismissedIds.length + behaviorEvents.length;

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      {/* Adaptive Royal Navy Masthead */}
      <header
        className={`border-b transition-colors duration-300 ${
          isAlertMood
            ? 'border-alert bg-navy-deep text-white'
            : 'border-navy bg-navy text-white'
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`h-9 w-9 border flex items-center justify-center font-mono-num text-xs font-bold ${
                isAlertMood
                  ? 'border-alert bg-alert text-white'
                  : 'border-white/30 bg-navy-deep text-white'
              }`}
            >
              WM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">
                  WEBMORPH OPS
                </h1>
                <span
                  className={`font-mono-num px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    isStaticCompare
                      ? 'bg-warn text-white'
                      : isAlertMood
                        ? 'bg-alert text-white'
                        : isFocusMood
                          ? 'bg-white text-navy'
                          : 'border border-white/30 bg-navy-deep text-white/90'
                  }`}
                >
                  {isStaticCompare
                    ? 'STATIC LEGACY COMPARISON'
                    : liveSpike && isAlertMood
                      ? 'AUTONOMOUS SPIKE MORPH'
                      : isAlertMood
                        ? 'CRITICAL ALERT MOOD'
                        : isFocusMood
                          ? 'FOCUS / ACCESSIBLE'
                          : 'ADAPTIVE MORPH ACTIVE'}
                </span>
              </div>
              <p className="font-mono-num text-[11px] uppercase tracking-wider text-white/70">
                SNH-WD-02 // Adaptive Indian FinTech Command
              </p>
            </div>
          </div>

          {/* Top Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleLiveSpike}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                liveSpike
                  ? 'border-alert bg-alert text-white'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              {liveSpike ? 'Resolve Live Spike' : 'Simulate Live Spike'}
            </button>

            <button
              onClick={() => setIsStaticCompare((s) => !s)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isStaticCompare
                  ? 'border-warn bg-warn text-white'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              {isStaticCompare ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Switch to WebMorph
                </>
              ) : (
                <>
                  <Columns2 className="h-3.5 w-3.5" />
                  Compare: Static UI
                </>
              )}
            </button>

            <button
              onClick={() => setShowXray((x) => !x)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showXray
                  ? 'border-white bg-white text-navy'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              Engine X-Ray
            </button>

            <button
              onClick={() => setAntiThrashEnabled((a) => !a)}
              title="Prevents layout shifts while hovering or clicking inside a widget"
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                hasQueuedMorph
                  ? 'border-warn bg-warn text-white'
                  : antiThrashEnabled
                    ? 'border-white/50 bg-navy-deep text-white hover:border-white'
                    : 'border-white/20 bg-navy-deep/50 text-white/50 hover:border-white/50'
              }`}
            >
              {hasQueuedMorph ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {hasQueuedMorph
                ? 'Focus Lock: Queued'
                : antiThrashEnabled
                  ? 'Focus Lock: On'
                  : 'Focus Lock: Off'}
            </button>

            <button
              onClick={() => {
                bypassLockRef.current = true;
                setIsStaticCompare(false);
                setUrgencyMode((u) => (u === 'critical' ? 'auto' : 'critical'));
              }}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                urgencyMode === 'critical' && !isStaticCompare
                  ? 'border-alert bg-alert text-white'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {urgencyMode === 'critical'
                ? 'Urgency: Forced Critical'
                : 'Urgency: Auto'}
            </button>

            <button
              onClick={handleToggleFocus}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isFocusMood
                  ? 'border-white bg-white text-navy'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Focus Mode
            </button>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showInspector
                  ? 'border-white bg-white text-navy'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Morph Inspector
            </button>

            <button
              onClick={handleResetSession}
              title="Reset workspace & clear saved browser memory"
              className="inline-flex items-center gap-1.5 border border-white/30 bg-navy-deep px-2.5 py-1.5 text-xs text-white/80 hover:border-white hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Critical Incident Banner */}
        {isAlertMood && (
          <div className="border-t border-alert/60 bg-alert/95 px-4 sm:px-6 py-1.5 text-xs text-white">
            <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-2 font-mono-num">
              <span>
                {liveSpike
                  ? 'AUTONOMOUS TELEMETRY ALERT: HDFC Nodal UPI Switch hit 14,200 ms (504 timeout surge) — UI auto-morphed.'
                  : 'ACTIVE INCIDENT: HDFC Nodal UPI Switch 504 timeout spike — UI reconfigured for rapid triage.'}
              </span>
              <span>
                {liveState.reroutedToAxis
                  ? 'STATUS: REROUTED TO AXIS BACKUP'
                  : 'ACTION: FAILOVER READY'}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Intent Command Bar + Preset Switcher */}
      <section className="border-b border-hairline bg-surface">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Tell WebMorph your intent (e.g., 'why are HDFC UPI payments failing?' or 'approve NEFT payouts')..."
                className="w-full border border-navy bg-paper pl-10 pr-10 py-2.5 text-sm text-ink placeholder:text-muted focus:bg-surface focus:outline-none"
              />
              {query && (
                <button
                  onClick={() => handleQueryChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                  aria-label="Clear intent query"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono-num text-xs text-muted shrink-0">
              <Layers className="h-4 w-4 text-navy" />
              {isStaticCompare ? (
                <span>
                  <strong className="text-warn">8</strong> static widgets ·{' '}
                  <strong>0</strong> pruned
                </span>
              ) : (
                <span>
                  <strong className="text-navy">{recipe.visibleCount}</strong>{' '}
                  active · <strong>{recipe.hiddenCount}</strong> pruned
                  {recipe.solverMeta.constraintsActive > 0 && (
                    <>
                      {' '}
                      ·{' '}
                      <strong className="text-navy">
                        {recipe.solverMeta.constraintsActive}
                      </strong>{' '}
                      pinned
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Preset Intent Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num text-[11px] uppercase tracking-wider text-muted mr-1">
              Intents:
            </span>
            {PRESET_INTENTS.map((preset) => {
              const isActive =
                !isStaticCompare && recipe.intentId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => handlePresetSelect(preset.id)}
                  className={`border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    isActive
                      ? 'border-navy bg-navy text-white'
                      : 'border-hairline bg-paper text-ink hover:border-navy'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Quick-Try Natural Language Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
              Try typing:
            </span>
            {QUICK_PROMPTS.map((sample) => (
              <button
                key={sample}
                onClick={() => handleQueryChange(sample)}
                className="border border-dashed border-hairline bg-surface px-2.5 py-0.5 text-[11px] text-muted hover:border-navy hover:text-navy cursor-pointer"
              >
                "{sample}"
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Workspace + Live Morph Inspector */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-5">
        {/* Anti-Thrash Queued Morph Banner */}
        {hasQueuedMorph && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-warn bg-warn/10 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ShieldAlert className="h-4 w-4 shrink-0 text-warn" />
              <span className="font-mono-num font-semibold uppercase tracking-wider text-warn">
                Anti-Thrash Focus Lock:
              </span>
              <span className="text-ink">
                Protecting active pointer on{' '}
                <strong>{getWidgetTitle(activeLockWidgetId)}</strong>. Queued:{' '}
                <span className="font-mono-num text-[11px]">
                  {queuedDiffs.length > 0
                    ? queuedDiffs.join(' · ')
                    : 'Layout transition pending cursor exit'}
                </span>
              </span>
            </div>
            <button
              onClick={flushQueuedMorphNow}
              className="border border-navy bg-navy px-3 py-1 text-[11px] font-medium text-white hover:bg-navy-deep cursor-pointer"
            >
              Apply Queued Morph Now
            </button>
          </div>
        )}

        {/* Intent Context & Feedback Bar */}
        <div
          className={`mb-4 flex flex-wrap items-center justify-between gap-3 border px-4 py-2.5 ${
            isStaticCompare
              ? 'border-warn bg-warn/10'
              : 'border-hairline bg-surface'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Activity
              className={`h-4 w-4 shrink-0 ${
                isStaticCompare ? 'text-warn' : 'text-navy'
              }`}
            />
            {isStaticCompare ? (
              <>
                <span className="font-semibold text-warn uppercase tracking-wider">
                  Legacy Static Comparison:
                </span>
                <span className="text-ink">
                  All 8 widgets rendered in fixed order with zero intent pruning
                  or hierarchy — click "Switch to WebMorph" to see adaptive
                  reconfiguration.
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-navy uppercase tracking-wider">
                  {recipe.intentLabel}:
                </span>
                <span className="text-muted">{recipe.intentDescription}</span>
              </>
            )}
          </div>
          {lastFeedback && !isStaticCompare && (
            <div className="flex items-center gap-1.5 font-mono-num text-[11px] text-ok">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{lastFeedback}</span>
            </div>
          )}
        </div>

        <div
          className={`grid grid-cols-1 gap-5 items-start ${
            showInspector ? 'xl:grid-cols-[1fr_340px]' : ''
          }`}
        >
          {/* Morphing Widget Grid */}
          <LayoutGroup>
            <div
              className={
                !isStaticCompare && recipe.gridColumns === 1
                  ? 'grid grid-cols-1 gap-5 max-w-3xl mx-auto w-full'
                  : 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
              }
            >
              <AnimatePresence mode="popLayout">
                {displayedWidgets.map((widget) => {
                  const WidgetComponent = WIDGET_COMPONENTS[widget.id];
                  if (!WidgetComponent) return null;

                  const spanClass =
                    !isStaticCompare && recipe.gridColumns === 1
                      ? 'col-span-1'
                      : COL_SPAN_CLASSES[widget.colSpan] || 'lg:col-span-6';

                  const isUrgentCard =
                    isAlertMood &&
                    (widget.id === 'failed_txns' ||
                      widget.id === 'root_cause_logs');

                  const isCardProtected =
                    hasQueuedMorph && activeLockWidgetId === widget.id;

                  const b = widget.scoreBreakdown;

                  return (
                    <motion.section
                      key={widget.id}
                      layout
                      onMouseEnter={() => {
                        if (antiThrashEnabled && !isStaticCompare) {
                          setHoveredWidgetId(widget.id);
                        }
                      }}
                      onMouseLeave={() => {
                        setHoveredWidgetId((prev) =>
                          prev === widget.id ? null : prev
                        );
                      }}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className={`${spanClass} border bg-surface flex flex-col ${
                        isCardProtected
                          ? 'border-warn ring-2 ring-warn/30'
                          : isUrgentCard
                            ? 'border-alert'
                            : widget.isPinned
                              ? 'border-navy ring-1 ring-navy/20'
                              : widget.state === 'expanded'
                                ? 'border-navy'
                                : 'border-hairline'
                      }`}
                    >
                      {/* Widget Header */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                          isCardProtected
                            ? 'border-warn/40 bg-warn/10'
                            : isUrgentCard
                              ? 'border-alert/30 bg-alert/5'
                              : widget.state === 'expanded'
                                ? 'border-navy/20 bg-surface-subtle'
                                : 'border-hairline bg-paper/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
                            {widget.category}
                          </span>
                          <span className="text-hairline">/</span>
                          <h2
                            className={`font-semibold text-navy truncate ${
                              isFocusMood ? 'text-base' : 'text-sm'
                            }`}
                          >
                            {widget.title}
                          </h2>
                          {isCardProtected && (
                            <span className="font-mono-num bg-warn px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                              Focus Locked
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {widget.behaviorHeat > 0 && !isStaticCompare && (
                            <span
                              title="Live exponentially decaying behavioral heat (45s half-life)"
                              className="inline-flex items-center gap-0.5 font-mono-num border border-ok/40 bg-ok/10 px-1.5 py-0.5 text-[10px] font-medium text-ok"
                            >
                              <Flame className="h-2.5 w-2.5" />+
                              {widget.behaviorHeat}
                            </span>
                          )}

                          <span className="font-mono-num border border-hairline bg-surface px-1.5 py-0.5 text-[10px] uppercase text-muted">
                            {isStaticCompare
                              ? 'static'
                              : `${widget.state} · ${widget.score}`}
                          </span>

                          {!isStaticCompare && (
                            <>
                              {widget.isPinned && recipe.gridColumns === 12 && (
                                <div className="hidden sm:flex items-center border border-navy bg-paper">
                                  {SPAN_OPTIONS.map((sp) => (
                                    <button
                                      key={sp}
                                      onClick={() =>
                                        handleSpanLockChange(widget.id, sp)
                                      }
                                      title={`Lock span to ${sp}/12 columns`}
                                      className={`px-1.5 py-0.5 font-mono-num text-[10px] cursor-pointer ${
                                        widget.colSpan === sp
                                          ? 'bg-navy text-white font-semibold'
                                          : 'text-navy hover:bg-surface'
                                      }`}
                                    >
                                      {sp}c
                                    </button>
                                  ))}
                                </div>
                              )}

                              <button
                                onClick={() => handleTogglePin(widget.id)}
                                title={
                                  widget.isPinned
                                    ? 'Release constraint pin'
                                    : 'Hard-pin widget to top row'
                                }
                                className={`border p-1 cursor-pointer transition-colors ${
                                  widget.isPinned
                                    ? 'border-navy bg-navy text-white'
                                    : 'border-hairline bg-surface text-muted hover:border-navy hover:text-navy'
                                }`}
                              >
                                <Pin className="h-3 w-3" />
                              </button>

                              <button
                                onClick={() => handleDismiss(widget.id)}
                                title="Dismiss widget"
                                className="border border-hairline bg-surface p-1 text-muted hover:border-alert hover:text-alert cursor-pointer transition-colors"
                              >
                                <EyeOff className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Engine X-Ray Telemetry Strip */}
                      {showXray && (
                        <div className="border-b border-navy/20 bg-navy-deep px-4 py-1.5 font-mono-num text-[10px] text-white flex flex-wrap items-center justify-between gap-2">
                          <span>
                            FORMULA: Base {b.base} + Intent {b.intentBoost} + Urgency{' '}
                            {b.urgencyBoost} + Decay {b.behaviorBoost}
                            {b.pinDelta !== 0
                              ? ` + Pin ${b.pinDelta > 0 ? `+${b.pinDelta}` : b.pinDelta}`
                              : ''}{' '}
                            = <strong>{widget.score}/100</strong>
                          </span>
                          <span className="text-white/80">
                            ROW {widget.rowIndex} · COL-{widget.colSpan}/12 ·{' '}
                            {widget.hysteresisHeld
                              ? 'HYSTERESIS-HELD'
                              : widget.constraintMode}
                          </span>
                        </div>
                      )}

                      {/* Widget Body */}
                      <div
                        className={
                          widget.state === 'compact'
                            ? 'px-4 py-3'
                            : isFocusMood
                              ? 'p-5'
                              : 'p-4'
                        }
                      >
                        <WidgetComponent
                          state={widget.state}
                          accessibleMode={isFocusMood}
                          liveState={liveState}
                          onAction={handleWidgetAction}
                        />
                      </div>

                      {/* Morph Reason Footer on Expanded Modules */}
                      {widget.state === 'expanded' && !isStaticCompare && (
                        <div className="mt-auto border-t border-hairline bg-paper/50 px-4 py-1.5 font-mono-num text-[10px] text-muted">
                          MORPH SIGNAL: {widget.reason}
                        </div>
                      )}
                    </motion.section>
                  );
                })}
              </AnimatePresence>
            </div>
          </LayoutGroup>

          {/* Live Morph Inspector Drawer */}
          {showInspector && (
            <aside className="border border-navy bg-surface">
              <div className="flex items-center justify-between border-b border-navy bg-navy px-4 py-3 text-white">
                <div>
                  <p className="font-mono-num text-[10px] uppercase tracking-widest text-white/70">
                    Live Engine Telemetry
                  </p>
                  <h3 className="text-sm font-semibold">Morph Inspector</h3>
                </div>
                <button
                  onClick={() => setShowInspector(false)}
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
                  Hovering inside any card holds reactive shifts until cursor
                  exit. Hysteresis band: ±4 pts.
                </p>
                <button
                  onClick={handleDemoFocusLock}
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
                    onClick={() => {
                      bypassLockRef.current = true;
                      setEngineWeights({ ...DEFAULT_ENGINE_WEIGHTS });
                    }}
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
                      onChange={(e) => handleWeightChange(key, e.target.value)}
                      className="w-full accent-navy cursor-pointer h-1.5 bg-hairline"
                    />
                  </div>
                ))}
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
              <div className="divide-y divide-hairline max-h-[380px] overflow-y-auto">
                {recipe.widgets.map((w) => (
                  <div
                    key={w.id}
                    className={`p-3 space-y-1.5 ${
                      w.state === 'hidden'
                        ? 'bg-paper/70 opacity-75'
                        : 'bg-surface'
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
                          onClick={() => handleRestore(w.id)}
                          className="font-mono-num text-[10px] font-semibold text-navy underline cursor-pointer"
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          onClick={() => handleTogglePin(w.id)}
                          className="font-mono-num text-[10px] font-semibold text-navy underline cursor-pointer"
                        >
                          {w.isPinned ? 'Unpin' : 'Pin'}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted leading-snug">
                      {w.reason}
                    </p>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}