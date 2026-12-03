export const WIDGET_CATALOG = [
  {
    id: 'kpi_summary',
    title: 'Executive KPIs',
    category: 'Metrics',
    keywords: ['volume', 'revenue', 'summary', 'kpi', 'rate', 'ceo', 'overview', 'stats', 'report', 'money'],
  },
  {
    id: 'failed_txns',
    title: 'Failed Transactions Queue',
    category: 'Incident',
    keywords: ['fail', 'failed', 'failing', 'upi', 'error', '504', 'timeout', 'stuck', 'broken', 'decline', 'txn', 'retry'],
  },
  {
    id: 'root_cause_logs',
    title: 'Root-Cause & Event Diagnostics',
    category: 'Engineering',
    keywords: ['why', 'log', 'logs', 'root', 'cause', 'debug', 'outage', 'deploy', 'config', 'npci', 'latency', 'trace', 'incident'],
  },
  {
    id: 'gateway_health',
    title: 'Bank Gateway & Rail Status',
    category: 'Infrastructure',
    keywords: ['gateway', 'hdfc', 'axis', 'icici', 'sbi', 'bank', 'switch', 'uptime', 'health', 'reroute', 'rail', 'status'],
  },
  {
    id: 'impacted_merchants',
    title: 'Impacted Merchants',
    category: 'Accounts',
    keywords: ['merchant', 'merchants', 'deccan', 'blinkmart', 'kaveri', 'enterprise', 'impact', 'client', 'store'],
  },
  {
    id: 'settlement_batches',
    title: 'Settlement Payout Batches',
    category: 'Finance',
    keywords: ['settlement', 'settlements', 'payout', 'payouts', 'neft', 'imps', 'rtgs', 'batch', 'disburse', 'finance'],
  },
  {
    id: 'channel_breakdown',
    title: 'Payment Channel Split',
    category: 'Analytics',
    keywords: ['channel', 'split', 'share', 'cards', 'wallet', 'netbanking', 'analytics', 'growth', 'overview', 'summary'],
  },
  {
    id: 'support_queue',
    title: 'Merchant Support Queue',
    category: 'Support',
    keywords: ['support', 'ticket', 'tickets', 'complaint', 'help', 'desk', 'urgent', 'customer', 'queue'],
  },
];

export const PRESET_INTENTS = [
  {
    id: 'overview',
    label: 'Executive Overview',
    sampleQuery: 'Show daily payment volume and business overview',
    description: 'Balanced high-level view of ₹ volume, channel mix, and payout readiness.',
  },
  {
    id: 'incident',
    label: 'UPI Incident Triage',
    sampleQuery: 'Why are HDFC UPI payments failing right now?',
    description: 'High-alert triage layout promoting failed transactions, root-cause logs, and bank rail status.',
  },
  {
    id: 'settlements',
    label: 'Payouts & Settlements',
    sampleQuery: 'Review pending NEFT and IMPS settlement batches',
    description: 'Finance-first workspace highlighting payout queues and merchant disbursements.',
  },
  {
    id: 'merchant_support',
    label: 'Merchant Support Desk',
    sampleQuery: 'Check urgent merchant complaints and affected accounts',
    description: 'Support workflow aligning live tickets alongside impacted accounts and failed txns.',
  },
  {
    id: 'focus',
    label: 'Accessible Focus Mode',
    sampleQuery: 'Simplify screen for calm high-contrast reading',
    description: 'Strips clutter down to 3 essential modules with larger typography and single-column breathing room.',
  },
];

export const DEFAULT_ENGINE_WEIGHTS = {
  intent: 1.0,
  urgency: 1.0,
  behavior: 1.0,
};

