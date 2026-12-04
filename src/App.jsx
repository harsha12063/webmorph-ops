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
  Sparkles,
  ArrowRight,
  PanelLeft,
  Layers,
  HelpCircle,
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

const WIDGET_VISUALS = {
  kpi_summary: {
    topBorder: 'border-t-[3px] border-t-emerald-500',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  gateway_health: {
    topBorder: 'border-t-[3px] border-t-indigo-500',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  },
  channel_breakdown: {
    topBorder: 'border-t-[3px] border-t-indigo-400',
    dot: 'bg-indigo-400',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  },
  settlement_batches: {
    topBorder: 'border-t-[3px] border-t-teal-500',
    dot: 'bg-teal-500',
    badge: 'bg-teal-50 text-teal-700 border-teal-200/80',
  },
  impacted_merchants: {
    topBorder: 'border-t-[3px] border-t-amber-500',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
  },
  support_queue: {
    topBorder: 'border-t-[3px] border-t-amber-400',
    dot: 'bg-amber-400',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
  },
  failed_txns: {
    topBorder: 'border-t-[3px] border-t-rose-500',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
  },
  root_cause_logs: {
    topBorder: 'border-t-[3px] border-t-rose-400',
    dot: 'bg-rose-400',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
  },
};

const DEFAULT_VISUAL = {
  topBorder: 'border-t-[3px] border-t-slate-400',
  dot: 'bg-slate-400',
  badge: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PRESET_HINTS = {
  overview: 'Balanced KPIs & rail health',
  incident: 'Surfaces failed UPI & logs',
  settlements: 'Expands NEFT/IMPS payouts',
  support: 'Prioritizes merchant tickets',
  focus: 'Single-column calm reading',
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

const SPAN_CHOICES = [
  { span: 4, label: 'S' },
  { span: 6, label: 'M' },
  { span: 8, label: 'L' },
  { span: 12, label: 'Full' },
];

const INITIAL_LIVE_STATE = {
  reroutedToAxis: false,
  retriedIds: [],
  notifiedMerchants: [],
  approvedBatches: [],
  escalatedTickets: [],
};

const TOUR_STEPS = [
  {
    title: 'Step 1 of 5 · Smart Default Layout',
    detail:
      'Only the 6 most relevant modules are shown—low-priority debug panels stay hidden until needed.',
  },
  {
    title: 'Step 2 of 5 · Transparent Scoring Math',
    detail:
      'Score Math (X-Ray) shows exactly why each card earned its size and position using task, urgency, and click weights.',
  },
  {
    title: 'Step 3 of 5 · Live Outage Detection (3s Warning)',
    detail:
      'When HDFC UPI latency spikes past +2.5σ, WebMorph warns the operator for 3 seconds before changing the screen.',
  },
  {
    title: 'Step 4 of 5 · Outage Triage & One-Click Undo',
    detail:
      'Failed payments and failover jump to the top—and the previous layout is saved in Engine View.',
  },
  {
    title: 'Step 5 of 5 · Compare vs. Normal Static Dashboard',
    detail:
      'This is what a standard fixed dashboard looks like: all 8 widgets dumped in fixed order with zero prioritization.',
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

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [showQuickGuide, setShowQuickGuide] = useState(!urlHydration);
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
    urlHydration ? 'Restored shared state link.' : ''
  );

  const [nowTs, setNowTs] = useState(() => Date.now());
  const [antiThrashEnabled, setAntiThrashEnabled] = useState(true);
  const [hoveredWidgetId, setHoveredWidgetId] = useState(null);
  const [demoLockWidgetId, setDemoLockWidgetId] = useState(null);
  const [stableStates, setStableStates] = useState({});

  const [streamRunning, setStreamRunning] = useState(true);
  const [spikeInjected, setSpikeInjected] = useState(
    urlHydration?.liveSpike ?? false
  );
  const [telemetry, setTelemetry] = useState(() => createInitialTelemetry());
  const [preMorphSeconds, setPreMorphSeconds] = useState(null);
  const [anomalyHeld, setAnomalyHeld] = useState(false);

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

  useEffect(() => {
    if (preMorphSeconds === null) return undefined;
    if (preMorphSeconds <= 0) {
      setPreMorphSeconds(null);
      setActivePreset('overview');
      setQuery('');
      setLiveSpike(true);
      setLastFeedback(
        'Outage detected — view adapted for rapid recovery.'
      );
      return undefined;
    }
    const timer = setTimeout(() => {
      setPreMorphSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [preMorphSeconds]);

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
      reason: 'Standard static dashboard',
    }));
  }, [isStaticCompare, recipe.widgets]);

  const isAlertMood = !isStaticCompare && recipe.themeMood === 'alert';
  const isFocusMood = !isStaticCompare && recipe.themeMood === 'accessible';

  function applyTourStep(stepIdx) {
    bypassLockRef.current = true;
    setShowQuickGuide(false);
    setMobileSidebarOpen(false);
    setTourStep(stepIdx);

    if (stepIdx === 0) {
      setIsStaticCompare(false);
      setShowInspector(false);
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
      setShowInspector(true);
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
      setShowInspector(false);
      setShowXray(false);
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
    setMobileSidebarOpen(false);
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
      setLastFeedback('Voice input works in Chrome or Edge.');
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
      setLastFeedback('Listening... speak a task.');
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
      setLastFeedback('Microphone unavailable — type instead.');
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
      `Restored state from ${formatClockTime(snapshot.timestamp)}.`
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
    setLastFeedback('Link copied to clipboard.');
    setTimeout(() => setCopiedUrl(false), 2500);
  }

  function flushQueuedMorphNow() {
    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    setDemoLockWidgetId(null);
    bypassLockRef.current = true;
    setCommittedRecipe(liveRecipe);
    setLastFeedback('Queued layout update applied.');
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
      `Holding "${getWidgetTitle(targetId)}" steady for 4s.`
    );

    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    demoTimerRef.current = setTimeout(() => {
      setDemoLockWidgetId(null);
      setLastFeedback('Released lock.');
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
    setMobileSidebarOpen(false);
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
    setMobileSidebarOpen(false);

    const currentlyActive = spikeInjected || liveSpike;
    if (!currentlyActive) {
      setAnomalyHeld(false);
      setSpikeInjected(true);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: true, reroutedToAxis: false })
      );
      setPreMorphSeconds(3);
      setLastFeedback('Outage simulated — countdown active.');
    } else {
      setSpikeInjected(false);
      setLiveSpike(false);
      setPreMorphSeconds(null);
      setAnomalyHeld(false);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: false, reroutedToAxis: false })
      );
      setLastFeedback('Outage cleared.');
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
      setLastFeedback(`Pinned "${getWidgetTitle(widgetId)}".`);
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
    setLastFeedback(`Locked "${getWidgetTitle(widgetId)}" to ${nextSpan} columns.`);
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
      setLastFeedback('Retried failed transactions.');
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
          next ? 'Rerouted to Backup.' : 'Restored primary gateway.'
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
    setMobileSidebarOpen(false);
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
    setLastFeedback('Workspace reset.');
  }

  const totalLearnedSignals =
    pinnedIds.length + dismissedIds.length + behaviorEvents.length;

  const activeOverridesCount =
    (showXray ? 1 : 0) +
    (urgencyMode === 'critical' ? 1 : 0) +
    (isFocusMood ? 1 : 0) +
    (!antiThrashEnabled ? 1 : 0);

  function renderSidebarContent(isMobileDrawer = false) {
    return (
      <div className="flex flex-col h-full justify-between gap-4 p-4 text-slate-800">
        <div className="space-y-4">
          {/* Plain-English Product Explainer */}
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-950">
                <HelpCircle className="h-3.5 w-3.5 text-indigo-600" />
                What is WebMorph?
              </span>
              {isMobileDrawer && (
                <button
                  onClick={() => setMobileSidebarOpen(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                  aria-label="Close guide sidebar"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-[11.5px] leading-relaxed text-slate-600">
              A <strong>self-adapting FinTech dashboard</strong>. Pick a task or simulate a bank outage—cards automatically resize, rise to the top, and hide clutter while locking steady under your cursor.
            </p>
          </div>

          {/* Workspace Modes */}
          <div className="space-y-1.5">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Workspace Modes
            </p>
            <nav className="space-y-1">
              {PRESET_INTENTS.map((preset) => {
                const isActive = !isStaticCompare && recipe.intentId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset.id)}
                    className={`w-full text-left rounded-xl px-3 py-2 transition-colors cursor-pointer border ${
                      isActive
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-transparent hover:border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        isActive ? 'text-indigo-100' : 'text-slate-400'
                      }`}
                    >
                      {PRESET_HINTS[preset.id] || 'Dynamic priority view'}
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* 1-Click Live Experiments */}
          <div className="space-y-1.5">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Test Adaptive Engine
            </p>
            <div className="space-y-1.5">
              <button
                onClick={handleToggleLiveSpike}
                className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  spikeInjected || liveSpike
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-rose-200 bg-rose-50/80 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5" />
                  {spikeInjected || liveSpike ? 'Fix Bank Outage' : 'Simulate Bank Outage'}
                </span>
                <ArrowRight className="h-3 w-3" />
              </button>

              <button
                onClick={() => {
                  setShowXray((x) => !x);
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  showXray
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ScanSearch className="h-3.5 w-3.5 text-indigo-600" />
                  Show Score Math (X-Ray)
                </span>
                <span className="font-mono-num text-[10px]">
                  {showXray ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                onClick={() => {
                  setIsStaticCompare((s) => !s);
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  isStaticCompare
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Columns2 className="h-3.5 w-3.5 text-amber-600" />
                  Compare vs. Static UI
                </span>
                <span className="font-mono-num text-[10px]">
                  {isStaticCompare ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Live Engine Status */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 space-y-1 text-[11px]">
          <div className="flex items-center justify-between font-semibold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-emerald-600" />
              Active Layout State
            </span>
            <span className="font-mono-num text-[10px] font-bold text-emerald-700">
              {isStaticCompare ? '8/8' : `${recipe.visibleCount}/8`}
            </span>
          </div>
          <p className="text-[10.5px] text-slate-600 leading-snug">
            {isStaticCompare
              ? 'Static mode: all 8 widgets forced into fixed equal boxes.'
              : isAlertMood
                ? 'Outage Recovery: failed UPI & gateway logs promoted to top.'
                : `${recipe.intentLabel} · ${recipe.hiddenCount} low-priority cards tucked away.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#eef2f6] text-slate-900 flex flex-col">
      {/* Dynamic Header */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-sm transition-colors duration-300 ${
          isAlertMood
            ? 'border-red-800 bg-red-950/95 text-white shadow-xs'
            : 'border-slate-200/90 bg-white/95 text-slate-900 shadow-xs'
        }`}
      >
        <div className="w-full mx-auto px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {/* Sidebar Toggle (Desktop & Mobile) */}
            <button
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setDesktopSidebarOpen((s) => !s);
                } else {
                  setMobileSidebarOpen((s) => !s);
                }
              }}
              title="Toggle Navigation & Guide Sidebar"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isAlertMood
                  ? 'border-red-700 bg-red-900 text-white hover:bg-red-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span className="lg:hidden">Guide</span>
            </button>

            <div
              className={`h-7 w-7 rounded-lg flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow-2xs ${
                isAlertMood ? 'bg-red-600 text-white' : 'bg-indigo-600 text-white'
              }`}
            >
              WM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight">WebMorph Ops</h1>
                {(isStaticCompare || isAlertMood || isFocusMood) && (
                  <span
                    className={`rounded-full px-2 py-0.25 text-[10px] font-semibold ${
                      isStaticCompare
                        ? 'bg-amber-100 text-amber-900'
                        : isAlertMood
                          ? 'bg-red-600 text-white animate-pulse'
                          : 'bg-indigo-600 text-white'
                    }`}
                  >
                    {isStaticCompare
                      ? 'Static'
                      : isAlertMood
                        ? 'Incident View'
                        : 'Calm'}
                  </span>
                )}
              </div>
              <p className={`text-[10px] ${isAlertMood ? 'text-red-200' : 'text-slate-500'}`}>
                Self-Adapting FinTech Payment Operations Dashboard
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handleToggleTour}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                tourStep !== null
                  ? 'bg-emerald-600 text-white'
                  : isAlertMood
                    ? 'bg-white text-red-950 hover:bg-red-50'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs'
              }`}
            >
              {tourStep !== null ? (
                <>
                  <Square className="h-2.5 w-2.5" />
                  Stop Demo
                </>
              ) : (
                <>
                  <Play className="h-2.5 w-2.5" />
                  Watch Demo
                </>
              )}
            </button>

            <button
              onClick={handleToggleLiveSpike}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                spikeInjected || liveSpike
                  ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-850'
                    : 'border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100'
              }`}
            >
              <Zap className="h-3 w-3" />
              {spikeInjected || liveSpike ? 'Fix Outage' : 'Simulate Outage'}
            </button>

            <button
              onClick={() => setIsStaticCompare((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isStaticCompare
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-850'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              {isStaticCompare ? 'Dynamic UI' : 'Compare Static'}
            </button>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showInspector
                  ? isAlertMood
                    ? 'border-white bg-white text-red-950'
                    : 'border-indigo-600 bg-indigo-50 text-indigo-900'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-850'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Engine View
            </button>

            {/* Dropdown Options Menu */}
            <div className="relative" ref={controlsMenuRef}>
              <button
                onClick={() => setControlsOpen((o) => !o)}
                className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  controlsOpen || activeOverridesCount > 0 || hasQueuedMorph
                    ? isAlertMood
                      ? 'border-white bg-white text-red-950'
                      : 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : isAlertMood
                      ? 'border-red-700 bg-red-900 text-white hover:bg-red-850'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>More</span>
                {activeOverridesCount > 0 && (
                  <span className="font-mono-num text-[9px] font-bold">({activeOverridesCount})</span>
                )}
                <ChevronDown className="h-3 w-3" />
              </button>

              {controlsOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white text-slate-800 shadow-md z-40 divide-y divide-slate-100 overflow-hidden">
                  <div className="p-1 space-y-0.5 animate-in fade-in slide-in-from-top-1 duration-150">
                    <button
                      onClick={() => setShowXray((x) => !x)}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ScanSearch className="h-3.5 w-3.5 text-indigo-600" />
                        Show Score Math (X-Ray)
                      </span>
                      <span className="font-mono-num text-[9px] font-semibold text-slate-900">
                        {showXray ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => setAntiThrashEnabled((a) => !a)}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {hasQueuedMorph ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-600 animate-bounce" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        Cursor Focus Lock
                      </span>
                      <span className="font-mono-num text-[9px] font-semibold text-slate-900">
                        {antiThrashEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={handleToggleFocus}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        Calm Reading Mode
                      </span>
                      <span className="font-mono-num text-[9px] font-semibold text-slate-900">
                        {isFocusMood ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        bypassLockRef.current = true;
                        setIsStaticCompare(false);
                        setUrgencyMode((u) => (u === 'critical' ? 'auto' : 'critical'));
                      }}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        Alert Sensitivity
                      </span>
                      <span className="font-mono-num text-[9px] font-semibold text-slate-900">
                        {urgencyMode === 'critical' ? 'HIGH' : 'AUTO'}
                      </span>
                    </button>
                  </div>

                  <div className="p-1 space-y-0.5">
                    <button
                      onClick={handleCopyShareUrl}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {copiedUrl ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        {copiedUrl ? 'Link Copied' : 'Copy State Link'}
                      </span>
                    </button>

                    <button
                      onClick={handleResetSession}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11.5px] text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Workspace
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Failover Alert Ribbon */}
        {isAlertMood && (
          <div className="border-t border-red-800 bg-red-600 px-4 sm:px-6 py-1.5 text-xs text-white">
            <div className="w-full mx-auto px-2 lg:px-4 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Bank Outage:</strong> Latency spiked to <strong className="font-mono-num">{telemetry.latencyMs} ms</strong> — Failed Payment & Gateway health cards prioritized below.
              </span>
              <span className="font-semibold text-[10px]">
                {liveState.reroutedToAxis ? 'Rerouted to Axis Backup' : 'Failover Ready'}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Slide-Over Guide & Navigation Drawer */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex bg-slate-900/40 backdrop-blur-[1px]">
          <aside className="w-72 max-w-[85vw] bg-white h-full shadow-xl border-r border-slate-200 overflow-y-auto">
            {renderSidebarContent(true)}
          </aside>
          <div
            className="flex-1"
            onClick={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Mobile / Tablet Slide-Over Engine View Drawer */}
      {showInspector && (
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div
            className="flex-1"
            onClick={() => setShowInspector(false)}
          />
          <div className="w-85 max-w-[92vw] bg-slate-50 h-full shadow-xl border-l border-slate-200 overflow-y-auto p-3.5">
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
          </div>
        </div>
      )}

      {/* Main Shell: Left Navigation Sidebar + Adaptive Workspace */}
      <div className="flex-1 flex w-full">
        {desktopSidebarOpen && (
          <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/90 bg-white/95">
            <div className="sticky top-12 h-[calc(100vh-3rem)] overflow-y-auto">
              {renderSidebarContent(false)}
            </div>
          </aside>
        )}

        {/* Grid Layout Canvas */}
        <main className="min-w-0 flex-1 px-4 sm:px-6 lg:px-7 py-4 flex flex-col justify-start">
          {/* Onboarding Guide Widget */}
          {showQuickGuide && !isStaticCompare && (
            <div className="mb-4 rounded-xl border border-indigo-200/80 bg-white p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                  <h2 className="text-xs font-semibold text-slate-900">
                    How to test WebMorph: pick task presets below or type a custom scenario.
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 leading-normal">
                  This operations portal is adaptive—it filters, sizes, and packs UI widgets dynamically according to what requires immediate resolution.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleQueryChange('Why are HDFC UPI payments failing?')}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-indigo-900 hover:border-indigo-600 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
                >
                  Fix failing UPI
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={() => handlePresetSelect('settlements')}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-medium text-teal-900 hover:border-teal-600 hover:bg-teal-600 hover:text-white transition-colors cursor-pointer"
                >
                  Approve payouts
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={handleToggleLiveSpike}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:border-rose-600 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                >
                  Trigger Bank Spike
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={() => setShowQuickGuide(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  aria-label="Dismiss guide"
                  title="Dismiss Walkthrough Helper"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Input Bar Card */}
          <section className="mb-4 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-indigo-500 font-bold" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="Ask WebMorph to configure your workspace (e.g., 'failing transactions', 'disputed payout', 'complaints')..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/80 pl-8.5 pr-14 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none transition-colors"
                />
                {query && (
                  <button
                    onClick={() => handleQueryChange('')}
                    className="absolute right-9 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Clear search box"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  onClick={handleVoiceIntent}
                  title={isListening ? 'Stop mic input' : 'Speak intent query'}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md border p-1 cursor-pointer transition-colors ${
                    isListening
                      ? 'border-rose-500 bg-rose-600 text-white animate-pulse'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-indigo-400 hover:text-indigo-700'
                  }`}
                  aria-label="Toggle voice query input"
                >
                  {isListening ? (
                    <MicOff className="h-3 w-3" />
                  ) : (
                    <Mic className="h-3 w-3" />
                  )}
                </button>
              </div>

              <div className="text-[10.5px] text-slate-500 font-mono-num md:pl-2 shrink-0">
                {isStaticCompare ? (
                  <span>all 8 module tiles loaded</span>
                ) : (
                  <span>
                    showing <strong className="text-slate-800">{recipe.visibleCount} of 8</strong> cards · {recipe.hiddenCount} tucked
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_INTENTS.map((preset) => {
                  const isActive = !isStaticCompare && recipe.intentId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => handlePresetSelect(preset.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {lastFeedback && !isStaticCompare && (
                <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span>{lastFeedback}</span>
                </div>
              )}
            </div>
          </section>

          {/* Global Alert Strip */}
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
              setLastFeedback('Outage layout switch morph confirmed.');
            }}
            onHoldLayout={() => {
              setPreMorphSeconds(null);
              setAnomalyHeld(true);
              setLastFeedback('Suppressed automated layout shifts.');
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

          {/* Comparison Strip Notice */}
          {isStaticCompare && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              <span>
                <strong>Unconstrained Static Grid</strong> · Grid optimization disabled. Compare the clutter, then restore WebMorph.
              </span>
              <button
                onClick={() => setIsStaticCompare(false)}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Restore Adaptive UI
              </button>
            </div>
          )}

          {/* Anti-Thrash warning info */}
          {hasQueuedMorph && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950">
              <div className="flex flex-wrap items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600 animate-pulse" />
                <span>
                  <strong>Layout updates held:</strong> A live re-ranking wants to change sizes. Release cursor from <strong>{getWidgetTitle(activeLockWidgetId)}</strong> to apply.
                  {queuedDiffs.length > 0 && (
                    <span className="font-mono-num text-[11px] text-amber-800">
                      {' '}
                      ({queuedDiffs.join(' · ')})
                    </span>
                  )}
                </span>
              </div>
              <button
                onClick={flushQueuedMorphNow}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer transition-colors"
              >
                Apply now
              </button>
            </div>
          )}

          <div
            className={`grid grid-cols-1 gap-5 items-start flex-1 ${
              showInspector ? 'xl:grid-cols-[1fr_310px]' : ''
            }`}
          >
            {/* Main Module Layout wrapper */}
            <LayoutGroup>
              <div
                className={
                  !isStaticCompare && recipe.gridColumns === 1
                    ? 'grid grid-cols-1 gap-5 max-w-3xl mx-auto w-full'
                    : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch grid-flow-dense'
                }
              >
                <AnimatePresence mode="popLayout">
                  {displayedWidgets.map((widget) => {
                    const WidgetComponent = WIDGET_COMPONENTS[widget.id];
                    if (!WidgetComponent) return null;

                    const visual = WIDGET_VISUALS[widget.id] || DEFAULT_VISUAL;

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
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.985 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className={`${spanClass} h-full rounded-xl border bg-white shadow-sm overflow-hidden flex flex-col ${
                          isCardProtected
                            ? 'border-amber-400 border-t-[3px] border-t-amber-500 ring-1 ring-amber-200'
                            : isUrgentCard
                              ? 'border-rose-300 border-t-[3px] border-t-rose-600'
                              : widget.isPinned
                                ? `border-slate-700 ${visual.topBorder}`
                                : `border-slate-200/90 ${visual.topBorder}`
                        }`}
                      >
                        {/* Widget Container Header UI */}
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                            isCardProtected
                              ? 'border-amber-100 bg-amber-50/70'
                              : isUrgentCard
                                ? 'border-rose-100 bg-rose-50/50'
                                : 'border-slate-100 bg-slate-50/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${visual.dot}`}
                            />
                            <h2
                              className={`font-semibold text-slate-900 truncate ${
                                isFocusMood ? 'text-base' : 'text-[12.5px]'
                              }`}
                            >
                              {widget.title}
                            </h2>

                            {!isStaticCompare && widget.state === 'expanded' && (
                              <span
                                className={`rounded-full px-2 py-0.25 text-[9px] font-semibold tracking-wide ${
                                  isUrgentCard
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-indigo-600 text-white'
                                }`}
                              >
                                Priority
                              </span>
                            )}

                            {!isStaticCompare && widget.reason && (
                              <span
                                className={`hidden sm:inline-block rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium ${visual.badge}`}
                              >
                                {widget.reason}
                              </span>
                            )}

                            {isCardProtected && (
                              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[8.5px] font-semibold text-white">
                                Holding Card
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {widget.behaviorHeat > 0 && !isStaticCompare && (
                              <span
                                title="Recent interaction visual weighting applied"
                                className="rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.25 text-[9.5px] font-medium text-emerald-700 flex items-center gap-1"
                              >
                                <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full inline-block" />
                                Active Focus
                              </span>
                            )}

                            {!isStaticCompare && (
                              <>
                                {widget.isPinned && recipe.gridColumns === 12 && (
                                  <div className="hidden sm:flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
                                    {SPAN_CHOICES.map(({ span, label }) => (
                                      <button
                                        key={span}
                                        onClick={() =>
                                          handleSpanLockChange(widget.id, span)
                                        }
                                        title={`Set Width (${span}/12 Column)`}
                                        className={`px-1.5 py-0.25 text-[9.5px] font-medium cursor-pointer transition-colors ${
                                          widget.colSpan === span
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-500 hover:bg-slate-50'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    ))}
                                  </div>
                                )}

                                <button
                                  onClick={() => handleTogglePin(widget.id)}
                                  title={
                                    widget.isPinned
                                      ? 'Release Pin'
                                      : 'Pin card to top grid rows'
                                  }
                                  className={`rounded-lg border p-1 cursor-pointer transition-colors ${
                                    widget.isPinned
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-400 hover:border-indigo-400 hover:text-indigo-700'
                                  }`}
                                >
                                  <Pin className="h-3 w-3" />
                                </button>

                                <button
                                  onClick={() => handleDismiss(widget.id)}
                                  title="Dismiss card"
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-300 hover:text-rose-600 cursor-pointer transition-colors"
                                >
                                  <EyeOff className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* X-Ray Inline Header metadata overlay */}
                        {showXray && (
                          <div className="border-b border-slate-800 bg-slate-900 px-4 py-1 font-mono-num text-[9.5px] text-slate-100 flex flex-wrap items-center justify-between gap-1 shadow-inner">
                            <span>
                              Base {b.base} + Match {b.intentBoost} + Outage{' '}
                              {b.urgencyBoost} + Feed {b.behaviorBoost}
                              {b.pinDelta !== 0
                                ? ` + Lock ${b.pinDelta > 0 ? `+${b.pinDelta}` : b.pinDelta}`
                                : ''}{' '}
                              = <strong>{widget.score}/100</strong>
                            </span>
                            <span className="text-slate-400">
                              R{widget.rowIndex} · {widget.colSpan}/12c ·{' '}
                              {widget.hysteresisHeld
                                ? 'Hysteresis Locked'
                                : widget.constraintMode}
                            </span>
                          </div>
                        )}

                        {/* Sub-Card Core Injector wrapper */}
                        <div
                          className={`flex-1 ${
                            widget.state === 'compact'
                              ? 'px-4 py-3'
                              : isFocusMood
                                ? 'p-5'
                                : 'p-4'
                          }`}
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

            {/* Desktop Inspector Drawer Sidebar */}
            {showInspector && (
              <div className="hidden xl:block">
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
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}