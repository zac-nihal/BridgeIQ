import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  Download,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { MetricCard } from '../components/ui/MetricCard';
import { VerificationLabel } from '../components/ui/StatusIndicator';
import { aiClient, ExecutiveReportAiResponse } from '../services/aiClient';
import { downloadCsv, formatShortDate } from '../utils/formatters';
import {
  DEFAULT_RUNWAY_THRESHOLDS,
  PROVE_REFERENCE_TODAY,
  ReportPeriodKey,
  computeImpactReportMetrics,
  convertToQar,
  formatCurrency,
  formatCurrencyCompact,
  getPeriodBounds,
  scanProveProactiveAlerts,
} from '../utils/proveMetrics';

export const ImpactIntelligencePage: React.FC = () => {
  const {
    activeOrg,
    orgStartups,
    orgInvestors,
    orgMentors,
    orgPartners,
    orgAssessments,
    orgIntroductions,
    orgPassLedger,
    orgFundingRecords,
    orgRunwaySnapshots,
    pushToast,
    logAiAuditEvent,
  } = useBridgeQ();

  const [activeTab, setActiveTab] = useState<'analytics' | 'report'>('analytics');
  const [periodKey, setPeriodKey] = useState<ReportPeriodKey>('Q4 2026');
  const [customStart, setCustomStart] = useState('2026-01-01');
  const [customEnd, setCustomEnd] = useState('2026-12-31');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [reportNarrative, setReportNarrative] = useState<ExecutiveReportAiResponse | null>(null);

  const period = useMemo(
    () => getPeriodBounds(periodKey, customStart, customEnd),
    [periodKey, customStart, customEnd]
  );

  const metrics = useMemo(
    () =>
      computeImpactReportMetrics({
        organisation: activeOrg,
        startups: orgStartups,
        investors: orgInvestors,
        assessments: orgAssessments,
        introductions: orgIntroductions,
        fundingRecords: orgFundingRecords,
        runwaySnapshots: orgRunwaySnapshots,
        periodLabel: period.label,
        startDate: period.startDate,
        endDate: period.endDate,
      }),
    [
      activeOrg,
      orgStartups,
      orgInvestors,
      orgAssessments,
      orgIntroductions,
      orgFundingRecords,
      orgRunwaySnapshots,
      period.label,
      period.startDate,
      period.endDate,
    ]
  );

  const thresholds = activeOrg?.runwayRiskThresholds ?? DEFAULT_RUNWAY_THRESHOLDS;

  const proactiveAlerts = useMemo(
    () =>
      scanProveProactiveAlerts({
        snapshots: orgRunwaySnapshots,
        startups: orgStartups,
        fundingRecords: orgFundingRecords,
        thresholds,
        referenceDate: PROVE_REFERENCE_TODAY,
      }),
    [orgRunwaySnapshots, orgStartups, orgFundingRecords, thresholds]
  );

  const funnelChartData = useMemo(
    () => [
      { stage: 'Intros Sent', count: metrics.introductionsInitiated },
      { stage: 'Meetings Done', count: metrics.investorMeetingsCompleted },
      { stage: 'Due Diligence', count: metrics.dueDiligenceInitiated },
      { stage: 'Successful', count: metrics.successfulIntroductions },
    ],
    [metrics]
  );

  const capitalChartData = useMemo(
    () => [
      {
        bucket: 'Verified Received',
        qarMillions: Number((metrics.verifiedCapitalReceivedQar / 1_000_000).toFixed(2)),
        fill: '#16A34A',
      },
      {
        bucket: 'Verified Committed',
        qarMillions: Number((metrics.verifiedCapitalCommittedQar / 1_000_000).toFixed(2)),
        fill: '#3B82F6',
      },
      {
        bucket: 'Unverified Comm.',
        qarMillions: Number((metrics.ledgerSummary.unverifiedCommitmentQar / 1_000_000).toFixed(2)),
        fill: '#64748B',
      },
      {
        bucket: 'Under Discussion',
        qarMillions: Number((metrics.ledgerSummary.underDiscussionQar / 1_000_000).toFixed(2)),
        fill: '#D97706',
      },
      {
        bucket: 'Requested (QAR doc.)',
        qarMillions: Number((metrics.ledgerSummary.requestedQar / 1_000_000).toFixed(2)),
        fill: '#8B5CF6',
      },
    ],
    [metrics]
  );

  const riskChartData = useMemo(
    () => [
      { bucket: `Critical (≤${thresholds.criticalMaxMonths}m)`, count: metrics.fundingRiskDistribution.critical, fill: '#DC2626' },
      { bucket: `Warning (≤${thresholds.warningMaxMonths}m)`, count: metrics.fundingRiskDistribution.warning, fill: '#D97706' },
      { bucket: `Healthy (>${thresholds.warningMaxMonths}m)`, count: metrics.fundingRiskDistribution.healthy, fill: '#16A34A' },
      { bucket: 'Cash-Flow Positive', count: metrics.fundingRiskDistribution.cashFlowPositive, fill: '#3B82F6' },
    ],
    [metrics.fundingRiskDistribution, thresholds]
  );

  const handleExportCsv = () => {
    const kpiRows: Array<Array<string | number>> = [
      ['Reporting Period', metrics.periodLabel, 'Verified / Live DB'],
      ['Display Currency', metrics.displayCurrency, 'QAR Default'],
      ['Startups Supported', metrics.startupsSupported, 'Live Cohort'],
      ['Startups Assessed', metrics.startupsAssessed, 'Readiness Passport'],
      ['Investor-Ready Startups', metrics.investorReadyStartups, 'Threshold Met'],
      ['Active Investors', metrics.activeInvestors, 'Directory'],
      ['Introductions Initiated', metrics.introductionsInitiated, 'Period Intros Sent'],
      ['Investor Meetings Completed', metrics.investorMeetingsCompleted, 'Period Intros'],
      ['Due Diligence Initiated', metrics.dueDiligenceInitiated, 'Period Intros'],
      ['Investor Response Rate (%)', metrics.investorResponseRatePct, 'Responded / Sent'],
      ['Successful Introductions', metrics.successfulIntroductions, 'Invested / Verified Close'],
      ['Verified Capital Committed (QAR)', metrics.verifiedCapitalCommittedQar, 'Verified Committed Only'],
      ['Verified Capital Received (QAR)', metrics.verifiedCapitalReceivedQar, 'Verified Received Only'],
      [
        'Average Time to Introduction (Days)',
        metrics.averageTimeToIntroductionDays ?? 'N/A',
        'Staging to Dispatch',
      ],
      ['Risk: Critical Ventures', metrics.fundingRiskDistribution.critical, `<= ${thresholds.criticalMaxMonths}m`],
      ['Risk: Warning Ventures', metrics.fundingRiskDistribution.warning, `<= ${thresholds.warningMaxMonths}m`],
      ['Risk: Healthy Ventures', metrics.fundingRiskDistribution.healthy, `> ${thresholds.warningMaxMonths}m`],
      ['Risk: Cash-Flow Positive', metrics.fundingRiskDistribution.cashFlowPositive, 'N/A Burn <= 0'],
      ['Pipeline: Capital Under Discussion (QAR)', metrics.ledgerSummary.underDiscussionQar, 'Non-Verified Pipeline'],
      ['Pipeline: Capital Requested (QAR doc.)', metrics.ledgerSummary.requestedQar, 'Non-Verified Pipeline'],
      ['Attributed Verified Capital (QAR)', metrics.ledgerSummary.attributedVerifiedQar, 'Deduplicated Attribution'],
    ];

    downloadCsv(
      `bridgeq-impact-report-${period.startDate}-to-${period.endDate}.csv`,
      ['Metric', 'Value', 'Classification / Audit Basis'],
      kpiRows
    );
    pushToast('success', 'Impact Intelligence & Executive Report CSV exported.');
  };

  const handlePrintPdf = () => {
    setActiveTab('report');
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  const handleGenerateExecutiveReport = async () => {
    if (!activeOrg) return;
    setAiLoading(true);
    setAiError(null);
    setActiveTab('report');
    try {
      const result = await aiClient.generateExecutiveReport({
        organisation: activeOrg,
        periodLabel: metrics.periodLabel,
        displayCurrency: 'QAR',
        calculatedMetrics: {
          illustrativeDemo: Boolean(activeOrg.isIllustrative),
          startupsSupported: metrics.startupsSupported,
          startupsAssessed: metrics.startupsAssessed,
          investorReadyStartups: metrics.investorReadyStartups,
          activeInvestors: metrics.activeInvestors,
          introductionsInitiated: metrics.introductionsInitiated,
          investorMeetingsCompleted: metrics.investorMeetingsCompleted,
          dueDiligenceInitiated: metrics.dueDiligenceInitiated,
          investorResponseRatePct: metrics.investorResponseRatePct,
          successfulIntroductions: metrics.successfulIntroductions,
          verifiedCapitalCommittedQar: metrics.verifiedCapitalCommittedQar,
          verifiedCapitalReceivedQar: metrics.verifiedCapitalReceivedQar,
          averageTimeToIntroductionDays: metrics.averageTimeToIntroductionDays,
          fundingRiskDistribution: metrics.fundingRiskDistribution,
          pipelineUnderDiscussionQar: metrics.ledgerSummary.underDiscussionQar,
          pipelineRequestedQar: metrics.ledgerSummary.requestedQar,
          unconvertedForeignBuckets: [
            ...metrics.ledgerSummary.unconvertedVerifiedCommitted,
            ...metrics.ledgerSummary.unconvertedVerifiedReceived,
            ...metrics.ledgerSummary.unconvertedUnderDiscussion,
            ...metrics.ledgerSummary.unconvertedRequested,
          ],
          documentedFxRates: metrics.ledgerSummary.documentedFxRates,
        },
        readinessSummary: {
          meanReadinessScore: metrics.meanReadinessScore,
          bands: metrics.readinessBands,
          totalDirectJobs: metrics.totalDirectJobs,
          totalIpFilings: metrics.totalIpFilings,
        },
        riskSummary: {
          thresholds,
          distribution: metrics.fundingRiskDistribution,
          proactiveAlertCount: proactiveAlerts.length,
        },
        attributionSummary: {
          attributedVerifiedQar: metrics.ledgerSummary.attributedVerifiedQar,
          attributedVerifiedCount: metrics.ledgerSummary.attributedVerifiedCount,
          duplicateGroupsCollapsed: metrics.ledgerSummary.duplicateGroupsCollapsed,
        },
        passSummary: {
          totalPassesRecorded: orgPassLedger.length,
          openCoachingTasks: orgPassLedger.reduce(
            (acc, p) => acc + p.coachingTasks.filter((t) => !t.completed).length,
            0
          ),
        },
        alertsSummary: proactiveAlerts.slice(0, 6).map((a) => ({
          severity: a.severity,
          category: a.category,
          title: a.title,
        })),
      });

      setReportNarrative(result);
      await logAiAuditEvent(
        'ExecutiveReport',
        activeOrg.id,
        `${activeOrg.shortCode} · ${metrics.periodLabel}`,
        'Generated 10-section institutional Executive Report grounded in verified database KPIs.'
      );
      pushToast('success', '10-section institutional Executive Report drafted.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate executive report narrative.';
      setAiError(msg);
      pushToast('error', msg);
    } finally {
      setAiLoading(false);
    }
  };

  const verifiedLedgerRows = metrics.ledgerSummary.deduplicatedRecords.filter(
    (r) => r.verificationStatus === 'verified' && (r.status === 'Committed' || r.status === 'Received')
  );

  return (
    <div className="space-y-6">
      {/* Header & Period Controls (hidden when printing PDF) */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 print:hidden">
        <div>
          <div className="text-xs text-slate-400">
            Phase 3 · PROVE · Impact Intelligence & Institutional Executive Reporting
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">
            Impact Intelligence & Board Reporting
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={periodKey}
            onChange={(e) => setPeriodKey(e.target.value as ReportPeriodKey)}
            aria-label="Select reporting period"
            className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-200"
          >
            <option value="Q4 2026">Q4 2026</option>
            <option value="Q3 2026">Q3 2026</option>
            <option value="Q2 2026">Q2 2026</option>
            <option value="FY 2026">Full Year 2026</option>
            <option value="Custom">Custom Date Range</option>
          </select>

          {periodKey === 'Custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Custom start date"
                className="h-9 px-2.5 rounded-lg bg-[#111726] border border-slate-800 text-xs font-mono text-slate-200"
              />
              <span className="text-xs text-slate-500">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Custom end date"
                className="h-9 px-2.5 rounded-lg bg-[#111726] border border-slate-800 text-xs font-mono text-slate-200"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF Report</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateExecutiveReport}
            disabled={aiLoading}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiLoading ? 'Drafting 10 Sections...' : 'Generate Executive Report (AI)'}</span>
          </button>
        </div>
      </div>

      {/* Tabs (hidden on print) */}
      <div className="flex items-center gap-1 border-b border-slate-800 print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'border-indigo-500 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Module C · Impact Intelligence (13 Live Metrics)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
            activeTab === 'report'
              ? 'border-indigo-500 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Module E · Institutional Executive Report (10 Sections)</span>
        </button>
      </div>

      {activeTab === 'analytics' ? (
        <div className="space-y-6">
          {/* Period & FX Metadata Bar */}
          <div className="bg-[#111726] border border-slate-800/90 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
            <div className="text-slate-300">
              <span className="font-semibold text-slate-100">Period:</span> {metrics.periodLabel} ·{' '}
              <span className="font-semibold text-slate-100">Display Currency:</span> QAR ·{' '}
              <span className="text-slate-400">
                {metrics.ledgerSummary.documentedFxRates.length > 0
                  ? `FX Rates: ${metrics.ledgerSummary.documentedFxRates
                      .map((fx) => `1 ${fx.currency} = ${fx.rateToQar} QAR (${fx.conversionDate})`)
                      .join(' · ')}`
                  : 'Native QAR records'}
              </span>
            </div>
            <div className="text-[11px] text-emerald-400 font-medium">
              Confirmed KPIs include Verified Committed & Received records only
            </div>
          </div>

          {metrics.unconvertedWarning && (
            <div className="bg-amber-950/20 border border-amber-800/50 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Foreign Currency Isolation:</span> Records missing a documented QAR FX
                rate & conversion date (e.g.{' '}
                {[
                  ...metrics.ledgerSummary.unconvertedVerifiedCommitted,
                  ...metrics.ledgerSummary.unconvertedVerifiedReceived,
                  ...metrics.ledgerSummary.unconvertedUnderDiscussion,
                  ...metrics.ledgerSummary.unconvertedRequested,
                ]
                  .map((b) => formatCurrency(b.amount, b.currency))
                  .join(', ')}
                ) are excluded from QAR totals to preserve conversion integrity.
              </div>
            </div>
          )}

          {/* 13 Core Impact Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="1. Startups Supported"
              value={metrics.startupsSupported}
              context={`${metrics.totalDirectJobs} jobs · ${metrics.totalIpFilings} IP filings`}
            />
            <MetricCard
              label="2. Startups Assessed"
              value={metrics.startupsAssessed}
              context={`Mean Readiness ${metrics.meanReadinessScore}/100`}
            />
            <MetricCard
              label="3. Investor-Ready Startups"
              value={metrics.investorReadyStartups}
              context={`${metrics.readinessBands.nearlyReady} nearly ready in coaching`}
            />
            <MetricCard
              label="4. Active Investors"
              value={metrics.activeInvestors}
              context={`${orgMentors.length} mentors · ${orgPartners.length} partners`}
            />

            <MetricCard
              label="5. Introductions Initiated"
              value={metrics.introductionsInitiated}
              context={`${metrics.totalPeriodIntros} total staged in period`}
            />
            <MetricCard
              label="6. Investor Meetings Completed"
              value={metrics.investorMeetingsCompleted}
              context="Confirmed calls / partner meetings"
            />
            <MetricCard
              label="7. Due Diligence Initiated"
              value={metrics.dueDiligenceInitiated}
              context="Active data room / IC evaluation"
            />
            <MetricCard
              label="8. Investor Response Rate"
              value={`${metrics.investorResponseRatePct}%`}
              context={`${metrics.respondedPeriodIntros} responses of ${metrics.sentPeriodIntros} sent`}
            />

            <MetricCard
              label="9. Successful Introductions"
              value={metrics.successfulIntroductions}
              context="Invested or linked to verified close"
            />
            <MetricCard
              label="10. Verified Capital Committed"
              value={formatCurrencyCompact(metrics.verifiedCapitalCommittedQar, 'QAR')}
              context={`${metrics.ledgerSummary.verifiedCommittedCount} verified commitment(s)`}
            />
            <MetricCard
              label="11. Verified Capital Received"
              value={formatCurrencyCompact(metrics.verifiedCapitalReceivedQar, 'QAR')}
              context={`${metrics.ledgerSummary.verifiedReceivedCount} verified close(s)`}
            />
            <MetricCard
              label="12. Avg. Time to Introduction"
              value={
                metrics.averageTimeToIntroductionDays === null
                  ? 'N/A'
                  : `${metrics.averageTimeToIntroductionDays}d`
              }
              context="Staging to approved dispatch"
            />
          </div>

          {/* 13th Metric + Pipeline Separation Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                13. Startup Funding Risk Distribution
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Live cash runway classification across {orgRunwaySnapshots.length} monitored startups
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskChartData} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="bucket" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }} />
                    <Bar dataKey="count" name="Startups" radius={[4, 4, 0, 0]} maxBarSize={36}>
                      {riskChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                Introduction Conversion Funnel ({periodKey})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Progression from approved introductions to funded outcomes
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnelChartData} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }} />
                    <Bar dataKey="count" name="Introductions" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                Verified Capital vs. Pipeline (QAR Millions)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Verified Committed/Received separated strictly from Pipeline
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={capitalChartData} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="bucket" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }} />
                    <Bar dataKey="qarMillions" name="QAR Millions" radius={[4, 4, 0, 0]} maxBarSize={34}>
                      {capitalChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MODULE E: INSTITUTIONAL 10-SECTION EXECUTIVE REPORT */
        <div className="space-y-5">
          {aiError && (
            <div className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-4 text-xs text-rose-200 print:hidden">
              {aiError}
            </div>
          )}

          <article className="print-report-sheet bg-[#111726] border border-slate-800/90 rounded-xl p-6 lg:p-8 space-y-8">
            {/* Formal Cover Header */}
            <header className="border-b border-slate-800 pb-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-400 print:text-indigo-700">
                  BridgeQ · Institutional Ecosystem & Capital Mobilisation Report
                </div>
                <h2 className="text-2xl font-semibold text-slate-50 print:text-slate-900 mt-1">
                  {activeOrg?.name ?? 'Incubator Programme'}
                </h2>
                <p className="text-xs text-slate-400 print:text-slate-600 mt-1">
                  Prepared for Chief Executive Officer, Investment Committee & Institutional Funders
                </p>
              </div>
              <div className="text-xs space-y-1 md:text-right font-mono tabular-nums">
                <div className="text-slate-200 print:text-slate-900">
                  Reporting Period: {metrics.periodLabel}
                </div>
                <div className="text-slate-400 print:text-slate-600">
                  Display Currency: QAR · Cohort: {activeOrg?.activeCohort}
                </div>
                <div className="text-slate-400 print:text-slate-600">
                  {metrics.ledgerSummary.documentedFxRates.length > 0
                    ? `FX Conversion: ${metrics.ledgerSummary.documentedFxRates
                        .map((fx) => `1 ${fx.currency}=${fx.rateToQar} QAR (${fx.conversionDate})`)
                        .join('; ')}`
                    : 'FX Conversion: Native QAR'}
                </div>
              </div>
            </header>

            {/* Governance Disclosure Banner */}
            <div className="p-3.5 rounded-lg bg-[#0B0F19] print:bg-slate-50 border border-slate-800 print:border-slate-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-slate-300 print:text-slate-700">
                <span className="font-semibold text-slate-100 print:text-slate-900">Data Integrity Disclosure:</span>{' '}
                All numerical KPIs below are calculated deterministically from BridgeQ ledger & pipeline records.{' '}
                <span className="text-emerald-400 print:text-emerald-700 font-medium">Verified Figures</span> denote
                human-signed Committed/Received capital;{' '}
                <span className="text-amber-400 print:text-amber-700 font-medium">Pipeline / Estimates</span> denote
                Requested, Under Discussion, or unverified opportunities and are strictly separated.
                {activeOrg?.isIllustrative && ' Workspace currently displays illustrative cohort data.'}
              </div>
              {reportNarrative && (
                <div className="shrink-0 print:hidden">
                  <VerificationLabel status="ai_suggested" />
                </div>
              )}
            </div>

            {!reportNarrative && (
              <div className="p-4 rounded-lg border border-indigo-500/30 bg-indigo-950/15 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <span>
                  Deterministic KPI tables are populated live for <strong>{metrics.periodLabel}</strong>. Click{' '}
                  <strong>Generate Executive Report (AI)</strong> above to synthesise the 10 narrative sections grounded
                  in these verified figures.
                </span>
                <button
                  type="button"
                  onClick={handleGenerateExecutiveReport}
                  disabled={aiLoading}
                  className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium shrink-0"
                >
                  {aiLoading ? 'Drafting...' : 'Draft 10 Sections'}
                </button>
              </div>
            )}

            {/* 1. Executive Summary */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                1. Executive Summary
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.executiveSummary ??
                  `During ${metrics.periodLabel}, ${activeOrg?.name} supported ${metrics.startupsSupported} active ventures (${metrics.investorReadyStartups} investor-ready), engaged ${metrics.activeInvestors} investors, initiated ${metrics.introductionsInitiated} approved introductions (${metrics.investorResponseRatePct}% response rate), and verified ${formatCurrency(metrics.verifiedCapitalCommittedQar, 'QAR')} in Committed capital plus ${formatCurrency(metrics.verifiedCapitalReceivedQar, 'QAR')} in Received capital.`}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 rounded-lg bg-[#0B0F19] print:bg-slate-50 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Verified Received (QAR)</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-emerald-400 print:text-emerald-700 mt-0.5">
                    {formatCurrency(metrics.verifiedCapitalReceivedQar, 'QAR')}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0F19] print:bg-slate-50 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Verified Committed (QAR)</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-blue-400 print:text-blue-700 mt-0.5">
                    {formatCurrency(metrics.verifiedCapitalCommittedQar, 'QAR')}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0F19] print:bg-slate-50 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Investor-Ready Cohort</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-100 print:text-slate-900 mt-0.5">
                    {metrics.investorReadyStartups} / {metrics.startupsSupported}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0F19] print:bg-slate-50 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Intro Response Rate</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-100 print:text-slate-900 mt-0.5">
                    {metrics.investorResponseRatePct}% ({metrics.successfulIntroductions} successful)
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Ecosystem Overview */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                2. Ecosystem Overview
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.ecosystemOverview ??
                  `The active ${activeOrg?.activeCohort} ecosystem comprises ${metrics.startupsSupported} supported startups, ${metrics.activeInvestors} vetted investors, ${orgMentors.length} mentors/advisors, and ${orgPartners.length} institutional/pilot partners generating ${metrics.totalDirectJobs} direct jobs and ${metrics.totalIpFilings} IP/patent assets.`}
              </p>
            </section>

            {/* 3. Startup Readiness Analysis */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                3. Startup Readiness Analysis
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.startupReadinessAnalysis ??
                  `${metrics.startupsAssessed} of ${metrics.startupsSupported} cohort startups completed the 6-criteria Startup Readiness Passport with a mean score of ${metrics.meanReadinessScore}/100: ${metrics.readinessBands.investorReady} Investor-ready, ${metrics.readinessBands.nearlyReady} Nearly ready, ${metrics.readinessBands.needsImprovement} Needs improvement, and ${metrics.readinessBands.earlyDevelopment} Early development.`}
              </p>
            </section>

            {/* 4. Investor Engagement */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                4. Investor Engagement
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.investorEngagement ??
                  `${metrics.activeInvestors} active investors participated across Seed, Pre-Seed, and Series A mandates, achieving a ${metrics.investorResponseRatePct}% response rate across ${metrics.sentPeriodIntros} dispatched introductions and ${metrics.investorMeetingsCompleted} completed meetings.`}
              </p>
            </section>

            {/* 5. Introduction Performance */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                5. Introduction Performance
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.introductionPerformance ??
                  `In ${metrics.periodLabel}, ${metrics.introductionsInitiated} human-approved introductions were initiated with an average staging-to-dispatch lead time of ${metrics.averageTimeToIntroductionDays ?? 'N/A'} days, advancing ${metrics.dueDiligenceInitiated} deals into due diligence and yielding ${metrics.successfulIntroductions} successful investment outcomes.`}
              </p>
            </section>

            {/* 6. Funding Outcomes */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                6. Funding Outcomes (Verified vs. Pipeline)
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.fundingOutcomes ??
                  `Confirmed period outcomes include ${metrics.ledgerSummary.verifiedCommittedCount} verified commitment(s) (${formatCurrency(metrics.verifiedCapitalCommittedQar, 'QAR')}) and ${metrics.ledgerSummary.verifiedReceivedCount} verified receipt(s) (${formatCurrency(metrics.verifiedCapitalReceivedQar, 'QAR')}). Separately, ${formatCurrency(metrics.ledgerSummary.underDiscussionQar, 'QAR')} remains Under Discussion and ${formatCurrency(metrics.ledgerSummary.requestedQar, 'QAR')} Requested as non-verified pipeline.`}
              </p>
              {verifiedLedgerRows.length > 0 && (
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0B0F19] print:bg-slate-100 text-slate-400">
                      <tr>
                        <th className="py-2 px-3">Startup</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Round</th>
                        <th className="py-2 px-3 text-right">Native</th>
                        <th className="py-2 px-3 text-right">QAR Equivalent</th>
                        <th className="py-2 px-3">Attribution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {verifiedLedgerRows.map((row) => {
                        const st = orgStartups.find((s) => s.id === row.startupId)?.name ?? row.startupId;
                        const conv = convertToQar(row.amount, row.currency, row.fxRateToQar, row.conversionDate);
                        return (
                          <tr key={row.id}>
                            <td className="py-2 px-3 font-medium text-slate-100 print:text-slate-900">{st}</td>
                            <td className="py-2 px-3 text-emerald-400 print:text-emerald-700">{row.status} (Verified)</td>
                            <td className="py-2 px-3 text-slate-300 print:text-slate-700">{row.roundType}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatCurrency(row.amount, row.currency)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {conv.qarAmount !== null ? formatCurrency(conv.qarAmount, 'QAR') : 'Unconverted'}
                            </td>
                            <td className="py-2 px-3 text-slate-400 print:text-slate-600">
                              {row.attribution?.contributionType ?? 'Direct'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 7. Capital Mobilised */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                7. Capital Mobilised & Attribution Integrity
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.capitalMobilised ??
                  `Total verified capital mobilised across Committed and Received tranches in QAR stands at ${formatCurrency(metrics.verifiedCapitalCommittedQar + metrics.verifiedCapitalReceivedQar, 'QAR')}, of which ${formatCurrency(metrics.ledgerSummary.attributedVerifiedQar, 'QAR')} (${metrics.ledgerSummary.attributedVerifiedCount} outcomes) is directly attributed to BridgeQ introductions and programme support with strict single-count deduplication (${metrics.ledgerSummary.duplicateGroupsCollapsed} duplicates collapsed).`}
              </p>
            </section>

            {/* 8. Funding Risks */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                8. Funding Risks & Cliff Watch
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.fundingRisks ??
                  `Portfolio cliff monitoring identifies ${metrics.fundingRiskDistribution.critical} Critical (≤${thresholds.criticalMaxMonths}m), ${metrics.fundingRiskDistribution.warning} Warning (≤${thresholds.warningMaxMonths}m), ${metrics.fundingRiskDistribution.healthy} Healthy (>${thresholds.warningMaxMonths}m), and ${metrics.fundingRiskDistribution.cashFlowPositive} Cash-Flow Positive startups, with ${proactiveAlerts.length} active cliff, milestone, or stale-data alerts.`}
              </p>
            </section>

            {/* 9. Challenges and Lessons */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                9. Challenges and Lessons
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 print:text-slate-700">
                {reportNarrative?.challengesAndLessons ??
                  `Key execution lessons from ${orgPassLedger.length} logged investor passes and milestone tracking include hardware BOM margin discipline prior to institutional Seed pitches, proactive financial snapshot refreshes (>30-day staleness governance), and documented FX conversion discipline across GCC and European co-investment tranches.`}
              </p>
            </section>

            {/* 10. Next-Quarter Recommendations */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100 print:text-slate-900 border-b border-slate-800/80 pb-1.5">
                10. Next-Quarter Recommendations
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300 print:text-slate-700 list-disc list-inside">
                {(
                  reportNarrative?.nextQuarterRecommendations ?? [
                    'Prioritise emergency bridge capital or pilot prepayments for Critical-runway startups below 3 months.',
                    'Convert soft-circled / Under Discussion tranches through verification gates prior to target close dates.',
                    'Require documented FX rates and conversion dates on all foreign-currency syndicate requests.',
                    'Complete Pass Ledger coaching tasks and re-reviews before scheduling follow-on investor outreach.',
                  ]
                ).map((rec, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {rec}
                  </li>
                ))}
              </ul>
            </section>
          </article>
        </div>
      )}
    </div>
  );
};
