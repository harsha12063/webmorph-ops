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

const WIDGET_CODES = {
  kpi_summary: 'MOD-01',
  failed_txns: 'MOD-02',
  root_cause_logs: 'MOD-03',
  gateway_health: 'MOD-04',
  impacted_merchants: 'MOD-05',
  settlement_batches: 'MOD-06',
  channel_breakdown: 'MOD-07',
  support_queue: 'MOD-08',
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
  { span: 12, label: 'FULL' },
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
      reason: 'Static fixed grid',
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

  const zScoreDisplay =
    typeof telemetry.zScore === 'number'
      ? `${telemetry.zScore >= 0 ? '+' : ''}${telemetry.zScore.toFixed(1)}σ`
      : telemetry.isAnomaly
        ? '+2.8σ'
        : '+0.4σ';

  function renderSidebarContent(isMobileDrawer = false) {
    return (
      <div className="flex flex-col h-full justify-between gap-4 p-3.5 text-[#161614]">
        <div className="space-y-4">
          {/* 01 // Plain-English Spec Plate */}
          <div className="rounded-lg border border-[#C8C3B7] bg-[#FAF9F6] p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-num inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#161614]">
                <HelpCircle className="h-3.5 w-3.5 text-[#FF4D00]" />
                01 // WHAT IS WEBMORPH
              </span>
              {isMobileDrawer && (
                <button
                  onClick={() => setMobileSidebarOpen(false)}
                  className="rounded p-1 text-[#6A675E] hover:bg-[#E8E5DF] hover:text-[#161614] cursor-pointer"
                  aria-label="Close guide sidebar"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-[#524F47]">
              A <strong>self-adapting FinTech instrument</strong>. Pick a task or trigger a bank spike—modules resize, rank, and clear clutter while locking steady under your cursor.
            </p>
          </div>

          {/* 02 // Workspace Mode Selectors */}
          <div className="space-y-1.5">
            <p className="px-1 font-mono-num text-[9.5px] font-semibold uppercase tracking-widest text-[#767267]">
              02 // WORKSPACE MODES
            </p>
            <nav className="space-y-1.5">
              {PRESET_INTENTS.map((preset) => {
                const isActive = !isStaticCompare && recipe.intentId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset.id)}
                    className={`w-full text-left rounded-lg px-2.5 py-2 cursor-pointer border transition-colors ${
                      isActive
                        ? 'border-[#161614] bg-[#161614] text-[#FAF9F6] shadow-[0_1.5px_0_#000]'
                        : 'te-key border-[#CFCAC0] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-tight">
                        {preset.label}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isActive
                            ? 'bg-[#FF4D00] shadow-[0_0_6px_#FF4D00]'
                            : 'bg-[#D2CDC2]'
                        }`}
                      />
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        isActive ? 'text-[#B8B4AA]' : 'text-[#736F65]'
                      }`}
                    >
                      {PRESET_HINTS[preset.id] || 'Dynamic priority view'}
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* 03 // Hardware Test Switches */}
          <div className="space-y-1.5">
            <p className="px-1 font-mono-num text-[9.5px] font-semibold uppercase tracking-widest text-[#767267]">
              03 // TEST SWITCHES
            </p>
            <div className="space-y-1.5">
              <button
                onClick={handleToggleLiveSpike}
                className={`te-key-orange w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                  spikeInjected || liveSpike
                    ? 'border-[#B83700] bg-[#FF4D00] text-white'
                    : 'border-[#FF4D00] bg-[#FFF4EF] text-[#C73C00] hover:bg-[#FF4D00] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5" />
                  {spikeInjected || liveSpike ? 'Clear Outage' : 'Simulate Outage'}
                </span>
                <ArrowRight className="h-3 w-3" />
              </button>

              <button
                onClick={() => {
                  setShowXray((x) => !x);
                  setMobileSidebarOpen(false);
                }}
                className={`te-key w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  showXray
                    ? 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                    : 'border-[#CFCAC0] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ScanSearch className="h-3.5 w-3.5" />
                  Score Math (X-Ray)
                </span>
                <span
                  className={`font-mono-num text-[9.5px] font-bold px-1.5 py-0.25 rounded ${
                    showXray
                      ? 'bg-[#FF4D00] text-white'
                      : 'bg-[#E8E5DF] text-[#5C584F]'
                  }`}
                >
                  {showXray ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                onClick={() => {
                  setIsStaticCompare((s) => !s);
                  setMobileSidebarOpen(false);
                }}
                className={`te-key w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  isStaticCompare
                    ? 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                    : 'border-[#CFCAC0] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Columns2 className="h-3.5 w-3.5" />
                  Compare Static UI
                </span>
                <span
                  className={`font-mono-num text-[9.5px] font-bold px-1.5 py-0.25 rounded ${
                    isStaticCompare
                      ? 'bg-[#FF4D00] text-white'
                      : 'bg-[#E8E5DF] text-[#5C584F]'
                  }`}
                >
                  {isStaticCompare ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Recessed Status Readout */}
        <div className="te-oled rounded-lg p-3 space-y-1 text-[#EAE6DC]">
          <div className="flex items-center justify-between font-mono-num text-[10px]">
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wider text-[#A09C91]">
              <Layers className="h-3 w-3 text-[#FF4D00]" />
              SOLVER STATE
            </span>
            <span className="font-bold text-[#34D399]">
              {isStaticCompare ? '8/8 FIXED' : `${recipe.visibleCount}/8 LIVE`}
            </span>
          </div>
          <p className="font-mono-num text-[10px] text-[#C6C2B8] leading-snug">
            {isStaticCompare
              ? 'STATIC: ALL 8 MODULES LOCKED EQUAL.'
              : isAlertMood
                ? 'OUTAGE: UPI QUEUE + LOGS PROMOTED.'
                : `${recipe.intentLabel.toUpperCase()} · ${recipe.hiddenCount} TUCKED.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen te-chassis-dots text-[#161614] flex flex-col">
      {/* Hardware Deck Header */}
      <header className="sticky top-0 z-30 border-b border-[#C2BDB1] bg-[#E2DFD8]/95 backdrop-blur-sm">
        {isAlertMood && <div className="h-1.5 w-full te-hazard-stripe" />}

        <div className="w-full mx-auto px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {/* Sidebar Toggle */}
            <button
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setDesktopSidebarOpen((s) => !s);
                } else {
                  setMobileSidebarOpen((s) => !s);
                }
              }}
              title="Toggle Hardware Console Sidebar"
              className="te-key inline-flex items-center gap-1.5 rounded-lg border border-[#C6C1B5] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#8D887C] cursor-pointer"
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span className="lg:hidden">Guide</span>
            </button>

            <div className="flex items-center gap-2.5">
              <div
                className={`h-8 w-8 rounded-lg flex items-center justify-center font-mono-num text-[11px] font-bold border ${
                  isAlertMood
                    ? 'border-[#B83700] bg-[#FF4D00] text-white'
                    : 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                }`}
              >
                WM
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold tracking-tight text-[#161614]">
                    WebMorph Ops
                  </h1>
                  <span className="hidden sm:inline-block font-mono-num rounded border border-[#C6C1B5] bg-[#EFECE6] px-1.5 py-0.25 text-[9.5px] font-semibold text-[#57544C]">
                    OP-01
                  </span>
                  {(isStaticCompare || isAlertMood || isFocusMood) && (
                    <span
                      className={`font-mono-num rounded px-1.5 py-0.25 text-[9.5px] font-bold uppercase ${
                        isStaticCompare
                          ? 'bg-[#161614] text-[#FAF9F6]'
                          : isAlertMood
                            ? 'bg-[#FF4D00] text-white animate-pulse'
                            : 'bg-[#2C2A26] text-[#FAF9F6]'
                      }`}
                    >
                      {isStaticCompare
                        ? 'STATIC'
                        : isAlertMood
                          ? 'INCIDENT'
                          : 'CALM'}
                    </span>
                  )}
                </div>
                <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-[#6A665C]">
                  Adaptive FinTech Payment Instrument
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handleToggleTour}
              className={`te-key inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tourStep !== null
                  ? 'border-[#161614] bg-[#161614] text-[#34D399]'
                  : 'border-[#161614] bg-[#161614] text-[#FAF9F6] hover:bg-[#2A2926]'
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
              className={`te-key-orange inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                spikeInjected || liveSpike
                  ? 'border-[#B83700] bg-[#FF4D00] text-white'
                  : 'border-[#FF4D00] bg-[#FF4D00] text-white hover:bg-[#E64500]'
              }`}
            >
              <Zap className="h-3 w-3" />
              {spikeInjected || liveSpike ? 'Fix Outage' : 'Simulate Outage'}
            </button>

            <button
              onClick={() => setIsStaticCompare((s) => !s)}
              className={`te-key inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                isStaticCompare
                  ? 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                  : 'border-[#C6C1B5] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              {isStaticCompare ? 'Dynamic UI' : 'Compare Static'}
            </button>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`te-key inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                showInspector
                  ? 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                  : 'border-[#C6C1B5] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Engine View
            </button>

            {/* Dropdown Options Menu */}
            <div className="relative" ref={controlsMenuRef}>
              <button
                onClick={() => setControlsOpen((o) => !o)}
                className={`te-key inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  controlsOpen || activeOverridesCount > 0 || hasQueuedMorph
                    ? 'border-[#161614] bg-[#161614] text-[#FAF9F6]'
                    : 'border-[#C6C1B5] bg-[#FAF9F6] text-[#161614] hover:border-[#8D887C]'
                }`}
              >
                <span>More</span>
                {activeOverridesCount > 0 && (
                  <span className="font-mono-num text-[9px] font-bold text-[#FF4D00]">
                    ({activeOverridesCount})
                  </span>
                )}
                <ChevronDown className="h-3 w-3" />
              </button>

              {controlsOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-lg border border-[#B8B3A7] bg-[#FAF9F6] text-[#161614] shadow-md z-40 divide-y divide-[#E5E1D8] overflow-hidden">
                  <div className="p-1 space-y-0.5">
                    <button
                      onClick={() => setShowXray((x) => !x)}
                      className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11.5px] hover:bg-[#EFECE6] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ScanSearch className="h-3.5 w-3.5 text-[#5C584F]" />
                        Show Score Math (X-Ray)
                      </span>
                      <span className="font-mono-num text-[9px] font-bold text-[#161614]">
                        {showXray ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => setAntiThrashEnabled((a) => !a)}
                      className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11.5px] hover:bg-[#EFECE6] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {hasQueuedMorph ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-[#FF4D00] animate-bounce" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-[#5C584F]" />
                        )}
                        Cursor Focus Lock
                      </span>
                      <span className="font-mono-num text-[9px] font-bold text-[#161614]">
                        {antiThrashEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={handleToggleFocus}
                      className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11.5px] hover:bg-[#EFECE6] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Eye className="h-3.5 w-3.5 text-[#5C584F]" />
                        Calm Reading Mode
                      </span>
                      <span className="font-mono-num text-[9px] font-bold text-[#161614]">
                        {isFocusMood ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        bypassLockRef.current = true;
                        setIsStaticCompare(false);
                        setUrgencyMode((u) => (u === 'critical' ? 'auto' : 'critical'));
                      }}
                      className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11.5px] hover:bg-[#EFECE6] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#FF4D00]" />
                        Alert Sensitivity
                      </span>
                      <span className="font-mono-num text-[9px] font-bold text-[#161614]">
                        {urgencyMode === 'critical' ? 'HIGH' : 'AUTO'}
                      </span>
                    </button>
                  </div>

                  <div className="p-1 space-y-0.5">
                    <button
                      onClick={handleCopyShareUrl}
                      className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[11.5px] hover:bg-[#EFECE6] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {copiedUrl ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5 text-[#5C584F]" />
                        )}
                        {copiedUrl ? 'Link Copied' : 'Copy State Link'}
                      </span>
                    </button>

                    <button
                      onClick={handleResetSession}
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[11.5px] text-[#C73C00] hover:bg-[#FFF0EA] cursor-pointer"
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

        {/* Recessed Pitch-Black OLED Telemetry Display Strip */}
        <div className="border-t border-[#C6C1B5] bg-[#DAD6CE] px-4 lg:px-6 py-2">
          <div className="te-oled rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 font-mono-num text-[11px] text-[#F2EFE9]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-2 font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isAlertMood || telemetry.isAnomaly
                      ? 'bg-[#FF4D00] shadow-[0_0_8px_#FF4D00] animate-pulse'
                      : streamRunning
                        ? 'bg-[#34D399] shadow-[0_0_6px_#34D399]'
                        : 'bg-[#7A776E]'
                  }`}
                />
                <span className="text-[#9E9A8F]">HDFC_UPI</span>
                <span
                  className={
                    isAlertMood || telemetry.isAnomaly
                      ? 'text-[#FF4D00] font-bold'
                      : 'text-white font-bold'
                  }
                >
                  {telemetry.latencyMs}ms
                </span>
              </span>

              <span className="text-[#525049] hidden sm:inline">|</span>

              <span className="text-[#9E9A8F]">
                Z-SCORE{' '}
                <strong
                  className={
                    isAlertMood || telemetry.isAnomaly
                      ? 'text-[#FF4D00]'
                      : 'text-[#EAE6DC]'
                  }
                >
                  {zScoreDisplay}
                </strong>
              </span>

              <span className="text-[#525049] hidden md:inline">|</span>

              <span className="text-[#9E9A8F] hidden md:inline">
                RAIL{' '}
                <strong className="text-[#EAE6DC]">
                  {liveState.reroutedToAxis ? 'AXIS_BACKUP' : 'HDFC_PRIMARY'}
                </strong>
              </span>

              {preMorphSeconds !== null && (
                <span className="rounded bg-[#FF4D00] px-2 py-0.5 text-[10px] font-bold text-white animate-pulse">
                  AUTO-MORPH IN {preMorphSeconds}s
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[10px] text-[#9E9A8F] hidden sm:inline">
                GRID:{' '}
                <strong className="text-white">
                  {isStaticCompare ? 'STATIC 8/8' : `ADAPTIVE ${recipe.visibleCount}/8`}
                </strong>
              </span>
              <button
                onClick={() => setStreamRunning((r) => !r)}
                className="rounded border border-[#34363B] bg-[#181A1E] px-2 py-0.5 text-[10px] font-semibold text-[#EAE6DC] hover:border-[#FF4D00] hover:text-white cursor-pointer transition-colors"
              >
                {streamRunning ? '2s TICK: LIVE' : '2s TICK: PAUSED'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Guide & Navigation Drawer */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[1px]">
          <aside className="w-72 max-w-[85vw] bg-[#EFECE6] h-full shadow-xl border-r border-[#C6C1B5] overflow-y-auto">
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
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]">
          <div
            className="flex-1"
            onClick={() => setShowInspector(false)}
          />
          <div className="w-85 max-w-[92vw] bg-[#EFECE6] h-full shadow-xl border-l border-[#C6C1B5] overflow-y-auto p-3.5">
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

      {/* Main Hardware Shell */}
      <div className="flex-1 flex w-full">
        {desktopSidebarOpen && (
          <aside className="hidden lg:block w-64 shrink-0 border-r border-[#C6C1B5] bg-[#EFECE6]/95">
            <div className="sticky top-[102px] h-[calc(100vh-102px)] overflow-y-auto">
              {renderSidebarContent(false)}
            </div>
          </aside>
        )}

        {/* Workspace Canvas */}
        <main className="min-w-0 flex-1 px-4 sm:px-6 lg:px-7 py-4 flex flex-col justify-start">
          {/* Onboarding Spec Strip */}
          {showQuickGuide && !isStaticCompare && (
            <div className="mb-4 rounded-lg border border-[#C6C1B5] bg-[#FAF9F6] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF4D00] shrink-0" />
                  <h2 className="text-xs font-semibold text-[#161614]">
                    How to test WebMorph: pick task presets below or type a custom scenario.
                  </h2>
                </div>
                <p className="text-[11px] text-[#646057] leading-normal">
                  This operations console reshapes live—filtering, sizing, and packing modules around your active task and bank latency anomalies.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleQueryChange('Why are HDFC UPI payments failing?')}
                  className="te-key inline-flex items-center gap-1 rounded-lg border border-[#C6C1B5] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614] hover:bg-[#161614] hover:text-white cursor-pointer"
                >
                  Fix failing UPI
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={() => handlePresetSelect('settlements')}
                  className="te-key inline-flex items-center gap-1 rounded-lg border border-[#C6C1B5] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614] hover:bg-[#161614] hover:text-white cursor-pointer"
                >
                  Approve payouts
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={handleToggleLiveSpike}
                  className="te-key-orange inline-flex items-center gap-1 rounded-lg border border-[#FF4D00] bg-[#FF4D00] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#E64500] cursor-pointer"
                >
                  Trigger Bank Spike
                  <ArrowRight className="h-3 w-3" />
                </button>

                <button
                  onClick={() => setShowQuickGuide(false)}
                  className="rounded-md p-1 text-[#7D796F] hover:bg-[#E8E5DF] hover:text-[#161614] cursor-pointer"
                  aria-label="Dismiss guide"
                  title="Dismiss Walkthrough Helper"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Command Deck Input Bar */}
          <section className="mb-4 rounded-lg border border-[#C6C1B5] bg-[#FAF9F6] p-3.5 space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#5C584F]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="Command WebMorph (e.g., 'failing UPI transactions', 'disputed payout', 'merchant complaints')..."
                  className="w-full rounded-lg border border-[#CFCAC0] bg-[#F2EFE9] pl-8.5 pr-14 py-1.5 text-xs text-[#161614] placeholder:text-[#868176] focus:border-[#161614] focus:bg-white focus:outline-none transition-colors"
                />
                {query && (
                  <button
                    onClick={() => handleQueryChange('')}
                    className="absolute right-9 top-1/2 -translate-y-1/2 text-[#767267] hover:text-[#161614] cursor-pointer"
                    aria-label="Clear search box"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  onClick={handleVoiceIntent}
                  title={isListening ? 'Stop mic input' : 'Speak intent query'}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded border p-1 cursor-pointer transition-colors ${
                    isListening
                      ? 'border-[#B83700] bg-[#FF4D00] text-white animate-pulse'
                      : 'border-[#CFCAC0] bg-[#FAF9F6] text-[#5C584F] hover:border-[#161614] hover:text-[#161614]'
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

              <div className="text-[10.5px] text-[#646057] font-mono-num md:pl-2 shrink-0">
                {isStaticCompare ? (
                  <span>ALL 8 MODULES FIXED</span>
                ) : (
                  <span>
                    ACTIVE <strong className="text-[#161614]">{recipe.visibleCount}/8</strong> · {recipe.hiddenCount} HIDDEN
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
                      className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer border transition-colors ${
                        isActive
                          ? 'border-[#161614] bg-[#161614] text-[#FAF9F6] font-semibold'
                          : 'border-[#CFCAC0] bg-[#EFECE6] text-[#4A473F] hover:border-[#8D887C] hover:text-[#161614]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {isActive && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D00]" />
                        )}
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {lastFeedback && !isStaticCompare && (
                <div className="flex items-center gap-1 font-mono-num text-[10.5px] font-medium text-[#161614]">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-[#FF4D00]" />
                  <span>{lastFeedback}</span>
                </div>
              )}
            </div>
          </section>

          {/* Existing Telemetry / Tour / Pre-Morph Action Strip */}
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#161614] bg-[#161614] px-4 py-2.5 text-xs text-[#FAF9F6]">
              <span>
                <strong className="text-[#FF4D00] font-mono-num">STATIC MODE</strong> · Adaptive packing disabled. Compare all 8 fixed boxes, then switch back.
              </span>
              <button
                onClick={() => setIsStaticCompare(false)}
                className="rounded-md bg-[#FF4D00] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#E64500] cursor-pointer"
              >
                Restore Adaptive UI
              </button>
            </div>
          )}

          {/* Anti-Thrash Focus Lock Banner */}
          {hasQueuedMorph && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FF4D00] bg-[#FFF4EF] px-4 py-2 text-xs text-[#161614]">
              <div className="flex flex-wrap items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#FF4D00] animate-pulse" />
                <span>
                  <strong>Focus Lock Active:</strong> Layout shift queued until cursor leaves <strong>{getWidgetTitle(activeLockWidgetId)}</strong>.
                  {queuedDiffs.length > 0 && (
                    <span className="font-mono-num text-[11px] text-[#7A3516]">
                      {' '}
                      ({queuedDiffs.join(' · ')})
                    </span>
                  )}
                </span>
              </div>
              <button
                onClick={flushQueuedMorphNow}
                className="rounded-md bg-[#161614] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2C2A26] cursor-pointer"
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
            {/* Adaptive 12-Column Module Grid */}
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

                    const spanClass =
                      !isStaticCompare && recipe.gridColumns === 1
                        ? 'col-span-1'
                        : COL_SPAN_CLASSES[widget.colSpan] || 'lg:col-span-6';

                    const isPriorityCard =
                      !isStaticCompare && widget.state === 'expanded';

                    const isUrgentCard =
                      isAlertMood &&
                      (widget.id === 'failed_txns' ||
                        widget.id === 'root_cause_logs');

                    const isCardProtected =
                      hasQueuedMorph && activeLockWidgetId === widget.id;

                    const b = widget.scoreBreakdown;
                    const modCode = WIDGET_CODES[widget.id] || 'MOD';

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
                        className={`${spanClass} h-full rounded-lg border bg-[#FAF9F6] overflow-hidden flex flex-col ${
                          isCardProtected
                            ? 'border-[#FF4D00] border-t-[3px] border-t-[#FF4D00] shadow-[0_2px_0_#FF4D00]'
                            : isUrgentCard
                              ? 'border-[#FF4D00] border-t-[3px] border-t-[#FF4D00] shadow-[0_2px_0_#D8C8BF]'
                              : isPriorityCard
                                ? 'border-[#161614] border-t-[3px] border-t-[#FF4D00] shadow-[0_2px_0_#C2BDB1]'
                                : widget.isPinned
                                  ? 'border-[#161614] border-t-[3px] border-t-[#161614] shadow-[0_2px_0_#C2BDB1]'
                                  : 'border-[#C8C3B7] shadow-[0_1.5px_0_#CBC6BA]'
                        }`}
                      >
                        {/* Tactile Module Header */}
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
                            isUrgentCard || isCardProtected
                              ? 'border-[#F3D2C3] bg-[#FFF5F0]'
                              : 'border-[#E2DED5] bg-[#F2EFE9]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                isUrgentCard || isPriorityCard || isCardProtected
                                  ? 'bg-[#FF4D00]'
                                  : 'bg-[#161614]'
                              }`}
                            />
                            <span className="font-mono-num text-[9.5px] font-semibold text-[#7A766C] hidden sm:inline">
                              {modCode}
                            </span>
                            <h2
                              className={`font-semibold text-[#161614] truncate ${
                                isFocusMood ? 'text-base' : 'text-[12.5px]'
                              }`}
                            >
                              {widget.title}
                            </h2>

                            {isPriorityCard && (
                              <span className="font-mono-num rounded bg-[#FF4D00] px-1.5 py-0.25 text-[9px] font-bold uppercase tracking-wider text-white">
                                PRIORITY
                              </span>
                            )}

                            {!isStaticCompare && widget.reason && (
                              <span className="hidden sm:inline-block font-mono-num rounded border border-[#D4CFC4] bg-[#FAF9F6] px-1.5 py-0.25 text-[9px] font-medium text-[#5C584F]">
                                {widget.reason}
                              </span>
                            )}

                            {isCardProtected && (
                              <span className="font-mono-num rounded bg-[#161614] px-1.5 py-0.25 text-[8.5px] font-bold uppercase text-[#FF4D00]">
                                LOCKED
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {widget.behaviorHeat > 0 && !isStaticCompare && (
                              <span
                                title="Recent interaction weighting applied"
                                className="font-mono-num rounded border border-[#161614] bg-[#161614] px-1.5 py-0.25 text-[9px] font-semibold text-[#FAF9F6] flex items-center gap-1"
                              >
                                <span className="h-1.5 w-1.5 bg-[#FF4D00] rounded-full inline-block" />
                                ACTIVE FOCUS
                              </span>
                            )}

                            {!isStaticCompare && (
                              <>
                                {widget.isPinned && recipe.gridColumns === 12 && (
                                  <div className="hidden sm:flex items-center rounded border border-[#C6C1B5] bg-[#FAF9F6] overflow-hidden">
                                    {SPAN_CHOICES.map(({ span, label }) => (
                                      <button
                                        key={span}
                                        onClick={() =>
                                          handleSpanLockChange(widget.id, span)
                                        }
                                        title={`Set Width (${span}/12 Column)`}
                                        className={`font-mono-num px-1.5 py-0.5 text-[9px] font-semibold cursor-pointer transition-colors ${
                                          widget.colSpan === span
                                            ? 'bg-[#161614] text-white'
                                            : 'text-[#646057] hover:bg-[#EFECE6]'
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
                                  className={`rounded border p-1 cursor-pointer transition-colors ${
                                    widget.isPinned
                                      ? 'border-[#161614] bg-[#161614] text-[#FF4D00]'
                                      : 'border-[#CFCAC0] bg-[#FAF9F6] text-[#6A665C] hover:border-[#161614] hover:text-[#161614]'
                                  }`}
                                >
                                  <Pin className="h-3 w-3" />
                                </button>

                                <button
                                  onClick={() => handleDismiss(widget.id)}
                                  title="Dismiss card"
                                  className="rounded border border-[#CFCAC0] bg-[#FAF9F6] p-1 text-[#6A665C] hover:border-[#FF4D00] hover:text-[#FF4D00] cursor-pointer transition-colors"
                                >
                                  <EyeOff className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Recessed OLED X-Ray Formula Bar */}
                        {showXray && (
                          <div className="border-b border-[#26282C] bg-[#0D0E10] px-4 py-1.5 font-mono-num text-[9.5px] text-[#EAE6DC] flex flex-wrap items-center justify-between gap-1">
                            <span>
                              BASE {b.base} + TASK {b.intentBoost} + OUTAGE{' '}
                              {b.urgencyBoost} + CLICK {b.behaviorBoost}
                              {b.pinDelta !== 0
                                ? ` + PIN ${b.pinDelta > 0 ? `+${b.pinDelta}` : b.pinDelta}`
                                : ''}{' '}
                              = <strong className="text-[#FF4D00]">{widget.score}/100</strong>
                            </span>
                            <span className="text-[#9E9A8F]">
                              R{widget.rowIndex} · {widget.colSpan}/12c ·{' '}
                              {widget.hysteresisHeld
                                ? 'HYSTERESIS'
                                : widget.constraintMode}
                            </span>
                          </div>
                        )}

                        {/* Module Body */}
                        <div
                          className={`flex-1 bg-white/85 ${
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

            {/* Desktop Engine Inspector */}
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