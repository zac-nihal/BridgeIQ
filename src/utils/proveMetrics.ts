import {
  CliffRiskLevel,
  CurrencyCode,
  FundingRecord,
  FundingStageStatus,
  Introduction,
  Investor,
  Organisation,
  ReadinessAssessment,
  RunwayRiskThresholds,
  RunwaySnapshot,
  Startup,
} from '../types/domain';
import { DEFAULT_READINESS_THRESHOLDS } from './readiness';

export const PROVE_REFERENCE_TODAY = '2026-11-15';

export const DEFAULT_RUNWAY_THRESHOLDS: RunwayRiskThresholds = {
  criticalMaxMonths: 3,
  warningMaxMonths: 6,
};

/**
 * Reference spot / pegged rates relative to QAR for user convenience when
 * explicitly documenting conversion metadata on a financial record.
 * Never applied silently unless both rate and conversionDate are stored on the record.
 */
export const SUGGESTED_FX_RATES_TO_QAR: Record<CurrencyCode, number> = {
  QAR: 1,
  USD: 3.64,
  AED: 0.991,
  SAR: 0.971,
  EUR: 3.92,
  GBP: 4.62,
};

export const CURRENCY_CODES: CurrencyCode[] = ['QAR', 'USD', 'EUR', 'GBP', 'AED', 'SAR'];

export function formatCurrency(amount: number, currency: CurrencyCode = 'QAR'): string {
  if (!Number.isFinite(amount)) return `${currency} 0`;
  const rounded = Math.round(amount);
  if (currency === 'USD') {
    return `$${rounded.toLocaleString('en-US')}`;
  }
  if (currency === 'EUR') {
    return `€${rounded.toLocaleString('en-US')}`;
  }
  if (currency === 'GBP') {
    return `£${rounded.toLocaleString('en-US')}`;
  }
  return `${currency} ${rounded.toLocaleString('en-US')}`;
}

