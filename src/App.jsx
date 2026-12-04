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
      'Only the 6 most relevant FinTech modules are shown—low-priority debug panels stay hidden until needed.',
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
      'Failed payments, root-cause logs, and bank failover jump to the top—and the previous layout is saved in Engine View.',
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

  // Start clean: Engine View starts closed so first-time visitors see the real dashboard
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
    urlHydration ? 'Restored shared dashboard configuration.' : ''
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
        'Bank outage confirmed — dashboard rearranged for incident recovery.'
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
      reason: 'Fixed static dashboard — no task prioritization',
    }));
  }, [isStaticCompare, recipe.widgets]);

  const isAlertMood = !isStaticCompare && recipe.themeMood === 'alert';
  const isFocusMood = !isStaticCompare && recipe.themeMood === 'accessible';

  function applyTourStep(stepIdx) {
    bypassLockRef.current = true;
    setShowQuickGuide(false);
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
      setLastFeedback('Listening... try saying "Why are HDFC UPI payments failing?"');
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        handleQueryChange(transcript);
        setLastFeedback(`Heard: "${transcript}"`);
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      setLastFeedback('Microphone unavailable — type your task instead.');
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
      `Restored "${snapshot.label}" from ${formatClockTime(snapshot.timestamp)}.`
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
    setLastFeedback('Shareable dashboard link copied to clipboard.');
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
      `Holding "${getWidgetTitle(targetId)}" steady for 4s while an outage arrives.`
    );

    if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    demoTimerRef.current = setTimeout(() => {
      setDemoLockWidgetId(null);
      setLastFeedback('Focus Lock released — queued outage layout applied.');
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
      setLastFeedback('Simulated HDFC UPI bank outage — 3s warning active.');
    } else {
      setSpikeInjected(false);
      setLiveSpike(false);
      setPreMorphSeconds(null);
      setAnomalyHeld(false);
      setTelemetry((prev) =>
        stepTelemetry(prev, { spikeActive: false, reroutedToAxis: false })
      );
      setLastFeedback('Outage cleared — back to Executive Overview.');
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
      setLastFeedback(
        `Pinned "${getWidgetTitle(widgetId)}" — surrounding cards rebalanced.`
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
      `Locked "${getWidgetTitle(widgetId)}" to ${nextSpan}/12 columns.`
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
      setLastFeedback('Retried all failed transactions.');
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
            ? 'Switched UPI traffic to Axis Backup gateway.'
            : 'Restored primary HDFC UPI gateway.'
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
      setLastFeedback(`Sent status update to ${payload}.`);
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
      setLastFeedback(`Sent recovery ETA for ${payload}.`);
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
    setLastFeedback('Dashboard reset to default.');
  }

  const totalLearnedSignals =
    pinnedIds.length + dismissedIds.length + behaviorEvents.length;

  const activeOverridesCount =
    (showXray ? 1 : 0) +
    (urgencyMode === 'critical' ? 1 : 0) +
    (isFocusMood ? 1 : 0) +
    (!antiThrashEnabled ? 1 : 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Clean Top Navigation Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-sm transition-colors duration-300 ${
          isAlertMood
            ? 'border-red-800 bg-red-950/95 text-white'
            : 'border-slate-200 bg-white/95 text-slate-900'
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`h-8 w-8 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold ${
                isAlertMood
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-900 text-white'
              }`}
            >
              WM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">
                  WebMorph Ops
                </h1>
                {(isStaticCompare || isAlertMood || isFocusMood) && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isStaticCompare
                        ? 'bg-amber-100 text-amber-900'
                        : isAlertMood
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-900 text-white'
                    }`}
                  >
                    {isStaticCompare
                      ? 'Normal Static View'
                      : isAlertMood
                        ? 'Outage Recovery Mode'
                        : 'Calm Reading Mode'}
                  </span>
                )}
              </div>
              <p
                className={`text-[11px] ${
                  isAlertMood ? 'text-red-200' : 'text-slate-500'
                }`}
              >
                Self-adapting FinTech payment operations dashboard
              </p>
            </div>
          </div>

          {/* Plain-English Header Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleTour}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                tourStep !== null
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : isAlertMood
                    ? 'bg-white text-red-950 hover:bg-red-50'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {tourStep !== null ? (
                <>
                  <Square className="h-3 w-3" />
                  Stop Demo
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" />
                  Watch Demo
                </>
              )}
            </button>

            <button
              onClick={handleToggleLiveSpike}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                spikeInjected || liveSpike
                  ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              {spikeInjected || liveSpike
                ? 'Resolve Outage'
                : 'Simulate Outage'}
            </button>

            <button
              onClick={() => setIsStaticCompare((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isStaticCompare
                  ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {isStaticCompare ? 'Back to Adaptive' : 'Compare Static UI'}
            </button>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showInspector
                  ? isAlertMood
                    ? 'border-white bg-white text-red-950'
                    : 'border-slate-900 bg-slate-100 text-slate-950'
                  : isAlertMood
                    ? 'border-red-700 bg-red-900 text-white hover:bg-red-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Engine View
            </button>

            {/* Secondary Options Dropdown */}
            <div className="relative" ref={controlsMenuRef}>
              <button
                onClick={() => setControlsOpen((o) => !o)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  controlsOpen || activeOverridesCount > 0 || hasQueuedMorph
                    ? isAlertMood
                      ? 'border-white bg-white text-red-950'
                      : 'border-slate-900 bg-slate-100 text-slate-950'
                    : isAlertMood
                      ? 'border-red-700 bg-red-900 text-white hover:bg-red-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400'
                }`}
              >
                <span>More</span>
                {activeOverridesCount > 0 && (
                  <span className="font-mono-num text-[10px] font-bold">
                    ({activeOverridesCount})
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {controlsOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white text-slate-800 shadow-lg z-40 divide-y divide-slate-100 overflow-hidden">
                  <div className="p-1.5 space-y-0.5">
                    <button
                      onClick={() => setShowXray((x) => !x)}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ScanSearch className="h-3.5 w-3.5 text-slate-500" />
                        Show Score Math (X-Ray)
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-slate-900">
                        {showXray ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={() => setAntiThrashEnabled((a) => !a)}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {hasQueuedMorph ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        Cursor Focus Lock
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-slate-900">
                        {antiThrashEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      onClick={handleToggleFocus}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        Calm Reading Mode
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-slate-900">
                        {isFocusMood ? 'ON' : 'OFF'}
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
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                        Alert Sensitivity
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-slate-900">
                        {urgencyMode === 'critical' ? 'HIGH' : 'AUTO'}
                      </span>
                    </button>
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    <button
                      onClick={handleCopyShareUrl}
                      className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {copiedUrl ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        {copiedUrl ? 'Link Copied' : 'Copy Shareable Link'}
                      </span>
                    </button>

                    <button
                      onClick={handleResetSession}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Everything
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Outage Alert Ribbon */}
        {isAlertMood && (
          <div className="border-t border-red-800 bg-red-600 px-4 sm:px-6 py-1.5 text-xs text-white">
            <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Active Outage:</strong> HDFC UPI latency hit{' '}
                <strong className="font-mono-num">{telemetry.latencyMs} ms</strong>{' '}
                — dashboard automatically prioritized failed payments and failover controls.
              </span>
              <span className="font-semibold">
                {liveState.reroutedToAxis
                  ? 'Rerouted to Axis Backup'
                  : 'Failover Ready Below'}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-5">
        {/* Friendly First-Visitor Onboarding Strip (Dismissible) */}
        {showQuickGuide && !isStaticCompare && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-slate-900" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Not sure what to click? Try how this dashboard adapts to your
                  goal:
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Type what you need below or pick a scenario—cards resize,
                reorder, and hide clutter automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  handleQueryChange('Why are HDFC UPI payments failing?')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
              >
                1. Fix failing UPI payments
                <ArrowRight className="h-3 w-3" />
              </button>

              <button
                onClick={() => handlePresetSelect('settlements')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
              >
                2. Approve bank payouts
                <ArrowRight className="h-3 w-3" />
              </button>

              <button
                onClick={handleToggleLiveSpike}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:border-red-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
              >
                3. Trigger live bank outage
                <ArrowRight className="h-3 w-3" />
              </button>

              <button
                onClick={() => setShowQuickGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Dismiss guide"
                title="Hide this bar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Task Search & Workspace Tabs */}
        <section className="mb-4 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1 flex items-center">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="What do you want to do? (e.g., 'why are UPI payments failing?', 'check payouts', 'merchant complaints')"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-10 pr-20 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none transition-colors"
              />
              {query && (
                <button
                  onClick={() => handleQueryChange('')}
                  className="absolute right-11 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={handleVoiceIntent}
                title={
                  isListening
                    ? 'Stop voice input'
                    : 'Speak your task (Chrome / Edge)'
                }
                className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-md border p-1.5 cursor-pointer transition-colors ${
                  isListening
                    ? 'border-red-500 bg-red-600 text-white animate-pulse'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-400 hover:text-slate-900'
                }`}
                aria-label="Speak your task"
              >
                {isListening ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="text-xs text-slate-500 shrink-0">
              {isStaticCompare ? (
                <span>
                  Showing <strong className="text-amber-700">all 8</strong>{' '}
                  unfiltered cards
                </span>
              ) : (
                <span>
                  Showing{' '}
                  <strong className="text-slate-900">
                    {recipe.visibleCount} of 8
                  </strong>{' '}
                  cards ({recipe.hiddenCount} tucked away)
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
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {lastFeedback && !isStaticCompare && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{lastFeedback}</span>
              </div>
            )}
          </div>
        </section>

        {/* Live Gateway Status + 3s Pre-Morph Warning + Demo Banner */}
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
            setLastFeedback('Switched to Outage Recovery layout.');
          }}
          onHoldLayout={() => {
            setPreMorphSeconds(null);
            setAnomalyHeld(true);
            setLastFeedback('Kept your current layout — auto-switch paused.');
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

        {/* Static Comparison Notice */}
        {isStaticCompare && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <span>
              <strong>Static Dashboard Comparison:</strong> Every widget is
              shown at the exact same size with zero filtering—just like a
              traditional ops portal.
            </span>
            <button
              onClick={() => setIsStaticCompare(false)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Switch Back to Adaptive UI
            </button>
          </div>
        )}

        {/* Cursor Focus Lock Banner */}
        {hasQueuedMorph && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Layout paused while you work:</strong> Holding shifts
                until your cursor leaves{' '}
                <strong>{getWidgetTitle(activeLockWidgetId)}</strong>.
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
              className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Apply Update Now
            </button>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-5 items-start ${
            showInspector ? 'xl:grid-cols-[1fr_340px]' : ''
          }`}
        >
          {/* Adaptive Card Grid */}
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
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className={`${spanClass} h-full rounded-xl border bg-white shadow-xs overflow-hidden flex flex-col ${
                        isCardProtected
                          ? 'border-amber-400 ring-2 ring-amber-200'
                          : isUrgentCard
                            ? 'border-red-300 ring-1 ring-red-100'
                            : widget.isPinned
                              ? 'border-slate-900'
                              : 'border-slate-200'
                      }`}
                    >
                      {/* Clean Card Header */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
                          isCardProtected
                            ? 'border-amber-200 bg-amber-50/70'
                            : isUrgentCard
                              ? 'border-red-100 bg-red-50/50'
                              : 'border-slate-100 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <h2
                            className={`font-semibold text-slate-900 truncate ${
                              isFocusMood ? 'text-base' : 'text-sm'
                            }`}
                          >
                            {widget.title}
                          </h2>

                          {!isStaticCompare && widget.state === 'expanded' && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                isUrgentCard
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-900 text-white'
                              }`}
                            >
                              Top Priority
                            </span>
                          )}

                          {isCardProtected && (
                            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                              Held Steady
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {widget.behaviorHeat > 0 && !isStaticCompare && (
                            <span
                              title="Boosted automatically by your recent clicks"
                              className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                            >
                              Active Focus
                            </span>
                          )}

                          {!isStaticCompare && (
                            <>
                              {widget.isPinned && recipe.gridColumns === 12 && (
                                <div className="hidden sm:flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                                  {SPAN_CHOICES.map(({ span, label }) => (
                                    <button
                                      key={span}
                                      onClick={() =>
                                        handleSpanLockChange(widget.id, span)
                                      }
                                      title={`Lock card width (${span} of 12 columns)`}
                                      className={`px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                                        widget.colSpan === span
                                          ? 'bg-slate-900 text-white'
                                          : 'text-slate-600 hover:bg-slate-100'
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
                                    ? 'Unpin from top'
                                    : 'Pin card to top'
                                }
                                className={`rounded-lg border p-1.5 cursor-pointer transition-colors ${
                                  widget.isPinned
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 bg-white text-slate-400 hover:border-slate-400 hover:text-slate-800'
                                }`}
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>

                              <button
                                onClick={() => handleDismiss(widget.id)}
                                title="Hide this card"
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-red-300 hover:text-red-600 cursor-pointer transition-colors"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Optional Engine X-Ray Math Strip (Only when toggled on) */}
                      {showXray && (
                        <div className="border-b border-slate-800 bg-slate-900 px-4 py-1.5 font-mono-num text-[10px] text-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Score: Base {b.base} + Task {b.intentBoost} + Urgency{' '}
                            {b.urgencyBoost} + Clicks {b.behaviorBoost}
                            {b.pinDelta !== 0
                              ? ` + Pin ${b.pinDelta > 0 ? `+${b.pinDelta}` : b.pinDelta}`
                              : ''}{' '}
                            = <strong>{widget.score}/100</strong>
                          </span>
                          <span className="text-slate-400">
                            Row {widget.rowIndex} · {widget.colSpan}/12 cols ·{' '}
                            {widget.hysteresisHeld
                              ? 'Hysteresis Held'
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

          {/* Engine View Drawer (Closed by Default) */}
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