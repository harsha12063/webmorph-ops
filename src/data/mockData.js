export const kpiSummary = {
  dailyVolume: '₹4.82 Cr',
  volumeDelta: '+12.4%',
  successRate: '94.2%',
  successDelta: '-4.1% (Alert)',
  failedCount: 28,
  stuckAmount: '₹14.65 L',
  activeMerchants: 1420,
  avgLatencyMs: 412,
  pendingSettlements: '₹1.18 Cr',
};

export const failedTransactions = [
  {
    id: 'TXN-90841',
    time: '14:22:09',
    merchant: 'Deccan Electronics',
    customer: 'ananya.r@okhdfcbank',
    method: 'UPI Intent',
    gateway: 'HDFC Nodal Switch',
    amount: 84500,
    amountDisplay: '₹84,500',
    errorCode: 'ERR_GW_504',
    reason: 'Upstream bank gateway timeout (>12s)',
    status: 'failed',
  },
  {
    id: 'TXN-90838',
    time: '14:19:44',
    merchant: 'BlinkMart Hyd',
    customer: 'rohit.k@okhdfcbank',
    method: 'UPI Collect',
    gateway: 'HDFC Nodal Switch',
    amount: 12400,
    amountDisplay: '₹12,400',
    errorCode: 'ERR_GW_504',
    reason: 'Upstream bank gateway timeout (>12s)',
    status: 'failed',
  },
  {
    id: 'TXN-90832',
    time: '14:17:12',
    merchant: 'Kaveri Travels',
    customer: 'meera.v@ybl',
    method: 'UPI Intent',
    gateway: 'HDFC Nodal Switch',
    amount: 46200,
    amountDisplay: '₹46,200',
    errorCode: 'ERR_GW_504',
    reason: 'Upstream bank gateway timeout (>12s)',
    status: 'failed',
  },
  {
    id: 'TXN-90827',
    time: '14:15:03',
    merchant: 'ChaiPoint Express',
    customer: 'Card •••• 4912',
    method: 'RuPay Credit',
    gateway: 'ICICI Card Rail',
    amount: 6850,
    amountDisplay: '₹6,850',
    errorCode: 'ERR_3DS_DROP',
    reason: 'ACS authentication dropped mid-handshake',
    status: 'failed',
  },
  {
    id: 'TXN-90819',
    time: '14:12:51',
    merchant: 'Deccan Electronics',
    customer: 'suresh.m@okhdfcbank',
    method: 'UPI Intent',
    gateway: 'HDFC Nodal Switch',
    amount: 118000,
    amountDisplay: '₹1,18,000',
    errorCode: 'ERR_GW_504',
    reason: 'Upstream bank gateway timeout (>12s)',
    status: 'failed',
  },
];

export const rootCauseLogs = [
  {
    timestamp: '14:21:58',
    level: 'CRITICAL',
    service: 'upi-router-ap-south-1',
    message: 'HDFC Nodal Switch p99 latency breached 12,400ms threshold (86% packet timeout).',
  },
  {
    timestamp: '14:16:10',
    level: 'ERROR',
    service: 'retry-daemon',
    message: 'Circuit breaker open on Primary UPI Pool (HDFC-01). Backup pool Axis-UPI-02 is idle and healthy.',
  },
  {
    timestamp: '14:12:34',
    level: 'WARN',
    service: 'gateway-edge',
    message: 'Elevated 504 responses detected immediately after routing rule v4.18 rollout.',
  },
  {
    timestamp: '14:04:15',
    level: 'INFO',
    service: 'card-rail-icici',
    message: '3DS OTP latency normalized to 680ms across Visa/RuPay bins.',
  },
];

export const relatedEvents = [
  {
    time: '14:11 IST',
    type: 'DEPLOYMENT',
    title: 'Routing Config v4.18 pushed to production',
    detail: 'Shifted 75% of UPI Intent traffic to HDFC Nodal Switch.',
    severity: 'high',
  },
  {
    time: '14:05 IST',
    type: 'BANK NOTICE',
    title: 'NPCI Advisory: Intermittent load on HDFC UPI',
    detail: 'Recommended temporary traffic reroute to secondary PSP.',
    severity: 'high',
  },
  {
    time: '12:30 IST',
    type: 'SETTLEMENT',
    title: 'Midday NEFT Batch #42 cleared',
    detail: '₹2.14 Cr disbursed across 610 merchants with zero rejects.',
    severity: 'normal',
  },
];

export const impactedMerchants = [
  { name: 'Deccan Electronics', city: 'Vijayawada', failedTxns: 11, stuck: '₹6.40 L', tier: 'Enterprise' },
  { name: 'BlinkMart Hyd', city: 'Hyderabad', failedTxns: 8, stuck: '₹3.15 L', tier: 'Enterprise' },
  { name: 'Kaveri Travels', city: 'Bengaluru', failedTxns: 5, stuck: '₹2.90 L', tier: 'Growth' },
  { name: 'ChaiPoint Express', city: 'Chennai', failedTxns: 4, stuck: '₹2.20 L', tier: 'Growth' },
];

export const gatewayHealth = [
  { name: 'HDFC Nodal UPI', uptime: '61.4%', latency: '11,800 ms', status: 'degraded' },
  { name: 'Axis Backup UPI', uptime: '99.9%', latency: '210 ms', status: 'healthy' },
  { name: 'ICICI Card Rail', uptime: '98.7%', latency: '540 ms', status: 'healthy' },
  { name: 'SBI NetBanking', uptime: '99.4%', latency: '390 ms', status: 'healthy' },
];

export const settlementBatches = [
  { batchId: 'STL-2026-1129-A', rail: 'NEFT', merchants: 412, amount: '₹64.20 L', status: 'Ready for Payout' },
  { batchId: 'STL-2026-1129-B', rail: 'IMPS', merchants: 185, amount: '₹38.50 L', status: 'In Review' },
  { batchId: 'STL-2026-1129-C', rail: 'RTGS', merchants: 14, amount: '₹15.30 L', status: 'Scheduled 17:00' },
];

export const channelBreakdown = [
  { channel: 'UPI Intent & Collect', share: 68, volume: '₹3.28 Cr' },
  { channel: 'Credit / Debit Cards', share: 21, volume: '₹1.01 Cr' },
  { channel: 'NetBanking & Wallets', share: 11, volume: '₹53.00 L' },
];

export const supportQueue = [
  { ticket: 'SUP-409', merchant: 'Deccan Electronics', subject: 'Customers seeing payment pending on UPI', priority: 'Urgent', wait: '4m' },
  { ticket: 'SUP-408', merchant: 'BlinkMart Hyd', subject: 'Checkout failures spiking since 2:15 PM', priority: 'Urgent', wait: '7m' },
  { ticket: 'SUP-402', merchant: 'Surya Pharma', subject: 'Requesting GST invoice for October fees', priority: 'Low', wait: '2h' },
];
+