export function formatCurrencyCompact(amount: number, currency: CurrencyCode = 'QAR'): string {
  if (!Number.isFinite(amount)) return `${currency} 0`;
  const prefix = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : `${currency} `;
  if (Math.abs(amount) >= 1_000_000) {
    return `${prefix}${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `${prefix}${Math.round(amount / 1_000).toLocaleString('en-US')}k`;
  }
  return `${prefix}${Math.round(amount).toLocaleString('en-US')}`;
}

export interface QarConversionResult {
  qarAmount: number | null;
  documented: boolean;
  rateUsed: number | null;
  conversionDate: string | null;
  note: string;
}

export function convertToQar(
  amount: number,
  currency: CurrencyCode,
  fxRateToQar?: number,
  conversionDate?: string
): QarConversionResult {
  if (currency === 'QAR') {
    return {
      qarAmount: Math.round(amount),
      documented: true,
      rateUsed: 1,
      conversionDate: conversionDate || PROVE_REFERENCE_TODAY,
      note: 'Native QAR (1.00)',
    };
  }
  if (typeof fxRateToQar === 'number' && fxRateToQar > 0 && Boolean(conversionDate && conversionDate.trim())) {
    return {
      qarAmount: Math.round(amount * fxRateToQar),
      documented: true,
      rateUsed: fxRateToQar,
      conversionDate: conversionDate!,
      note: `1 ${currency} = ${fxRateToQar} QAR (${conversionDate})`,
    };
  }
  return {
    qarAmount: null,
    documented: false,
    rateUsed: null,
    conversionDate: null,
    note: `Undocumented FX (${currency} → QAR requires rate & conversion date)`,
  };
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function normaliseRiskLevel(
  level: string | undefined,
  runwayMonths: number | null,
  thresholds: RunwayRiskThresholds = DEFAULT_RUNWAY_THRESHOLDS
): CliffRiskLevel {
  if (runwayMonths === null || level === 'Cash-Flow Positive') return 'Cash-Flow Positive';
  if (runwayMonths <= thresholds.criticalMaxMonths) return 'Critical';
  if (runwayMonths <= thresholds.warningMaxMonths) return 'Warning';
  return 'Healthy';
}

export interface ComputedRunwayMetrics {
  monthlyNetBurn: number;
  runwayMonths: number | null;
  isCashFlowPositive: boolean;
  cliffRiskLevel: CliffRiskLevel;
  runwayExplanation: string;
}

export function computeRunwayMetrics(params: {
  cashBalance: number;
  monthlyOperatingExpenses: number;
  monthlyRevenue: number;
  thresholds?: RunwayRiskThresholds;
  currency?: CurrencyCode;
}): ComputedRunwayMetrics {
  const { cashBalance, monthlyOperatingExpenses, monthlyRevenue, thresholds = DEFAULT_RUNWAY_THRESHOLDS, currency = 'QAR' } = params;
  const netBurn = Math.round(monthlyOperatingExpenses - monthlyRevenue);

  if (netBurn <= 0) {
    const surplus = Math.abs(netBurn);
    const explanation =
      netBurn === 0
        ? 'Monthly revenue matches operating expenses (zero net burn); cash exhaustion runway is N/A.'
        : `Cash-flow positive (+${formatCurrency(surplus, currency)}/mo net surplus); cash exhaustion runway is N/A.`;
    return {
      monthlyNetBurn: netBurn,
      runwayMonths: null,
      isCashFlowPositive: true,
      cliffRiskLevel: 'Cash-Flow Positive',
      runwayExplanation: explanation,
    };
  }

  const runwayMonths = Number((Math.max(0, cashBalance) / netBurn).toFixed(1));
  const cliffRiskLevel: CliffRiskLevel =
    runwayMonths <= thresholds.criticalMaxMonths
      ? 'Critical'
      : runwayMonths <= thresholds.warningMaxMonths
        ? 'Warning'
        : 'Healthy';

  return {
    monthlyNetBurn: netBurn,
    runwayMonths,
    isCashFlowPositive: false,
    cliffRiskLevel,
    runwayExplanation: `${formatCurrency(cashBalance, currency)} cash / ${formatCurrency(netBurn, currency)} net burn = ${runwayMonths} months`,
  };
}

export interface ProveProactiveAlert {
  id: string;
  startupId: string;
  startupName: string;
  severity: 'Critical' | 'Warning' | 'Info';
  category: 'Runway Cliff' | 'Missed Funding Milestone' | 'Stale Financial Data';
  title: string;
  description: string;
  evidence: string;
}

export function scanProveProactiveAlerts(params: {
  snapshots: RunwaySnapshot[];
  startups: Startup[];
  fundingRecords: FundingRecord[];
  thresholds?: RunwayRiskThresholds;
  referenceDate?: string;
}): ProveProactiveAlert[] {
  const {
    snapshots,
    startups,
    fundingRecords,
    thresholds = DEFAULT_RUNWAY_THRESHOLDS,
    referenceDate = PROVE_REFERENCE_TODAY,
  } = params;

  const alerts: ProveProactiveAlert[] = [];

  for (const snap of snapshots) {
    const startup = startups.find((s) => s.id === snap.startupId);
    const startupName = startup?.name ?? snap.startupId;
    const risk = normaliseRiskLevel(snap.cliffRiskLevel, snap.runwayMonths, thresholds);

    // 1. Funding Cliff Alert
    if (risk === 'Critical' && snap.runwayMonths !== null) {
      alerts.push({
        id: `cliff-${snap.id}`,
        startupId: snap.startupId,
        startupName,
        severity: 'Critical',
        category: 'Runway Cliff',
        title: `${startupName} inside Critical funding cliff (${snap.runwayMonths}m ≤ ${thresholds.criticalMaxMonths}m)`,
        description: `Cash ${formatCurrency(snap.cashBalance, snap.currency)} against ${formatCurrency(snap.monthlyNetBurn, snap.currency)}/mo net burn. Immediate bridge capital or burn reduction required.`,
        evidence: `Snapshot ${snap.snapshotDate} · Risk threshold ≤ ${thresholds.criticalMaxMonths}m`,
      });
    } else if (risk === 'Warning' && snap.runwayMonths !== null) {
      alerts.push({
        id: `cliff-${snap.id}`,
        startupId: snap.startupId,
        startupName,
        severity: 'Warning',
        category: 'Runway Cliff',
        title: `${startupName} approaching funding cliff (${snap.runwayMonths}m ≤ ${thresholds.warningMaxMonths}m)`,
        description: `Cash ${formatCurrency(snap.cashBalance, snap.currency)} at ${formatCurrency(snap.monthlyNetBurn, snap.currency)}/mo net burn. Target raise should progress to commitment before buffer erodes.`,
        evidence: `Snapshot ${snap.snapshotDate} · Warning band ${thresholds.criticalMaxMonths}–${thresholds.warningMaxMonths}m`,
      });
    }

    // 2. Missed or At-Risk Fundraising Milestone
    if (snap.fundingTargetDate && snap.expectedFundraisingAmount > 0) {
      const daysUntilTarget = daysBetweenIso(referenceDate, snap.fundingTargetDate);
      const verifiedCommittedOrReceivedForStartup = fundingRecords
        .filter(
          (f) =>
            f.startupId === snap.startupId &&
            f.verificationStatus === 'verified' &&
            (f.status === 'Committed' || f.status === 'Received')
        )
        .reduce((acc, f) => {
          const conv = convertToQar(f.amount, f.currency, f.fxRateToQar, f.conversionDate);
          return acc + (conv.qarAmount ?? 0);
        }, 0);

      const expectedConv = convertToQar(snap.expectedFundraisingAmount, snap.currency, snap.fxRateToQar, snap.conversionDate);
      const expectedQar = expectedConv.qarAmount ?? 0;

      if (daysUntilTarget < 0 && verifiedCommittedOrReceivedForStartup < expectedQar) {
        alerts.push({
          id: `milestone-${snap.id}`,
          startupId: snap.startupId,
          startupName,
          severity: risk === 'Critical' ? 'Critical' : 'Warning',
          category: 'Missed Funding Milestone',
          title: `${startupName} missed target close date (${snap.fundingTargetDate})`,
          description: `Target raise of ${formatCurrency(snap.expectedFundraisingAmount, snap.currency)} passed target date ${Math.abs(daysUntilTarget)} day(s) ago without full verified commitment.`,
          evidence: `Target date ${snap.fundingTargetDate} · Verified QAR committed/received: ${formatCurrency(verifiedCommittedOrReceivedForStartup, 'QAR')}`,
        });
      } else if (daysUntilTarget >= 0 && daysUntilTarget <= 45 && (risk === 'Critical' || risk === 'Warning') && verifiedCommittedOrReceivedForStartup === 0) {
        alerts.push({
          id: `milestone-soon-${snap.id}`,
          startupId: snap.startupId,
          startupName,
          severity: 'Warning',
          category: 'Missed Funding Milestone',
          title: `${startupName} milestone due in ${daysUntilTarget}d with zero verified commitments`,
          description: `Fundraising target (${formatCurrency(snap.expectedFundraisingAmount, snap.currency)}) due ${snap.fundingTargetDate} while runway is ${snap.runwayMonths ?? 'N/A'}m.`,
          evidence: `Target date ${snap.fundingTargetDate} · Runway status: ${risk}`,
        });
      }
    }

    // 3. Stale Financial Information (> 30 days)
    const ageDays = daysBetweenIso(snap.snapshotDate, referenceDate);
    if (ageDays > 30) {
      alerts.push({
        id: `stale-${snap.id}`,
        startupId: snap.startupId,
        startupName,
        severity: 'Warning',
        category: 'Stale Financial Data',
        title: `${startupName} financial snapshot outdated (${ageDays} days old)`,
        description: `Last financial update was ${snap.snapshotDate}. Refresh cash balance, operating expenses, and revenue before investor outreach or board reporting.`,
        evidence: `Snapshot ${snap.snapshotDate} · Staleness threshold > 30 days`,
      });
    }
  }

  return alerts.sort((a, b) => {
    const rank = { Critical: 0, Warning: 1, Info: 2 };
    return rank[a.severity] - rank[b.severity];
  });
}

export interface UnconvertedCurrencyBucket {
  currency: CurrencyCode;
  amount: number;
  count: number;
}

export interface DeduplicatedCapitalSummary {
  // Strictly verified Committed and Received (contribute to confirmed KPIs)
  verifiedCommittedQar: number;
  verifiedReceivedQar: number;
  verifiedCommittedCount: number;
  verifiedReceivedCount: number;
  unconvertedVerifiedCommitted: UnconvertedCurrencyBucket[];
  unconvertedVerifiedReceived: UnconvertedCurrencyBucket[];

  // Unverified Committed / Received awaiting sign-off (excluded from confirmed KPIs)
  unverifiedCommitmentQar: number;
  unverifiedCommitmentCount: number;
  unconvertedUnverifiedCommitment: UnconvertedCurrencyBucket[];

  // Strictly separated pipeline opportunity stages
  underDiscussionQar: number;
  underDiscussionCount: number;
  unconvertedUnderDiscussion: UnconvertedCurrencyBucket[];
  requestedQar: number;
  requestedCount: number;
  unconvertedRequested: UnconvertedCurrencyBucket[];

  // Capital attribution (deduplicated verified outcomes linked to programme intro/activity)
  attributedVerifiedQar: number;
  attributedVerifiedCount: number;
  unconvertedAttributed: UnconvertedCurrencyBucket[];

  // Documented FX conversion dates present
  documentedFxRates: Array<{ currency: CurrencyCode; rateToQar: number; conversionDate: string }>;
  duplicateGroupsCollapsed: number;
  deduplicatedRecords: FundingRecord[];
}

const STATUS_PRIORITY: Record<FundingStageStatus, number> = {
  Received: 4,
  Committed: 3,
  'Under Discussion': 2,
  Requested: 1,
};

function addBucket(buckets: Map<CurrencyCode, UnconvertedCurrencyBucket>, currency: CurrencyCode, amount: number) {
  const existing = buckets.get(currency) ?? { currency, amount: 0, count: 0 };
  existing.amount += amount;
  existing.count += 1;
  buckets.set(currency, existing);
}

/**
 * Deduplicates funding records sharing an ID or `attribution.dedupGroupKey` so the same
 * capital tranche is never double-counted across multiple introductions or periods,
 * and strictly isolates verified Committed/Received from unverified or pipeline stages.
 */
export function computeCapitalLedgerSummary(records: FundingRecord[]): DeduplicatedCapitalSummary {
  const byGroup = new Map<string, FundingRecord>();
  let duplicateGroupsCollapsed = 0;

  for (const rec of records) {
    const groupKey = rec.attribution?.dedupGroupKey?.trim()
      ? `grp:${rec.attribution.dedupGroupKey.trim()}`
      : `id:${rec.id}`;
    const existing = byGroup.get(groupKey);
    if (!existing) {
      byGroup.set(groupKey, rec);
    } else {
      duplicateGroupsCollapsed += 1;
      // Keep higher-stage / verified record
      const existingRank = STATUS_PRIORITY[existing.status] * 10 + (existing.verificationStatus === 'verified' ? 1 : 0);
      const nextRank = STATUS_PRIORITY[rec.status] * 10 + (rec.verificationStatus === 'verified' ? 1 : 0);
      if (nextRank >= existingRank) {
        byGroup.set(groupKey, rec);
      }
    }
  }

  const deduplicatedRecords = Array.from(byGroup.values());

  let verifiedCommittedQar = 0;
  let verifiedReceivedQar = 0;
  let verifiedCommittedCount = 0;
  let verifiedReceivedCount = 0;
  const unconvVerComm = new Map<CurrencyCode, UnconvertedCurrencyBucket>();
  const unconvVerRecv = new Map<CurrencyCode, UnconvertedCurrencyBucket>();

  let unverifiedCommitmentQar = 0;
  let unverifiedCommitmentCount = 0;
  const unconvUnverComm = new Map<CurrencyCode, UnconvertedCurrencyBucket>();

  let underDiscussionQar = 0;
  let underDiscussionCount = 0;
  const unconvDisc = new Map<CurrencyCode, UnconvertedCurrencyBucket>();

  let requestedQar = 0;
  let requestedCount = 0;
  const unconvReq = new Map<CurrencyCode, UnconvertedCurrencyBucket>();

  let attributedVerifiedQar = 0;
  let attributedVerifiedCount = 0;
  const unconvAttr = new Map<CurrencyCode, UnconvertedCurrencyBucket>();

  const fxMap = new Map<string, { currency: CurrencyCode; rateToQar: number; conversionDate: string }>();

  for (const r of deduplicatedRecords) {
    const conv = convertToQar(r.amount, r.currency, r.fxRateToQar, r.conversionDate);
    if (conv.documented && r.currency !== 'QAR' && conv.rateUsed && conv.conversionDate) {
      fxMap.set(`${r.currency}-${conv.rateUsed}-${conv.conversionDate}`, {
        currency: r.currency,
        rateToQar: conv.rateUsed,
        conversionDate: conv.conversionDate,
      });
    }

    const isVerified = r.verificationStatus === 'verified';
    const isAttributed =
      Boolean(r.linkedIntroductionId) ||
      Boolean(r.attribution && r.attribution.contributionType !== 'Direct / Unattributed');

    if (r.status === 'Received') {
      if (isVerified) {
        verifiedReceivedCount += 1;
        if (conv.qarAmount !== null) {
          verifiedReceivedQar += conv.qarAmount;
        } else {
          addBucket(unconvVerRecv, r.currency, r.amount);
        }
        if (isAttributed) {
          attributedVerifiedCount += 1;
          if (conv.qarAmount !== null) attributedVerifiedQar += conv.qarAmount;
          else addBucket(unconvAttr, r.currency, r.amount);
        }
      } else {
        unverifiedCommitmentCount += 1;
        if (conv.qarAmount !== null) unverifiedCommitmentQar += conv.qarAmount;
        else addBucket(unconvUnverComm, r.currency, r.amount);
      }
    } else if (r.status === 'Committed') {
      if (isVerified) {
        verifiedCommittedCount += 1;
        if (conv.qarAmount !== null) {
          verifiedCommittedQar += conv.qarAmount;
        } else {
          addBucket(unconvVerComm, r.currency, r.amount);
        }
        if (isAttributed) {
          attributedVerifiedCount += 1;
          if (conv.qarAmount !== null) attributedVerifiedQar += conv.qarAmount;
          else addBucket(unconvAttr, r.currency, r.amount);
        }
      } else {
        unverifiedCommitmentCount += 1;
        if (conv.qarAmount !== null) unverifiedCommitmentQar += conv.qarAmount;
        else addBucket(unconvUnverComm, r.currency, r.amount);
      }
    } else if (r.status === 'Under Discussion') {
      underDiscussionCount += 1;
      if (conv.qarAmount !== null) underDiscussionQar += conv.qarAmount;
      else addBucket(unconvDisc, r.currency, r.amount);
    } else if (r.status === 'Requested') {
      requestedCount += 1;
      if (conv.qarAmount !== null) requestedQar += conv.qarAmount;
      else addBucket(unconvReq, r.currency, r.amount);
    }
  }

  return {
    verifiedCommittedQar,
    verifiedReceivedQar,
    verifiedCommittedCount,
    verifiedReceivedCount,
    unconvertedVerifiedCommitted: Array.from(unconvVerComm.values()),
    unconvertedVerifiedReceived: Array.from(unconvVerRecv.values()),
    unverifiedCommitmentQar,
    unverifiedCommitmentCount,
    unconvertedUnverifiedCommitment: Array.from(unconvUnverComm.values()),
    underDiscussionQar,
    underDiscussionCount,
    unconvertedUnderDiscussion: Array.from(unconvDisc.values()),
    requestedQar,
    requestedCount,
    unconvertedRequested: Array.from(unconvReq.values()),
    attributedVerifiedQar,
    attributedVerifiedCount,
    unconvertedAttributed: Array.from(unconvAttr.values()),
    documentedFxRates: Array.from(fxMap.values()),
    duplicateGroupsCollapsed,
    deduplicatedRecords,
  };
}

export type ReportPeriodKey = 'Q4 2026' | 'Q3 2026' | 'Q2 2026' | 'FY 2026' | 'Custom';

export function getPeriodBounds(
  periodKey: ReportPeriodKey,
  customStart: string,
  customEnd: string
): { startDate: string; endDate: string; label: string } {
  switch (periodKey) {
    case 'Q4 2026':
      return { startDate: '2026-10-01', endDate: '2026-12-31', label: 'Q4 2026 (Oct 01 – Dec 31, 2026)' };
    case 'Q3 2026':
      return { startDate: '2026-07-01', endDate: '2026-09-30', label: 'Q3 2026 (Jul 01 – Sep 30, 2026)' };
    case 'Q2 2026':
      return { startDate: '2026-04-01', endDate: '2026-06-30', label: 'Q2 2026 (Apr 01 – Jun 30, 2026)' };
    case 'FY 2026':
      return { startDate: '2026-01-01', endDate: '2026-12-31', label: 'Full Year 2026 (Jan 01 – Dec 31, 2026)' };
    case 'Custom':
    default:
      return {
        startDate: customStart || '2026-01-01',
        endDate: customEnd || '2026-12-31',
        label: `Custom Period (${customStart || '2026-01-01'} – ${customEnd || '2026-12-31'})`,
      };
  }
}

function isWithinRange(dateStr: string | undefined, startDate: string, endDate: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= startDate && d <= endDate;
}

export interface ImpactReportMetrics {
  periodLabel: string;
  startDate: string;
  endDate: string;
  displayCurrency: 'QAR';

  // All 13 required metrics
  startupsSupported: number;
  startupsAssessed: number;
  investorReadyStartups: number;
  activeInvestors: number;
  introductionsInitiated: number;
  investorMeetingsCompleted: number;
  dueDiligenceInitiated: number;
  investorResponseRatePct: number;
  successfulIntroductions: number;
  verifiedCapitalCommittedQar: number;
  verifiedCapitalReceivedQar: number;
  averageTimeToIntroductionDays: number | null;
  fundingRiskDistribution: {
    critical: number;
    warning: number;
    healthy: number;
    cashFlowPositive: number;
  };

  // Supporting breakdowns & audit clarity
  ledgerSummary: DeduplicatedCapitalSummary;
  meanReadinessScore: number;
  readinessBands: {
    investorReady: number;
    nearlyReady: number;
    needsImprovement: number;
    earlyDevelopment: number;
  };
  totalDirectJobs: number;
  totalIpFilings: number;
  totalPeriodIntros: number;
  sentPeriodIntros: number;
  respondedPeriodIntros: number;
  unconvertedWarning: boolean;
}

export function computeImpactReportMetrics(params: {
  organisation: Organisation | undefined;
  startups: Startup[];
  investors: Investor[];
  assessments: ReadinessAssessment[];
  introductions: Introduction[];
  fundingRecords: FundingRecord[];
  runwaySnapshots: RunwaySnapshot[];
  periodLabel: string;
  startDate: string;
  endDate: string;
}): ImpactReportMetrics {
  const {
    organisation,
    startups,
    investors,
    assessments,
    introductions,
    fundingRecords,
    runwaySnapshots,
    periodLabel,
    startDate,
    endDate,
  } = params;

  const readinessThresholds = organisation?.readinessThresholds ?? DEFAULT_READINESS_THRESHOLDS;
  const runwayThresholds = organisation?.runwayRiskThresholds ?? DEFAULT_RUNWAY_THRESHOLDS;

  const startupsSupported = startups.length;
  const assessedIds = new Set(assessments.map((a) => a.startupId));
  const startupsAssessed = startups.filter((s) => assessedIds.has(s.id)).length;
  const investorReadyStartups = startups.filter(
    (s) => s.readinessScore >= readinessThresholds.investorReadyMin
  ).length;

  const readinessBands = {
    investorReady: startups.filter((s) => s.readinessScore >= readinessThresholds.investorReadyMin).length,
    nearlyReady: startups.filter(
      (s) => s.readinessScore >= readinessThresholds.nearlyReadyMin && s.readinessScore < readinessThresholds.investorReadyMin
    ).length,
    needsImprovement: startups.filter(
      (s) => s.readinessScore >= readinessThresholds.needsImprovementMin && s.readinessScore < readinessThresholds.nearlyReadyMin
    ).length,
    earlyDevelopment: startups.filter((s) => s.readinessScore < readinessThresholds.needsImprovementMin).length,
  };

  const meanReadinessScore =
    startups.length > 0
      ? Math.round(startups.reduce((acc, s) => acc + s.readinessScore, 0) / startups.length)
      : 0;

  const activeInvestors = investors.length;

  // Filter introductions & funding records by reporting period
  const periodIntros = introductions.filter((i) =>
    isWithinRange(i.sentAt?.slice(0, 10) || i.introducedDate || i.createdAt.slice(0, 10), startDate, endDate)
  );

  const sentIntros = periodIntros.filter(
    (i) =>
      Boolean(i.sentAt) ||
      ['Introduction sent', 'Investor meeting', 'Due diligence', 'Investment decision'].includes(i.stage) ||
      (i.stage === 'Closed / Passed' && Boolean(i.approvedBy))
  );

  const introductionsInitiated = sentIntros.length;

  const investorMeetingsCompleted = periodIntros.filter(
    (i) =>
      Boolean(i.meetingDate) ||
      ['Investor meeting', 'Due diligence', 'Investment decision'].includes(i.stage) ||
      i.outcome === 'Invested'
  ).length;

  const dueDiligenceInitiated = periodIntros.filter(
    (i) => ['Due diligence', 'Investment decision'].includes(i.stage) || i.outcome === 'Invested'
  ).length;

  const respondedIntros = sentIntros.filter(
    (i) =>
      Boolean(i.meetingDate) ||
      Boolean(i.investorFeedback?.trim()) ||
      ['Investor meeting', 'Due diligence', 'Investment decision'].includes(i.stage) ||
      i.outcome === 'Invested' ||
      i.outcome === 'Passed'
  );

  const investorResponseRatePct =
    sentIntros.length > 0 ? Math.round((respondedIntros.length / sentIntros.length) * 100) : 0;

  const periodFunding = fundingRecords.filter((f) =>
    isWithinRange(f.closeDate || f.recordedDate, startDate, endDate)
  );

  const ledgerSummary = computeCapitalLedgerSummary(periodFunding);

  const linkedSuccessfulIntroIds = new Set(
    ledgerSummary.deduplicatedRecords
      .filter(
        (f) =>
          f.verificationStatus === 'verified' &&
          (f.status === 'Committed' || f.status === 'Received') &&
          Boolean(f.linkedIntroductionId)
      )
      .map((f) => f.linkedIntroductionId as string)
  );

  const successfulIntroductions = periodIntros.filter(
    (i) => i.outcome === 'Invested' || linkedSuccessfulIntroIds.has(i.id)
  ).length;

  // Average time to introduction (days from creation/match staging to approved/sent dispatch)
  const leadTimes: number[] = [];
  for (const intro of sentIntros) {
    const startIso = intro.createdAt.slice(0, 10);
    const dispatchIso = (intro.sentAt || intro.approvedAt || intro.introducedDate).slice(0, 10);
    const diff = daysBetweenIso(startIso, dispatchIso);
    if (diff >= 0) leadTimes.push(diff);
  }
  const averageTimeToIntroductionDays =
    leadTimes.length > 0
      ? Number((leadTimes.reduce((acc, d) => acc + d, 0) / leadTimes.length).toFixed(1))
      : null;

  // Current cohort funding risk distribution
  const fundingRiskDistribution = {
    critical: 0,
    warning: 0,
    healthy: 0,
    cashFlowPositive: 0,
  };
  for (const snap of runwaySnapshots) {
    const risk = normaliseRiskLevel(snap.cliffRiskLevel, snap.runwayMonths, runwayThresholds);
    if (risk === 'Critical') fundingRiskDistribution.critical += 1;
    else if (risk === 'Warning') fundingRiskDistribution.warning += 1;
    else if (risk === 'Healthy') fundingRiskDistribution.healthy += 1;
    else fundingRiskDistribution.cashFlowPositive += 1;
  }

  const unconvertedWarning =
    ledgerSummary.unconvertedVerifiedCommitted.length > 0 ||
    ledgerSummary.unconvertedVerifiedReceived.length > 0 ||
    ledgerSummary.unconvertedUnderDiscussion.length > 0 ||
    ledgerSummary.unconvertedRequested.length > 0;

  return {
    periodLabel,
    startDate,
    endDate,
    displayCurrency: 'QAR',
    startupsSupported,
    startupsAssessed,
    investorReadyStartups,
    activeInvestors,
    introductionsInitiated,
    investorMeetingsCompleted,
    dueDiligenceInitiated,
    investorResponseRatePct,
    successfulIntroductions,
    verifiedCapitalCommittedQar: ledgerSummary.verifiedCommittedQar,
    verifiedCapitalReceivedQar: ledgerSummary.verifiedReceivedQar,
    averageTimeToIntroductionDays,
    fundingRiskDistribution,
    ledgerSummary,
    meanReadinessScore,
    readinessBands,
    totalDirectJobs: startups.reduce((acc, s) => acc + s.jobsCreated, 0),
    totalIpFilings: startups.reduce((acc, s) => acc + s.patentsOrIpCount, 0),
    totalPeriodIntros: periodIntros.length,
    sentPeriodIntros: sentIntros.length,
    respondedPeriodIntros: respondedIntros.length,
    unconvertedWarning,
  };
}