const BASE_WEIGHTS = {
  overview: {
    kpi_summary: 96,
    channel_breakdown: 84,
    gateway_health: 78,
    settlement_batches: 72,
    impacted_merchants: 62,
    failed_txns: 54,
    support_queue: 34,
    root_cause_logs: 22,
  },
  incident: {
    failed_txns: 98,
    root_cause_logs: 94,
    gateway_health: 91,
    impacted_merchants: 76,
    kpi_summary: 64,
    support_queue: 58,
    settlement_batches: 24,
    channel_breakdown: 16,
  },
  settlements: {
    settlement_batches: 98,
    kpi_summary: 86,
    impacted_merchants: 78,
    channel_breakdown: 64,
    gateway_health: 52,
    support_queue: 40,
    failed_txns: 28,
    root_cause_logs: 15,
  },
  merchant_support: {
    support_queue: 97,
    impacted_merchants: 92,
    failed_txns: 86,
    gateway_health: 68,
    kpi_summary: 54,
    root_cause_logs: 42,
    settlement_batches: 30,
    channel_breakdown: 18,
  },
  focus: {
    kpi_summary: 95,
    failed_txns: 88,
    gateway_health: 82,
    root_cause_logs: 35,
    impacted_merchants: 30,
    settlement_batches: 25,
    support_queue: 20,
    channel_breakdown: 15,
  },
};

const INTENT_KEYWORDS = {
  incident: ['fail', 'failed', 'failing', 'error', '504', 'timeout', 'outage', 'why', 'debug', 'broken', 'hdfc', 'stuck', 'upi', 'incident', 'alert', 'latency', 'log'],
  settlements: ['settlement', 'settlements', 'payout', 'payouts', 'neft', 'imps', 'rtgs', 'batch', 'disburse', 'bank transfer', 'finance'],
  merchant_support: ['support', 'ticket', 'tickets', 'complaint', 'merchant', 'merchants', 'deccan', 'blinkmart', 'customer', 'desk', 'escalat'],
  focus: ['focus', 'simple', 'simplify', 'calm', 'clean', 'accessible', 'large', 'minimal', 'distraction', 'easy', 'readable'],
  overview: ['overview', 'summary', 'executive', 'ceo', 'revenue', 'volume', 'daily', 'report', 'dashboard', 'business', 'growth'],
};

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, Math.round(num)));
}

function deriveStateFromSpan(span, defaultState) {
  if (span >= 8) return 'expanded';
  if (span === 4) return 'compact';
  return defaultState === 'expanded' && span >= 7 ? 'expanded' : 'standard';
}

export function detectIntentFromQuery(query = '') {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) {
    return { intentId: null, matchedTerms: [] };
  }

  let bestIntent = 'overview';
  let bestHits = 0;
  let bestTerms = [];

  for (const [intentId, words] of Object.entries(INTENT_KEYWORDS)) {
    const hits = words.filter((word) => cleaned.includes(word));
    if (hits.length > bestHits) {
      bestHits = hits.length;
      bestIntent = intentId;
      bestTerms = hits;
    }
  }

  return {
    intentId: bestHits > 0 ? bestIntent : 'overview',
    matchedTerms: bestTerms,
  };
}

/**
 * Constrained 12-Column Grid Solver
 * Locks hard-pinned modules first (respecting user span constraints),
 * then packs free modules into remaining row capacity with zero dead space.
 */
