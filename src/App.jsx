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
  CheckCircle2,
  Columns2,
  Zap,
  ScanSearch,
  ShieldCheck,
  ShieldAlert,
  Share2,
  Check,
  Play,
  Square,
  Mic,
  MicOff,
  ChevronDown,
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
  createInitialTelemetry,
  stepTelemetry,
  encodeWarRoomUrl,
  decodeWarRoomUrl,
} from './engine/telemetryStream';
import { TelemetryBar } from './components/TelemetryBar';
import { MorphInspector } from './components/MorphInspector';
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

const INITIAL_LIVE_STATE = {
  reroutedToAxis: false,
  retriedIds: [],
  notifiedMerchants: [],
  approvedBatches: [],
  escalatedTickets: [],
};

const TOUR_STEPS = [
  {
    title: '1/5 · Executive Baseline',
    detail:
      '8 FinTech modules ranked into a balanced 12-column grid with live HDFC UPI telemetry.',
  },
  {
    title: '2/5 · Engine X-Ray',
    detail:
      'Live score equation (Base + Intent + Urgency + Decay) and solver row placement shown inline.',
  },
  {
    title: '3/5 · Z-Score Pre-Morph',
    detail:
      'Latency breached +2.5σ — a 3s consent countdown lets operators confirm or hold before morphing.',
  },
  {
    title: '4/5 · Incident Triage & History',
    detail:
      'Workspace reconfigured for triage and saved an immutable snapshot with rollback in the Inspector.',
  },
  {
    title: '5/5 · Static Comparison',
    detail:
      'Fixed 8-module legacy grid with zero pruning or hierarchy—switch back to Adaptive UI anytime.',
  },
];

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

