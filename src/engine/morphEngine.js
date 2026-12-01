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

function balanceGridSpans(visibleWidgets) {
  const spanMap = {};
  let i = 0;

  while (i < visibleWidgets.length) {
    const current = visibleWidgets[i];

    if (current.id === 'kpi_summary' && current.state === 'expanded') {
      spanMap[current.id] = 12;
      i += 1;
      continue;
    }

    const remaining = visibleWidgets.length - i;

    if (remaining === 1) {
      spanMap[current.id] = 12;
      i += 1;
      continue;
    }

    if (
      remaining >= 3 &&
      visibleWidgets[i].state === 'compact' &&
      visibleWidgets[i + 1].state === 'compact' &&
      visibleWidgets[i + 2].state === 'compact'
    ) {
      spanMap[visibleWidgets[i].id] = 4;
      spanMap[visibleWidgets[i + 1].id] = 4;
      spanMap[visibleWidgets[i + 2].id] = 4;
      i += 3;
      continue;
    }

    const next = visibleWidgets[i + 1];
    if (current.state === 'expanded' && next.state !== 'expanded') {
      spanMap[current.id] = 7;
      spanMap[next.id] = 5;
    } else if (next.state === 'expanded' && current.state !== 'expanded') {
      spanMap[current.id] = 5;
      spanMap[next.id] = 7;
    } else {
      spanMap[current.id] = 6;
      spanMap[next.id] = 6;
    }
    i += 2;
  }

  return spanMap;
}

export function computeMorphRecipe({
  query = '',
  activePreset = 'overview',
  urgencyMode = 'auto',
  accessibleMode = false,
  liveSpike = false,
  userSignals = {},
} = {}) {
  const { pinnedIds = [], dismissedIds = [], interactionCounts = {} } = userSignals;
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

  if (isCritical) {
    decisionLog.push('Elevated to Critical Alert mood — incident and rail telemetry prioritized.');
  } else if (themeMood === 'accessible') {
    decisionLog.push('Focus / Accessibility active — capped to 3 high-priority modules in single-column layout.');
  }

  const scoredWidgets = WIDGET_CATALOG.map((widget) => {
    let score = weights[widget.id] ?? 50;
    const reasons = [];

    if (cleanedQuery) {
      const keywordHits = widget.keywords.filter((kw) => cleanedQuery.includes(kw));
      if (keywordHits.length > 0) {
        const boost = Math.min(20, keywordHits.length * 10);
        score += boost;
        reasons.push(`Matched "${keywordHits[0]}" (+${boost})`);
      }
    }

    if (isCritical && ['failed_txns', 'root_cause_logs', 'gateway_health'].includes(widget.id)) {
      score += 8;
      reasons.push(liveSpike ? 'Live spike telemetry boost (+8)' : 'Critical urgency boost (+8)');
    }

    const interactions = interactionCounts[widget.id] || 0;
    if (interactions > 0) {
      const freqBoost = Math.min(16, interactions * 4);
      score += freqBoost;
      reasons.push(`Frequent use ×${interactions} (+${freqBoost})`);
    }

    const isPinned = pinnedIds.includes(widget.id);
    const isDismissed = dismissedIds.includes(widget.id);

    if (isPinned) {
      score += 35;
      reasons.push('Pinned by operator (+35)');
    }
    if (isDismissed) {
      score -= 65;
      reasons.push('Dismissed by operator (-65)');
    }

    const finalScore = clamp(score, 0, 100);

    return {
      ...widget,
      score: finalScore,
      isPinned,
      isDismissed,
      reason:
        reasons.length > 0
          ? reasons.join(' · ')
          : `Core relevance for ${presetMeta.label}`,
    };
  }).sort((a, b) => b.score - a.score);

  let visibleCount = 0;

  const stagedWidgets = scoredWidgets.map((widget, index) => {
    if (widget.isDismissed) {
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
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
        };
      }
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
        reason: 'Hidden to minimize cognitive load in Focus Mode',
      };
    }

    if (widget.score < 42 && !widget.isPinned) {
      return {
        ...widget,
        state: 'hidden',
        colSpan: 0,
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
  const balancedSpans =
    gridColumns === 12 ? balanceGridSpans(visibleWidgets) : {};

  const laidOutWidgets = stagedWidgets.map((w) =>
    w.state === 'hidden'
      ? w
      : {
          ...w,
          colSpan: gridColumns === 1 ? 1 : balancedSpans[w.id] || w.colSpan,
        }
  );

  decisionLog.push(
    `Rendered ${visibleWidgets.length} active modules and pruned ${hiddenWidgets.length} low-relevance modules.`
  );

  return {
    intentId: resolvedIntent,
    intentLabel: presetMeta.label,
    intentDescription: presetMeta.description,
    themeMood,
    density,
    gridColumns,
    widgets: laidOutWidgets,
    visibleCount: visibleWidgets.length,
    hiddenCount: hiddenWidgets.length,
    decisionLog,
  };
}