function solveConstrainedGrid(visibleWidgets, lockedSpans = {}) {
  const pinnedQueue = visibleWidgets
    .filter((w) => w.isPinned)
    .map((w) => {
      const preferredSpan =
        lockedSpans[w.id] ||
        (w.id === 'kpi_summary' && w.state === 'expanded'
          ? 12
          : w.state === 'expanded'
            ? 8
            : w.state === 'compact'
              ? 4
              : 6);
      return {
        ...w,
        desiredSpan: preferredSpan,
        constraintMode: 'HARD-PINNED',
      };
    });

  const freeQueue = visibleWidgets
    .filter((w) => !w.isPinned)
    .map((w) => {
      const desiredSpan =
        w.id === 'kpi_summary' && w.state === 'expanded'
          ? 12
          : w.state === 'expanded'
            ? 7
            : w.state === 'compact'
              ? 4
              : 6;
      return {
        ...w,
        desiredSpan,
        constraintMode: 'SOLVER-PACKED',
      };
    });

  const packed = [];
  let rowIndex = 1;

  while (pinnedQueue.length > 0 || freeQueue.length > 0) {
    let remainingCols = 12;
    const rowItems = [];

    // 1. Place highest-priority hard-pinned constraint that fits this row
    if (pinnedQueue.length > 0) {
      const leadPin = pinnedQueue.shift();
      const span = Math.min(12, leadPin.desiredSpan);
      rowItems.push({ ...leadPin, colSpan: span, rowIndex });
      remainingCols -= span;

      // Pack any additional pinned items that still fit cleanly in this row
      for (let i = 0; i < pinnedQueue.length && remainingCols >= 4; ) {
        if (pinnedQueue[i].desiredSpan <= remainingCols) {
          const nextPin = pinnedQueue.splice(i, 1)[0];
          rowItems.push({
            ...nextPin,
            colSpan: nextPin.desiredSpan,
            rowIndex,
          });
          remainingCols -= nextPin.desiredSpan;
        } else {
          i += 1;
        }
      }
    }

    // 2. Fill remaining row capacity using best-fit unpinned modules
    while (remainingCols >= 4 && freeQueue.length > 0) {
      // If no pinned items are on this row and only 1 free widget remains total, stretch to 12
      if (rowItems.length === 0 && freeQueue.length === 1) {
        const solo = freeQueue.shift();
        rowItems.push({ ...solo, colSpan: 12, rowIndex });
        remainingCols = 0;
        break;
      }

      // Check for 3 compact items that pack cleanly as 4 + 4 + 4
      if (
        rowItems.length === 0 &&
        freeQueue.length >= 3 &&
        freeQueue[0].desiredSpan === 4 &&
        freeQueue[1].desiredSpan === 4 &&
        freeQueue[2].desiredSpan === 4
      ) {
        for (let k = 0; k < 3; k += 1) {
          const item = freeQueue.shift();
          rowItems.push({ ...item, colSpan: 4, rowIndex });
        }
        remainingCols = 0;
        break;
      }

      // Find the highest-ranked free widget that fits within remainingCols
      let fitIdx = freeQueue.findIndex((item) => item.desiredSpan <= remainingCols);
      if (fitIdx === -1) {
        // Fallback: take next free widget and compress it to remainingCols (minimum 4)
        fitIdx = 0;
      }

      const candidate = freeQueue.splice(fitIdx, 1)[0];
      const assignedSpan = Math.min(remainingCols, candidate.desiredSpan);
      rowItems.push({ ...candidate, colSpan: assignedSpan, rowIndex });
      remainingCols -= assignedSpan;
    }

    // 3. Rebalance leftover slack (e.g., 1–3 cols) so every row sums strictly to 12 cols
    if (remainingCols > 0 && rowItems.length > 0) {
      const expandableIdx = rowItems.findLastIndex(
        (item) => item.constraintMode !== 'HARD-PINNED'
      );
      const targetIdx =
        expandableIdx !== -1 ? expandableIdx : rowItems.length - 1;
      rowItems[targetIdx].colSpan += remainingCols;
    }

    for (const item of rowItems) {
      packed.push({
        ...item,
        state:
          item.constraintMode === 'HARD-PINNED' && lockedSpans[item.id]
            ? deriveStateFromSpan(item.colSpan, item.state)
            : deriveStateFromSpan(item.colSpan, item.state),
      });
    }

    rowIndex += 1;
  }

  return {
    layout: packed,
    rowCount: rowIndex - 1,
    constraintsActive: visibleWidgets.filter((w) => w.isPinned).length,
  };
}