function computeLayoutDiffs(prevRecipe, nextRecipe) {
  if (!prevRecipe || !nextRecipe) return [];
  const prevMap = Object.fromEntries(prevRecipe.widgets.map((w) => [w.id, w]));
  const diffs = [];
  for (const nextW of nextRecipe.widgets) {
    const prevW = prevMap[nextW.id];
    if (!prevW) continue;
    if (prevW.state !== nextW.state || prevW.colSpan !== nextW.colSpan) {
      const shortName = nextW.title.split(' ')[0];
      diffs.push(
        `${shortName}: ${prevW.state}(${prevW.colSpan}c) → ${nextW.state}(${nextW.colSpan}c)`
      );
    }
  }
  return diffs.slice(0, 3);
}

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
  const urlHydration = useMemo(() => decodeWarRoomUrl(), []);
  const savedSignals = useMemo(() => loadSavedSignals(), []);

  const [query, setQuery] = useState(urlHydration?.query ?? '');
  const [activePreset, setActivePreset] = useState(
    urlHydration?.activePreset ?? 'overview'
  );
  const [urgencyMode, setUrgencyMode] = useState(
    urlHydration?.urgencyMode ?? 'auto'
  );
  const [accessibleMode, setAccessibleMode] = useState(
    urlHydration?.accessibleMode ?? false
  );
  const [liveSpike, setLiveSpike] = useState(urlHydration?.liveSpike ?? false);
  const [isStaticCompare, setIsStaticCompare] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [showXray, setShowXray] = useState(urlHydration?.showXray ?? false);
  const [controlsOpen, setControlsOpen] = useState(false);

  const [pinnedIds, setPinnedIds] = useState(
    urlHydration ? urlHydration.pinnedIds : savedSignals.pinnedIds
  );
  const [dismissedIds, setDismissedIds] = useState(savedSignals.dismissedIds);
  const [behaviorEvents, setBehaviorEvents] = useState(
    savedSignals.behaviorEvents
  );
  const [lockedSpans, setLockedSpans] = useState(
    urlHydration ? urlHydration.lockedSpans : savedSignals.lockedSpans
  );
  const [engineWeights, setEngineWeights] = useState(
    urlHydration ? urlHydration.engineWeights : savedSignals.engineWeights
  );
  const [liveState, setLiveState] = useState(INITIAL_LIVE_STATE);
  const [lastFeedback, setLastFeedback] = useState(
    urlHydration ? 'Restored workspace state from shared URL.' : ''
  );

  // Decay clock + Anti-Thrash Focus Lock
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [antiThrashEnabled, setAntiThrashEnabled] = useState(true);
  const [hoveredWidgetId, setHoveredWidgetId] = useState(null);
  const [demoLockWidgetId, setDemoLockWidgetId] = useState(null);
  const [stableStates, setStableStates] = useState({});

  // Rolling Z-Score Telemetry Stream & 3s Pre-Morph Consent
  const [streamRunning, setStreamRunning] = useState(true);
  const [spikeInjected, setSpikeInjected] = useState(
    urlHydration?.liveSpike ?? false
  );
  const [telemetry, setTelemetry] = useState(() => createInitialTelemetry());
  const [preMorphSeconds, setPreMorphSeconds] = useState(null);
  const [anomalyHeld, setAnomalyHeld] = useState(false);

  // Time-Travel History, Shareable URL, Voice Intent & Guided Tour
  const [morphHistory, setMorphHistory] = useState([]);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [tourStep, setTourStep] = useState(null);
  const [isListening, setIsListening] = useState(false);

  const bypassLockRef = useRef(false);
  const skipHistoryRef = useRef(false);
  const demoTimerRef = useRef(null);
  const tourTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const controlsMenuRef = useRef(null);

  // Close Controls dropdown on outside click
  useEffect(() => {
    if (!controlsOpen) return undefined;
    function handleOutside(e) {
      if (controlsMenuRef.current && !controlsMenuRef.current.contains(e.target)) {
        setControlsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [controlsOpen]);

  // Live 2s FinTech telemetry ticker
  useEffect(() => {
    if (!streamRunning) return undefined;
    const interval = setInterval(() => {
      setTelemetry((prev) =>
        stepTelemetry(prev, {
          spikeActive: spikeInjected || liveSpike,
          reroutedToAxis: liveState.reroutedToAxis,
        })
      );
    }, 2000);
    return () => clearInterval(interval);
  }, [streamRunning, spikeInjected, liveSpike, liveState.reroutedToAxis]);

  // Trigger 3s Pre-Morph countdown on +2.5σ anomaly
  useEffect(() => {
    if (
      telemetry.isAnomaly &&
      !liveSpike &&
      !anomalyHeld &&
      !accessibleMode &&
      !isStaticCompare &&
      !liveState.reroutedToAxis &&
      preMorphSeconds === null
    ) {
      setPreMorphSeconds(3);
    }
  }, [
    telemetry.isAnomaly,
    liveSpike,
    anomalyHeld,
    accessibleMode,
    isStaticCompare,
    liveState.reroutedToAxis,
    preMorphSeconds,
  ]);

  // Countdown tick for Pre-Morph consent
  useEffect(() => {
    if (preMorphSeconds === null) return undefined;
    if (preMorphSeconds <= 0) {
      setPreMorphSeconds(null);
      setActivePreset('overview');
      setQuery('');
      setLiveSpike(true);
      setLastFeedback(
        `+${telemetry.zScore}σ confirmed — switched to Incident Triage.`
      );
      return undefined;
    }
    const timer = setTimeout(() => {
      setPreMorphSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [preMorphSeconds, telemetry.zScore]);

  // Exponential decay clock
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
      if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
      if (recognitionRef.current) recognitionRef.current.stop();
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

  const [committedRecipe, setCommittedRecipe] = useState(liveRecipe);
  const lastRecordedSigRef = useRef(getLayoutSignature(liveRecipe));

  const activeLockWidgetId = antiThrashEnabled
    ? demoLockWidgetId || hoveredWidgetId
    : null;

  const hasQueuedMorph =
    !isStaticCompare &&
    Boolean(activeLockWidgetId) &&
    getLayoutSignature(liveRecipe) !== getLayoutSignature(committedRecipe);

  useEffect(() => {
    const nextSig = getLayoutSignature(liveRecipe);
    const prevSig = getLayoutSignature(committedRecipe);
    const layoutChanged = nextSig !== prevSig;

    if (!activeLockWidgetId || !layoutChanged || bypassLockRef.current) {
      bypassLockRef.current = false;

      if (
        layoutChanged &&
        !skipHistoryRef.current &&
        nextSig !== lastRecordedSigRef.current
      ) {
        const diffs = computeLayoutDiffs(committedRecipe, liveRecipe);
        lastRecordedSigRef.current = nextSig;
        const snapshot = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          label: liveRecipe.intentLabel,
          diffs,
          visibleCount: liveRecipe.visibleCount,
          state: {
            query,
            activePreset,
            urgencyMode,
            accessibleMode,
            liveSpike,
            engineWeights: { ...engineWeights },
            pinnedIds: [...pinnedIds],
            dismissedIds: [...dismissedIds],
            lockedSpans: { ...lockedSpans },
          },
        };
        setMorphHistory((prev) => [snapshot, ...prev].slice(0, 8));
      } else if (skipHistoryRef.current) {
        skipHistoryRef.current = false;
        lastRecordedSigRef.current = nextSig;
      }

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
  }, [
    liveRecipe,
    committedRecipe,
    activeLockWidgetId,
    query,
    activePreset,
    urgencyMode,
    accessibleMode,
    liveSpike,
    engineWeights,
    pinnedIds,
    dismissedIds,
    lockedSpans,
  ]);

  const recipe = committedRecipe;

  const queuedDiffs = useMemo(() => {
    if (!hasQueuedMorph) return [];
    return computeLayoutDiffs(committedRecipe, liveRecipe);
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
      reason: 'Static grid — fixed order with no pruning',
    }));
  }, [isStaticCompare, recipe.widgets]);

  const isAlertMood = !isStaticCompare && recipe.themeMood === 'alert';
  const isFocusMood = !isStaticCompare && recipe.themeMood === 'accessible';

  function applyTourStep(stepIdx) {
    bypassLockRef.current = true;
    setTourStep(stepIdx);

    if (stepIdx === 0) {
      setIsStaticCompare(false);
      setShowInspector(true);
      setShowXray(false);
      setAccessibleMode(false);
      setLiveSpike(false);
      setSpikeInjected(false);
      setPreMorphSeconds(null);
      setAnomalyHeld(false);
      setQuery('');
      setActivePreset('overview');
      setEngineWeights({ ...DEFAULT_ENGINE_WEIGHTS });
    } else if (stepIdx === 1) {
      setShowXray(true);
      setEngineWeights({ intent: 1.4, urgency: 1.5, behavior: 1.2 });
    } else if (stepIdx === 2) {
      setAnomalyHeld(false);
      setSpikeInjected(true);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: true, reroutedToAxis: false })
      );
      setPreMorphSeconds(3);
    } else if (stepIdx === 3) {
      setPreMorphSeconds(null);
      setLiveSpike(true);
    } else if (stepIdx === 4) {
      setIsStaticCompare(true);
    }
  }

  useEffect(() => {
    if (tourStep === null) return undefined;
    if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
    if (tourStep < TOUR_STEPS.length - 1) {
      const delay = tourStep === 2 ? 3200 : 4200;
      tourTimerRef.current = setTimeout(() => {
        applyTourStep(tourStep + 1);
      }, delay);
    }
    return () => {
      if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
    };
  }, [tourStep]);

  function handleToggleTour() {
    if (tourStep !== null) {
      if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
      setTourStep(null);
      setIsStaticCompare(false);
      return;
    }
    applyTourStep(0);
  }

  function handleVoiceIntent() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setLastFeedback('Voice input requires Chrome or Edge.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setLastFeedback('Listening for intent...');
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        handleQueryChange(transcript);
        setLastFeedback(`Captured: "${transcript}"`);
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      setLastFeedback('Microphone unavailable — type intent directly.');
    };
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  }

  function handleRollback(snapshot) {
    bypassLockRef.current = true;
    skipHistoryRef.current = true;
    setDemoLockWidgetId(null);
    setPreMorphSeconds(null);
    setIsStaticCompare(false);

    const s = snapshot.state;
    setQuery(s.query);
    setActivePreset(s.activePreset);
    setUrgencyMode(s.urgencyMode);
    setAccessibleMode(s.accessibleMode);
    setLiveSpike(s.liveSpike);
    setSpikeInjected(s.liveSpike);
    setEngineWeights(s.engineWeights);
    setPinnedIds(s.pinnedIds);
    setDismissedIds(s.dismissedIds);
    setLockedSpans(s.lockedSpans);
    setLastFeedback(
      `Restored "${snapshot.label}" (${formatClockTime(snapshot.timestamp)}).`
    );
  }

  function handleCopyShareUrl() {
    const shareUrl = encodeWarRoomUrl({
      activePreset,
      query,
      urgencyMode,
      accessibleMode,
      liveSpike,
      showXray,
      engineWeights,
      pinnedIds,
      lockedSpans,
    });
    try {
      window.history.replaceState({}, '', shareUrl);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // Ignore clipboard permission errors
    }
    setCopiedUrl(true);
    setControlsOpen(false);
    setLastFeedback('Shareable state URL copied to clipboard.');
    setTimeout(() => setCopiedUrl(false), 2500);
  }

  function flushQueuedMorphNow() {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    setDemoLockWidgetId(null);
    bypassLockRef.current = true;
    setCommittedRecipe(liveRecipe);
    setLastFeedback('Queued morph applied.');
  }

  function handleDemoFocusLock() {
    setIsStaticCompare(false);
    setAccessibleMode(false);
    setAntiThrashEnabled(true);
    setPreMorphSeconds(null);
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
    setSpikeInjected(true);
    setLiveSpike(true);
    setLastFeedback(
      `Locked "${getWidgetTitle(targetId)}" for 4s — incoming shift queued.`
    );

    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    demoTimerRef.current = setTimeout(() => {
      setDemoLockWidgetId(null);
      setLastFeedback('Focus Lock released — queued morph applied.');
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
    setPreMorphSeconds(null);
    setIsStaticCompare(false);
    setLiveSpike(false);
    setSpikeInjected(false);
    setQuery('');
    setActivePreset(presetId);
    setAccessibleMode(presetId === 'focus');
  }

  function handleToggleFocus() {
    bypassLockRef.current = true;
    setDemoLockWidgetId(null);
    setPreMorphSeconds(null);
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

    const currentlyActive = spikeInjected || liveSpike;
    if (!currentlyActive) {
      setAnomalyHeld(false);
      setSpikeInjected(true);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: true, reroutedToAxis: false })
      );
      setPreMorphSeconds(3);
      setLastFeedback('HDFC UPI spike injected (>2.5σ) — 3s countdown active.');
    } else {
      setSpikeInjected(false);
      setLiveSpike(false);
      setPreMorphSeconds(null);
      setAnomalyHeld(false);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: false, reroutedToAxis: false })
      );
      setLastFeedback('Spike cleared — restored Executive Overview.');
    }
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
      setLastFeedback(`Pinned "${getWidgetTitle(widgetId)}" — grid rebalanced.`);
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
    setLastFeedback(`Locked ${getWidgetTitle(widgetId)} to ${nextSpan}/12 cols.`);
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
      setLastFeedback('Re-queued all failed transactions.');
    } else if (actionType === 'retry_one') {
      setLiveState((prev) => ({
        ...prev,
        retriedIds: prev.retriedIds.includes(payload)
          ? prev.retriedIds
          : [...prev.retriedIds, payload],
      }));
      setLastFeedback(`Retried ${payload}.`);
    } else if (actionType === 'toggle_reroute') {
      setLiveState((prev) => {
        const next = !prev.reroutedToAxis;
        setLastFeedback(
          next
            ? 'Rerouted UPI traffic to Axis Backup.'
            : 'Restored primary routing to HDFC Nodal Switch.'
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
      setLastFeedback(`Advisory sent to ${payload}.`);
    } else if (actionType === 'approve_batch') {
      setLiveState((prev) => ({
        ...prev,
        approvedBatches: prev.approvedBatches.includes(payload)
          ? prev.approvedBatches
          : [...prev.approvedBatches, payload],
      }));
      setLastFeedback(`Approved payout batch ${payload}.`);
    } else if (actionType === 'escalate_ticket') {
      setLiveState((prev) => ({
        ...prev,
        escalatedTickets: prev.escalatedTickets.includes(payload)
          ? prev.escalatedTickets
          : [...prev.escalatedTickets, payload],
      }));
      setLastFeedback(`Sent recovery ETA on ${payload}.`);
    }
  }

  function handleResetSession() {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
    bypassLockRef.current = true;
    skipHistoryRef.current = true;
    setControlsOpen(false);
    setTourStep(null);
    setDemoLockWidgetId(null);
    setHoveredWidgetId(null);
    setPreMorphSeconds(null);
    setAnomalyHeld(false);
    setSpikeInjected(false);
    setTelemetry(createInitialTelemetry());
    setQuery('');
    setActivePreset('overview');
    setUrgencyMode('auto');
    setAccessibleMode(false);
    setLiveSpike(false);
    setIsStaticCompare(false);
    setShowXray(false);
    setPinnedIds([]);
    setDismissedIds([]);
    setBehaviorEvents([]);
    setLockedSpans({});
    setStableStates({});
    setMorphHistory([]);
    setEngineWeights({ ...DEFAULT_ENGINE_WEIGHTS });
    setLiveState(INITIAL_LIVE_STATE);
    try {
      localStorage.removeItem(STORAGE_KEY);
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignore
    }
    setLastFeedback('Workspace reset to default.');
  }

  const totalLearnedSignals =
    pinnedIds.length + dismissedIds.length + behaviorEvents.length;

  const activeOverridesCount =
    (showXray ? 1 : 0) +
    (urgencyMode === 'critical' ? 1 : 0) +
    (isFocusMood ? 1 : 0) +
    (!antiThrashEnabled ? 1 : 0);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      {/* Minimal Royal Navy Masthead */}
      <header
        className={`border-b transition-colors duration-300 ${
          isAlertMood
            ? 'border-alert bg-navy-deep text-white'
            : 'border-navy bg-navy text-white'
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-8 w-8 border flex items-center justify-center font-mono-num text-xs font-bold ${
                isAlertMood
                  ? 'border-alert bg-alert text-white'
                  : 'border-white/25 bg-navy-deep text-white'
              }`}
            >
              WM
            </div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight">
                WebMorph Ops
              </h1>
              {(isStaticCompare || isAlertMood || isFocusMood) && (
                <span
                  className={`font-mono-num px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                    isStaticCompare
                      ? 'bg-warn text-white'
                      : isAlertMood
                        ? 'bg-alert text-white'
                        : 'bg-white text-navy'
                  }`}
                >
                  {isStaticCompare
                    ? 'Static View'
                    : isAlertMood
                      ? 'Incident Mode'
                      : 'Focus Mode'}
                </span>
              )}
            </div>
          </div>

          {/* 4 Primary Controls + Compact Controls Menu */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleTour}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                tourStep !== null
                  ? 'border-ok bg-ok text-white'
                  : 'border-white/30 bg-navy-deep text-white hover:border-white'
              }`}
            >
              {tourStep !== null ? (
                <>
                  <Square className="h-3 w-3" />
                  Stop Tour
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" />
                  Guided Tour
                </>
              )}
            </button>

            <button
              onClick={handleToggleLiveSpike}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                spikeInjected || liveSpike
                  ? 'border-alert bg-alert text-white'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              {spikeInjected || liveSpike ? 'Resolve Spike' : 'Simulate Spike'}
            </button>

            <button
              onClick={() => setIsStaticCompare((s) => !s)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isStaticCompare
                  ? 'border-warn bg-warn text-white'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {isStaticCompare ? 'Adaptive UI' : 'Static UI'}
            </button>

            {/* Secondary Controls Dropdown */}
            <div className="relative" ref={controlsMenuRef}>
              <button
                onClick={() => setControlsOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  controlsOpen || activeOverridesCount > 0 || hasQueuedMorph
                    ? 'border-white bg-white text-navy'
                    : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
                }`}
              >
                <span>Controls</span>
                {activeOverridesCount > 0 && (
                  <span className="font-mono-num text-[10px] font-bold">
                    ({activeOverridesCount})
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {controlsOpen && (
                <div className="absolute right-0 mt-1.5 w-56 border border-navy bg-surface text-ink shadow-lg z-40 divide-y divide-hairline">
                  <div className="p-1.5 space-y-0.5">
                    <button
                      onClick={() => setShowXray((x) => !x)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs hover:bg-paper cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ScanSearch className="h-3.5 w-3.5 text-navy" />
                        Engine X-Ray
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-navy">
                        {showXray ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => setAntiThrashEnabled((a) => !a)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs hover:bg-paper cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {hasQueuedMorph ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-warn" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-navy" />
                        )}
                        Focus Lock
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-navy">
                        {antiThrashEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        bypassLockRef.current = true;
                        setIsStaticCompare(false);
                        setUrgencyMode((u) =>
                          u === 'critical' ? 'auto' : 'critical'
                        );
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs hover:bg-paper cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-navy" />
                        Urgency
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-navy">
                        {urgencyMode === 'critical' ? 'CRITICAL' : 'AUTO'}
                      </span>
                    </button>

                    <button
                      onClick={handleToggleFocus}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs hover:bg-paper cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Eye className="h-3.5 w-3.5 text-navy" />
                        Focus Mode
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-navy">
                        {isFocusMood ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    <button
                      onClick={handleCopyShareUrl}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs hover:bg-paper cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {copiedUrl ? (
                          <Check className="h-3.5 w-3.5 text-ok" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5 text-navy" />
                        )}
                        {copiedUrl ? 'URL Copied' : 'Copy Shareable URL'}
                      </span>
                    </button>

                    <button
                      onClick={handleResetSession}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-alert hover:bg-alert/5 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Workspace
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showInspector
                  ? 'border-white bg-white text-navy'
                  : 'border-white/30 bg-navy-deep text-white/90 hover:border-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Inspector
            </button>
          </div>
        </div>

        {/* Critical Incident Strip */}
        {isAlertMood && (
          <div className="border-t border-alert/60 bg-alert/95 px-4 sm:px-6 py-1.5 text-xs text-white">
            <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-2 font-mono-num">
              <span>
                {liveSpike
                  ? `HDFC Nodal UPI latency surged to ${telemetry.latencyMs} ms (+${telemetry.zScore}σ) — workspace reconfigured for triage.`
                  : 'HDFC Nodal UPI 504 timeout spike — workspace reconfigured for triage.'}
              </span>
              <span>
                {liveState.reroutedToAxis
                  ? 'ROUTING: AXIS BACKUP'
                  : 'FAILOVER READY'}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Compact Command & Preset Bar */}
      <section className="border-b border-hairline bg-surface">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1 flex items-center">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Ask or filter workspace intent (e.g., HDFC UPI failures, NEFT payouts, Deccan complaints)..."
                className="w-full border border-hairline bg-paper pl-9 pr-16 py-2 text-sm text-ink placeholder:text-muted focus:border-navy focus:bg-surface focus:outline-none"
              />
              {query && (
                <button
                  onClick={() => handleQueryChange('')}
                  className="absolute right-10 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                  aria-label="Clear intent query"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={handleVoiceIntent}
                title={
                  isListening ? 'Stop listening' : 'Voice intent (Web Speech)'
                }
                className={`absolute right-1.5 top-1/2 -translate-y-1/2 border p-1.5 cursor-pointer transition-colors ${
                  isListening
                    ? 'border-alert bg-alert text-white animate-pulse'
                    : 'border-hairline bg-surface text-muted hover:border-navy hover:text-navy'
                }`}
                aria-label="Voice intent input"
              >
                {isListening ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-3 font-mono-num text-[11px] text-muted shrink-0">
              {isStaticCompare ? (
                <span>
                  <strong className="text-warn">8</strong> static · 0 hidden
                </span>
              ) : (
                <span>
                  <strong className="text-ink">{recipe.visibleCount}</strong>{' '}
                  visible · {recipe.hiddenCount} hidden
                  {recipe.solverMeta.constraintsActive > 0 && (
                    <> · {recipe.solverMeta.constraintsActive} pinned</>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_INTENTS.map((preset) => {
                const isActive =
                  !isStaticCompare && recipe.intentId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset.id)}
                    className={`border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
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

            {lastFeedback && !isStaticCompare && (
              <div className="flex items-center gap-1.5 font-mono-num text-[11px] text-ok">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{lastFeedback}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Workspace + Inspector */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-4">
        <TelemetryBar
          telemetry={telemetry}
          streamRunning={streamRunning}
          onToggleStream={() => setStreamRunning((r) => !r)}
          reroutedToAxis={liveState.reroutedToAxis}
          preMorphSeconds={preMorphSeconds}
          onMorphNow={() => {
            bypassLockRef.current = true;
            setPreMorphSeconds(null);
            setActivePreset('overview');
            setQuery('');
            setLiveSpike(true);
            setLastFeedback(`+${telemetry.zScore}σ morph confirmed.`);
          }}
          onHoldLayout={() => {
            setPreMorphSeconds(null);
            setAnomalyHeld(true);
            setLastFeedback('Layout held — auto-morph suppressed.');
          }}
          tourStep={tourStep}
          tourSteps={TOUR_STEPS}
          onNextTourStep={() => {
            if (tourStep !== null && tourStep < TOUR_STEPS.length - 1) {
              applyTourStep(tourStep + 1);
            }
          }}
          onStopTour={handleToggleTour}
        />

        {hasQueuedMorph && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-warn bg-warn/10 px-4 py-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ShieldAlert className="h-4 w-4 shrink-0 text-warn" />
              <span className="font-mono-num font-semibold text-warn">
                Focus Lock:
              </span>
              <span className="text-ink">
                Holding shift while pointer is on{' '}
                <strong>{getWidgetTitle(activeLockWidgetId)}</strong>.
                {queuedDiffs.length > 0 && (
                  <span className="font-mono-num text-[11px] text-muted">
                    {' '}
                    ({queuedDiffs.join(' · ')})
                  </span>
                )}
              </span>
            </div>
            <button
              onClick={flushQueuedMorphNow}
              className="border border-navy bg-navy px-2.5 py-1 text-[11px] font-medium text-white hover:bg-navy-deep cursor-pointer"
            >
              Apply Now
            </button>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-5 items-start ${
            showInspector ? 'xl:grid-cols-[1fr_320px]' : ''
          }`}
        >
          {/* Adaptive Grid */}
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
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className={`${spanClass} border bg-surface flex flex-col ${
                        isCardProtected
                          ? 'border-warn ring-1 ring-warn/30'
                          : isUrgentCard
                            ? 'border-alert'
                            : widget.isPinned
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
                              : 'border-hairline bg-paper/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <h2
                            className={`font-semibold text-navy truncate ${
                              isFocusMood ? 'text-base' : 'text-sm'
                            }`}
                          >
                            {widget.title}
                          </h2>
                          <span className="font-mono-num text-[10px] text-muted hidden sm:inline">
                            {widget.category}
                          </span>
                          {isCardProtected && (
                            <span className="font-mono-num bg-warn px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                              Locked
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {widget.behaviorHeat > 0 && !isStaticCompare && (
                            <span
                              title="Exponentially decaying behavioral boost (45s half-life)"
                              className="font-mono-num border border-ok/35 bg-ok/10 px-1.5 py-0.5 text-[10px] font-medium text-ok"
                            >
                              +{widget.behaviorHeat}
                            </span>
                          )}

                          <span className="font-mono-num text-[10px] text-muted px-1">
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
                                      title={`Lock to ${sp}/12 columns`}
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
                                    ? 'Unpin widget'
                                    : 'Pin widget'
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
                                title="Hide widget"
                                className="border border-hairline bg-surface p-1 text-muted hover:border-alert hover:text-alert cursor-pointer transition-colors"
                              >
                                <EyeOff className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Engine X-Ray Strip */}
                      {showXray && (
                        <div className="border-b border-navy/20 bg-navy-deep px-4 py-1.5 font-mono-num text-[10px] text-white flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Base {b.base} + Intent {b.intentBoost} + Urgency{' '}
                            {b.urgencyBoost} + Decay {b.behaviorBoost}
                            {b.pinDelta !== 0
                              ? ` + Pin ${b.pinDelta > 0 ? `+${b.pinDelta}` : b.pinDelta}`
                              : ''}{' '}
                            = <strong>{widget.score}/100</strong>
                          </span>
                          <span className="text-white/75">
                            R{widget.rowIndex} · {widget.colSpan}/12c ·{' '}
                            {widget.hysteresisHeld
                              ? 'HYSTERESIS'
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
                    </motion.section>
                  );
                })}
              </AnimatePresence>
            </div>
          </LayoutGroup>

          {/* Inspector Drawer */}
          {showInspector && (
            <MorphInspector
              recipe={recipe}
              engineWeights={engineWeights}
              onWeightChange={handleWeightChange}
              onResetWeights={() => {
                bypassLockRef.current = true;
                setEngineWeights({ ...DEFAULT_ENGINE_WEIGHTS });
              }}
              hasQueuedMorph={hasQueuedMorph}
              activeLockWidgetId={activeLockWidgetId}
              onDemoFocusLock={handleDemoFocusLock}
              totalLearnedSignals={totalLearnedSignals}
              morphHistory={morphHistory}
              onRollback={handleRollback}
              onTogglePin={handleTogglePin}
              onRestore={handleRestore}
              onClose={() => setShowInspector(false)}
            />
          )}
        </div>
      </main>
    </div>
  );
}