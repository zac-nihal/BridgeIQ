import React, { useMemo } from 'react';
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
import { ArrowRight, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { MetricCard } from '../components/ui/MetricCard';
import { SemanticStatusText, VerificationLabel } from '../components/ui/StatusIndicator';
import { formatDateTime } from '../utils/formatters';
import {
  DEFAULT_RUNWAY_THRESHOLDS,
  computeCapitalLedgerSummary,
  formatCurrencyCompact,
  normaliseRiskLevel,
} from '../utils/proveMetrics';

import { scanDataQuality } from '../utils/dataQuality';
import { DEFAULT_READINESS_THRESHOLDS } from '../utils/readiness';

export const CommandCentrePage: React.FC = () => {
  const {
    activeOrg,
    orgStartups,
    orgInvestors,
    orgMentors,
    orgPartners,
    orgContacts,
    orgRelationships,
    orgMatches,
    orgIntroductions,
    orgFundingRecords,
    orgRunwaySnapshots,
    orgAlerts,
    orgMilestones,
    orgAuditEvents,
    setActivePage,
    setSelectedStartupId,
    acknowledgeAlert,
  } = useBridgeQ();

  const thresholds = activeOrg?.readinessThresholds ?? DEFAULT_READINESS_THRESHOLDS;

  const dataQualityCount = useMemo(
    () =>
      scanDataQuality({
        startups: orgStartups,
        investors: orgInvestors,
        mentors: orgMentors,
        partners: orgPartners,
        contacts: orgContacts,
        relationships: orgRelationships,
      }).length,
    [orgStartups, orgInvestors, orgMentors, orgPartners, orgContacts, orgRelationships]
  );

  const avgReadiness = useMemo(() => {
    if (orgStartups.length === 0) return 0;
    return Math.round(orgStartups.reduce((acc, s) => acc + s.readinessScore, 0) / orgStartups.length);
  }, [orgStartups]);

  const ledgerSummary = useMemo(
    () => computeCapitalLedgerSummary(orgFundingRecords),
    [orgFundingRecords]
  );

  const verifiedCapitalQar =
    ledgerSummary.verifiedCommittedQar + ledgerSummary.verifiedReceivedQar;

  const pendingApprovals = useMemo(
    () =>
      orgIntroductions.filter((i) =>
        ['Identified', 'Match proposed', 'Readiness review'].includes(i.stage)
      ),
    [orgIntroductions]
  );

  const activeCliffAlerts = useMemo(
    () =>
      orgAlerts.filter(
        (a) =>
          !a.acknowledged &&
          (a.category === 'Runway Cliff' ||
            a.category === 'Missed Funding Milestone' ||
            a.category === 'Stale Financial Data')
      ),
    [orgAlerts]
  );

  const readinessChartData = useMemo(
    () =>
      orgStartups.map((s) => ({
        id: s.id,
        name: s.name.length > 18 ? `${s.name.slice(0, 16)}…` : s.name,
        fullName: s.name,
        readiness: s.readinessScore,
        verified: s.verificationStatus === 'verified',
      })),
    [orgStartups]
  );

  const runwayThresholds = activeOrg?.runwayRiskThresholds ?? DEFAULT_RUNWAY_THRESHOLDS;

  const runwayChartData = useMemo(
    () =>
      orgRunwaySnapshots
        .map((r) => {
          const st = orgStartups.find((s) => s.id === r.startupId);
          const risk = normaliseRiskLevel(r.cliffRiskLevel, r.runwayMonths, runwayThresholds);
          return {
            id: r.startupId,
            name: st ? (st.name.length > 16 ? `${st.name.slice(0, 15)}…` : st.name) : r.startupId,
            months: r.runwayMonths ?? 12,
            rawMonths: r.runwayMonths,
            risk,
          };
        })
        .sort((a, b) => a.months - b.months),
    [orgRunwaySnapshots, orgStartups, runwayThresholds]
  );

  const phaseSummary = useMemo(() => {
    const mapDone = orgStartups.filter((s) => s.verificationStatus === 'verified').length;
    const connectSent = orgIntroductions.filter((i) =>
      Boolean(i.approvedBy) ||
      ['Introduction approved', 'Introduction sent', 'Investor meeting', 'Due diligence', 'Investment decision'].includes(i.stage)
    ).length;
    const proveDone = orgMilestones.filter((m) => m.phase === 'PROVE' && m.status === 'Completed').length;
    const proveTotal = orgMilestones.filter((m) => m.phase === 'PROVE').length;
    return {
      map: `${mapDone}/${orgStartups.length} Verified · ${dataQualityCount} Data Quality Flags`,
      connect: `${connectSent} Approved Intros · ${orgMatches.length} Matches`,
      prove: `${activeCliffAlerts.length} Cliff Alerts · ${proveDone}/${proveTotal} Milestones`,
    };
  }, [orgStartups, dataQualityCount, orgIntroductions, orgMatches.length, orgMilestones, activeCliffAlerts.length]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            {activeOrg?.name} · {activeOrg?.activeCohort} · Illustrative Demo Data
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">
            Command Centre
          </h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActivePage('ai-matching')}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 transition-colors whitespace-nowrap"
          >
            Open AI Matching
          </button>
          <button
            type="button"
            onClick={() => setActivePage('introduction-pipeline')}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            Review Approvals ({pendingApprovals.length})
          </button>
        </div>
      </div>

      {/* Three Operating Phases */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActivePage('ecosystem-directory')}
          className="text-left bg-[#111726] border border-slate-800/90 hover:border-blue-500/40 rounded-xl p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-blue-400">Phase 1 · MAP (Days 1–30)</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 transition-colors" />
          </div>
          <div className="text-sm font-semibold text-slate-100 mt-1.5">
            Ecosystem & Readiness Passports
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">{phaseSummary.map}</div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('introduction-pipeline')}
          className="text-left bg-[#111726] border border-slate-800/90 hover:border-violet-500/40 rounded-xl p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-violet-400">Phase 2 · CONNECT (Days 31–60)</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-violet-400 transition-colors" />
          </div>
          <div className="text-sm font-semibold text-slate-100 mt-1.5">
            Mandate Matching & Approved Intros
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">{phaseSummary.connect}</div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('impact-intelligence')}
          className="text-left bg-[#111726] border border-slate-800/90 hover:border-emerald-500/40 rounded-xl p-4 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-emerald-400">Phase 3 · PROVE (Days 61–90)</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-emerald-400 transition-colors" />
          </div>
          <div className="text-sm font-semibold text-slate-100 mt-1.5">
            Cliff Watch & Capital Reporting
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">{phaseSummary.prove}</div>
        </button>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Active Cohort Startups"
          value={orgStartups.length}
          context={`${orgInvestors.length} active investors · ${dataQualityCount} quality flags`}
          onClick={() => setActivePage('ecosystem-directory')}
        />
        <MetricCard
          label="Mean Readiness Score"
          value={`${avgReadiness}/100`}
          context={`${orgStartups.filter((s) => s.readinessScore >= thresholds.investorReadyMin).length} investor-ready (${thresholds.investorReadyMin}+)`}
          onClick={() => setActivePage('startup-readiness')}
        />
        <MetricCard
          label="Awaiting Human Approval"
          value={pendingApprovals.length}
          context={`${orgIntroductions.length} total pipeline introductions`}
          onClick={() => setActivePage('introduction-pipeline')}
        />
        <MetricCard
          label="Verified Capital Mobilised"
          value={formatCurrencyCompact(verifiedCapitalQar, 'QAR')}
          context={`${ledgerSummary.verifiedCommittedCount + ledgerSummary.verifiedReceivedCount} verified closes (Committed + Received)`}
          onClick={() => setActivePage('impact-intelligence')}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Startup Readiness Passports</h2>
              <p className="text-xs text-slate-400 mt-0.5">Weighted score across 6 configurable institutional criteria</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('startup-readiness')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Inspect Rubrics
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={readinessChartData} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="readiness" radius={[4, 4, 0, 0]} maxBarSize={38}>
                  {readinessChartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.readiness >= thresholds.investorReadyMin
                          ? '#3B82F6'
                          : entry.readiness >= thresholds.nearlyReadyMin
                            ? '#8B5CF6'
                            : '#D97706'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Cash Runway Cliff Watch</h2>
              <p className="text-xs text-slate-400 mt-0.5">Months of cash remaining based on verified net burn</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('funding-cliff-watch')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              Manage Cliffs
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={runwayChartData} layout="vertical" margin={{ top: 4, right: 18, left: 16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis type="number" domain={[0, 12]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={118} tick={{ fill: '#CBD5E1', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="months" radius={[0, 4, 4, 0]} maxBarSize={22}>
                  {runwayChartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.risk === 'Critical'
                          ? '#DC2626'
                          : entry.risk === 'Warning'
                            ? '#D97706'
                            : entry.risk === 'Cash-Flow Positive'
                              ? '#3B82F6'
                              : '#16A34A'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Queues: Pending Approvals + Runway Alerts + Audit Trail */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Pending Human Approvals */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Human Approval Gate</h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{pendingApprovals.length} pending</span>
          </div>
          <div className="divide-y divide-slate-800/70 flex-1">
            {pendingApprovals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto mb-2" />
                No introductions awaiting sign-off.
              </div>
            ) : (
              pendingApprovals.map((intro) => {
                const st = orgStartups.find((s) => s.id === intro.startupId);
                const inv = orgInvestors.find((i) => i.id === intro.investorId);
                return (
                  <div key={intro.id} className="p-4 hover:bg-slate-800/30 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-100 truncate">
                        {st?.name ?? intro.startupId} → {inv?.name ?? intro.investorId}
                      </span>
                      <VerificationLabel status={intro.origin === 'ai_suggested' ? 'ai_suggested' : 'verified'} />
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{intro.draftSubject}</p>
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => setActivePage('introduction-pipeline')}
                        className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                      >
                        Review & Sign Off →
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Runway Cliff Alerts */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Runway Cliff Alerts</h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{activeCliffAlerts.length} active</span>
          </div>
          <div className="divide-y divide-slate-800/70 flex-1">
            {activeCliffAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No unacknowledged runway cliff alerts.
              </div>
            ) : (
              activeCliffAlerts.map((alert) => (
                <div key={alert.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <SemanticStatusText
                      tone={alert.severity === 'Critical' ? 'critical' : 'warning'}
                      label={alert.severity}
                    />
                    <button
                      type="button"
                      onClick={() => acknowledgeAlert(alert.id)}
                      className="text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      Acknowledge
                    </button>
                  </div>
                  <p className="text-xs font-medium text-slate-100 mt-1.5">{alert.title}</p>
                  <p className="text-xs text-slate-400 mt-1">{alert.description}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStartupId(alert.startupId);
                      setActivePage('funding-cliff-watch');
                    }}
                    className="mt-2 text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Inspect Runway Snapshot →
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Governance Audit Log */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Recent Audit Events</h2>
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Full Log
            </button>
          </div>
          <div className="divide-y divide-slate-800/70 flex-1">
            {orgAuditEvents.slice(0, 4).map((ev) => (
              <div key={ev.id} className="p-4">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-mono text-slate-300">{ev.action} · {ev.entityType}</span>
                  <span className="font-mono tabular-nums">{formatDateTime(ev.timestamp)}</span>
                </div>
                <div className="text-xs font-medium text-slate-100 mt-1 truncate">{ev.entityLabel}</div>
                <div className="text-xs text-slate-400 mt-0.5 line-clamp-2">{ev.summary}</div>
                <div className="text-[11px] text-slate-500 mt-1">Actor: {ev.actorName}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Silent icons check: keep unused imports clean */}
      {false && <AlertTriangle />}
      {false && <ShieldAlert />}
    </div>
  );
};