export function computeMorphRecipe({
  query = '',
  activePreset = 'overview',
  urgencyMode = 'auto',
  accessibleMode = false,
  liveSpike = false,
  engineWeights = DEFAULT_ENGINE_WEIGHTS,
  userSignals = {},
} = {}) {
  const {
    pinnedIds = [],
    dismissedIds = [],
    interactionCounts = {},
    lockedSpans = {},
  } = userSignals;

  const wIntent = Number(engineWeights?.intent ?? 1.0);
  const wUrgency = Number(engineWeights?.urgency ?? 1.0);
  const wBehavior = Number(engineWeights?.behavior ?? 1.0);

  const cleanedQuery = query.trim().toLowerCase();

  const detected = detectIntentFromQuery(cleanedQuery);
  const resolvedIntent = accessibleMode
    ? 'focus'
    : detected.intentId
      ? detected.intentId
      : liveSpike
        ? 'incident'
        : activePreset || 'overview';

  const presetMeta =
    PRESET_INTENTS.find((p) => p.id === resolvedIntent) || PRESET_INTENTS[0];

  const isCritical =
    !accessibleMode &&
    (liveSpike ||
      urgencyMode === 'critical' ||
      (urgencyMode === 'auto' && resolvedIntent === 'incident'));

  const themeMood =
    accessibleMode || resolvedIntent === 'focus'
      ? 'accessible'
      : isCritical
        ? 'alert'
        : 'default';

  const density =
    themeMood === 'accessible'
      ? 'spacious'
      : isCritical
        ? 'compact'
        : 'balanced';

  const gridColumns = themeMood === 'accessible' ? 1 : 12;

  const weights = BASE_WEIGHTS[resolvedIntent] || BASE_WEIGHTS.overview;
  const decisionLog = [];

  if (liveSpike && !accessibleMode && !cleanedQuery) {
    decisionLog.push(
      'AUTONOMOUS TRIGGER: HDFC Nodal UPI latency breached 2,000 ms SLA (14,200 ms) — auto-morphed to Incident Triage.'
    );
  } else if (cleanedQuery) {
    decisionLog.push(
      `Parsed intent "${presetMeta.label}" from query${
        detected.matchedTerms.length
          ? ` (signals: ${detected.matchedTerms.slice(0, 4).join(', ')})`
          : ''
      }.`
    );
  } else {
    decisionLog.push(`Active workspace preset: "${presetMeta.label}".`);
  }

  if (pinnedIds.length > 0) {
    decisionLog.push(
      `Constraint Solver: ${pinnedIds.length} pinned module${
        pinnedIds.length > 1 ? 's' : ''
      } locked; free grid rebalanced to 12 cols/row.`
    );
  }

  if (isCritical) {
    decisionLog.push('Elevated to Critical Alert mood — incident and rail telemetry prioritized.');
  } else if (themeMood === 'accessible') {
    decisionLog.push('Focus / Accessibility active — capped to 3 high-priority modules in single-column layout.');
  }

  const scoredWidgets = WIDGET_CATALOG.map((widget) => {
    const rawBase = weights[widget.id] ?? 50;
    const base = Math.round(rawBase * (0.65 + 0.35 * wIntent));
    let intentBoost = 0;
    let urgencyBoost = 0;
    let behaviorBoost = 0;
    let pinDelta = 0;
    const reasons = [];

    if (cleanedQuery) {
      const keywordHits = widget.keywords.filter((kw) => cleanedQuery.includes(kw));
      if (keywordHits.length > 0) {
        intentBoost = Math.round(Math.min(20, keywordHits.length * 10) * wIntent);
        reasons.push(`Matched "${keywordHits[0]}" (+${intentBoost})`);
      }
    }

    if (isCritical && ['failed_txns', 'root_cause_logs', 'gateway_health'].includes(widget.id)) {
      urgencyBoost = Math.round(10 * wUrgency);
      reasons.push(
        liveSpike
          ? `Live spike urgency (+${urgencyBoost})`
          : `Critical urgency (+${urgencyBoost})`
      );
    }

    const interactions = interactionCounts[widget.id] || 0;
    if (interactions > 0) {
      behaviorBoost = Math.round(Math.min(18, interactions * 4) * wBehavior);
      reasons.push(`Behavior ×${interactions} (+${behaviorBoost})`);
    }

    const isPinned = pinnedIds.includes(widget.id);
    const isDismissed = dismissedIds.includes(widget.id);

    if (isPinned) {
      pinDelta = 35;
      reasons.push('Hard-pinned constraint (+35)');
    }
    if (isDismissed) {
      pinDelta = -65;
      reasons.push('Dismissed by operator (-65)');
    }

    const rawTotal = base + intentBoost + urgencyBoost + behaviorBoost + pinDelta;
    const finalScore = clamp(rawTotal, 0, 100);

    return {
      ...widget,
      score: finalScore,
      scoreBreakdown: {
        base,
        intentBoost,
        urgencyBoost,
        behaviorBoost,
        pinDelta,
        rawTotal,
        finalScore,
      },
      isPinned,
      isDismissed,
      lockedSpan: lockedSpans[widget.id] || null,
      reason:
        reasons.length > 0
          ? reasons.join(' · ')
          : `Core relevance for ${presetMeta.label}`,
    };
  }).sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.score - a.score;
  });

  let visibleCount = 0;

  const stagedWidgets = scoredWidgets.map((widget, index) => {
    if (widget.isDismissed) {
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
        rowIndex: 0,
        constraintMode: 'DISMISSED',
        reason: 'Manually dismissed (can be restored in Inspector)',
      };
    }

    if (themeMood === 'accessible') {
      if (visibleCount < 3 || widget.isPinned) {
        visibleCount += 1;
        return {
          ...widget,
          state: visibleCount === 1 ? 'expanded' : 'standard',
          colSpan: 1,
          rowIndex: visibleCount,
          constraintMode: widget.isPinned ? 'HARD-PINNED' : 'FOCUS-STACK',
        };
      }
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
        rowIndex: 0,
        constraintMode: 'PRUNED',
        reason: 'Hidden to minimize cognitive load in Focus Mode',
      };
    }

    if (widget.score < 42 && !widget.isPinned) {
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
        rowIndex: 0,
        constraintMode: 'PRUNED',
        reason: `Below relevance threshold (${widget.score}/100) for current task`,
      };
    }

    visibleCount += 1;

    if (index === 0 || (widget.score >= 90 && visibleCount <= 2)) {
      return {
        ...widget,
        state: 'expanded',
        colSpan: 6,
      };
    }

    if (widget.score >= 65) {
      return {
        ...widget,
        state: 'standard',
        colSpan: 6,
      };
    }

    return {
      ...widget,
      state: 'compact',
      colSpan: 4,
    };
  });

  const visibleWidgets = stagedWidgets.filter((w) => w.state !== 'hidden');
  const hiddenWidgets = stagedWidgets.filter((w) => w.state === 'hidden');

  let finalVisible = visibleWidgets;
  let solverMeta = {
    constraintsActive: visibleWidgets.filter((w) => w.isPinned).length,
    rowCount: visibleWidgets.length,
    packingEfficiency: '100%',
  };

  if (gridColumns === 12) {
    const solved = solveConstrainedGrid(visibleWidgets, lockedSpans);
    finalVisible = solved.layout;
    solverMeta = {
      constraintsActive: solved.constraintsActive,
      rowCount: solved.rowCount,
      packingEfficiency: '100%',
    };
  }

  const laidOutWidgets = [...finalVisible, ...hiddenWidgets];

  decisionLog.push(
    `Solved ${finalVisible.length} active modules across ${solverMeta.rowCount} balanced rows (${hiddenWidgets.length} pruned).`
  );

  return {
    intentId: resolvedIntent,
    intentLabel: presetMeta.label,
    intentDescription: presetMeta.description,
    themeMood,
    density,
    gridColumns,
    widgets: laidOutWidgets,
    visibleCount: finalVisible.length,
    hiddenCount: hiddenWidgets.length,
    solverMeta,
    decisionLog,
  };
}