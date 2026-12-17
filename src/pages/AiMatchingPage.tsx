import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  GitPullRequestArrow,
  X,
  Check,
  SlidersHorizontal,
  ScanSearch,
  AlertTriangle,
  Route,
  RotateCcw,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Modal } from '../components/ui/Modal';
import { VerificationLabel } from '../components/ui/StatusIndicator';
import { aiClient } from '../services/aiClient';
import { Match, MatchingFactorWeights } from '../types/domain';
import { formatUsd } from '../utils/formatters';
import {
  DEFAULT_MATCHING_WEIGHTS,
  MATCH_FACTOR_META,
  computeDeterministicMatch,
} from '../utils/matching';

export const AiMatchingPage: React.FC = () => {
  const {
    activeOrg,
    activeOrgId,
    orgStartups,
    orgInvestors,
    orgMandates,
    orgAssessments,
    orgRelationships,
    orgMatches,
    orgPassLedger,
    orgContacts,
    updateMatchingWeights,
    addOrUpdateMatch,
    updateMatchStatus,
    stageIntroductionFromMatch,
    setActivePage,
    pushToast,
    logAiAuditEvent,
  } = useBridgeQ();

  const configuredWeights = activeOrg?.matchingWeights ?? DEFAULT_MATCHING_WEIGHTS;

  const [statusFilter, setStatusFilter] = useState<'ALL' | Match['status']>('ALL');
  const [startupFilter, setStartupFilter] = useState('ALL');
  const [investorFilter, setInvestorFilter] = useState('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');

  const [selectedStartupId, setSelectedStartupId] = useState(orgStartups[0]?.id ?? '');
  const [selectedMandateId, setSelectedMandateId] = useState(orgMandates[0]?.id ?? '');
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [batchScanning, setBatchScanning] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [weightsOpen, setWeightsOpen] = useState(false);
  const [draftWeights, setDraftWeights] = useState<MatchingFactorWeights>(configuredWeights);

  const sectorOptions = useMemo(
    () => Array.from(new Set(orgStartups.map((s) => s.sector))),
    [orgStartups]
  );

  const filteredMatches = useMemo(
    () =>
      orgMatches
        .filter((m) => {
          if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
          if (startupFilter !== 'ALL' && m.startupId !== startupFilter) return false;
          if (investorFilter !== 'ALL' && m.investorId !== investorFilter) return false;
          if (sectorFilter !== 'ALL') {
            const st = orgStartups.find((s) => s.id === m.startupId);
            if (st?.sector !== sectorFilter) return false;
          }
          return true;
        })
        .sort((a, b) => b.fitScore - a.fitScore),
    [orgMatches, statusFilter, startupFilter, investorFilter, sectorFilter, orgStartups]
  );

  const weightSum = useMemo(
    () => Object.values(draftWeights).reduce((acc, val) => acc + (Number(val) || 0), 0),
    [draftWeights]
  );

  const handleOpenWeights = () => {
    setDraftWeights({ ...configuredWeights });
    setWeightsOpen(true);
  };

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weightSum !== 100) {
      pushToast('error', `Factor weights must sum to 100% (currently ${weightSum}%).`);
      return;
    }
    await updateMatchingWeights(draftWeights);
    // Re-score existing matches deterministically using updated weights
    for (const m of orgMatches) {
      const startup = orgStartups.find((s) => s.id === m.startupId);
      const investor = orgInvestors.find((i) => i.id === m.investorId);
      const mandate = orgMandates.find((mn) => mn.id === m.mandateId);
      if (!startup || !investor || !mandate) continue;
      const assessment = orgAssessments.find((a) => a.startupId === startup.id);
      const det = computeDeterministicMatch({
        startup,
        investor,
        mandate,
        assessment,
        relationships: orgRelationships,
        weights: draftWeights,
        passRecords: orgPassLedger,
      });
      await addOrUpdateMatch({
        ...m,
        fitScore: det.fitScore,
        factorScores: det.factorScores,
        matchedRequirements: det.matchedRequirements,
        mismatches: det.mismatches,
        missingInformation: det.missingInformation,
        warmIntroRoute: det.warmIntroRoute,
      });
    }
    setWeightsOpen(false);
  };

  const handleDeterministicPairScore = async (e: React.FormEvent) => {
    e.preventDefault();
    const startup = orgStartups.find((s) => s.id === selectedStartupId);
    const mandate = orgMandates.find((m) => m.id === selectedMandateId);
    const investor = mandate ? orgInvestors.find((i) => i.id === mandate.investorId) : undefined;
    if (!startup || !mandate || !investor) return;

    setAiError(null);
    const assessment = orgAssessments.find((a) => a.startupId === startup.id);
    const det = computeDeterministicMatch({
      startup,
      investor,
      mandate,
      assessment,
      relationships: orgRelationships,
      weights: configuredWeights,
      passRecords: orgPassLedger,
    });

    await addOrUpdateMatch({
      organisationId: activeOrgId,
      startupId: startup.id,
      investorId: investor.id,
      mandateId: mandate.id,
      fitScore: det.fitScore,
      factorScores: det.factorScores,
      matchedRequirements: det.matchedRequirements,
      mismatches: det.mismatches,
      missingInformation: det.missingInformation,
      aiExplanation: det.naturalLanguageExplanation,
      warmIntroRoute: det.warmIntroRoute,
      origin: 'human_curated',
      verificationStatus: 'verified',
      rationale: det.naturalLanguageExplanation,
      evidenceRefs: det.evidenceRefs,
      risks: det.risks,
      status: 'New',
      recordStatus: 'active',
    });
    pushToast('success', `Deterministic match computed: ${det.fitScore}/100 for ${startup.name} ↔ ${investor.name}.`);
  };

  const handleBatchScan = async () => {
    setBatchScanning(true);
    setAiError(null);
    let createdOrUpdated = 0;
    try {
      for (const startup of orgStartups) {
        const assessment = orgAssessments.find((a) => a.startupId === startup.id);
        for (const mandate of orgMandates) {
          const investor = orgInvestors.find((i) => i.id === mandate.investorId);
          if (!investor) continue;
          const det = computeDeterministicMatch({
            startup,
            investor,
            mandate,
            assessment,
            relationships: orgRelationships,
            weights: configuredWeights,
            passRecords: orgPassLedger,
          });
          if (det.fitScore >= 68) {
            const existing = orgMatches.find(
              (m) => m.startupId === startup.id && m.investorId === investor.id
            );
            await addOrUpdateMatch({
              id: existing?.id,
              organisationId: activeOrgId,
              startupId: startup.id,
              investorId: investor.id,
              mandateId: mandate.id,
              fitScore: det.fitScore,
              factorScores: det.factorScores,
              matchedRequirements: det.matchedRequirements,
              mismatches: det.mismatches,
              missingInformation: det.missingInformation,
              aiExplanation: existing?.aiExplanation ?? det.naturalLanguageExplanation,
              suggestedNextActions: existing?.suggestedNextActions,
              warmIntroRoute: det.warmIntroRoute,
              origin: existing?.origin ?? 'human_curated',
              verificationStatus: existing?.verificationStatus ?? 'verified',
              rationale: det.naturalLanguageExplanation,
              evidenceRefs: det.evidenceRefs.length > 0 ? det.evidenceRefs : existing?.evidenceRefs ?? [],
              risks: det.risks,
              status: existing?.status ?? 'New',
              recordStatus: existing?.recordStatus ?? 'active',
            });
            createdOrUpdated += 1;
          }
        }
      }
      pushToast('success', `Cohort × Mandate deterministic scan complete (${createdOrUpdated} qualified matches >= 68).`);
    } finally {
      setBatchScanning(false);
    }
  };

  const handleExplainWithAi = async (match: Match) => {
    const startup = orgStartups.find((s) => s.id === match.startupId);
    const investor = orgInvestors.find((i) => i.id === match.investorId);
    const mandate = orgMandates.find((m) => m.id === match.mandateId);
    if (!startup || !investor || !mandate) return;

    setAiLoadingId(match.id);
    setAiError(null);
    try {
      const assessment = orgAssessments.find((a) => a.startupId === startup.id);
      const det = computeDeterministicMatch({
        startup,
        investor,
        mandate,
        assessment,
        relationships: orgRelationships,
        weights: configuredWeights,
        passRecords: orgPassLedger,
      });

      const analysis = await aiClient.generateMatchAnalysis({
        startup,
        assessment,
        investor,
        mandate,
        deterministicResult: det,
      });

      // Deterministic score (det.fitScore) is strictly preserved; Gemini only supplies explanation + next actions
      await addOrUpdateMatch({
        ...match,
        fitScore: det.fitScore,
        factorScores: det.factorScores,
        matchedRequirements: det.matchedRequirements,
        mismatches: det.mismatches,
        missingInformation: det.missingInformation,
        warmIntroRoute: det.warmIntroRoute,
        aiExplanation: analysis.explanation,
        suggestedNextActions: analysis.suggestedNextActions,
        evidenceRefs: analysis.evidenceRefs,
        risks: analysis.risks,
        origin: 'ai_suggested',
        verificationStatus: 'ai_suggested',
      });
      await logAiAuditEvent(
        'Match',
        match.id,
        `${startup.name} ↔ ${investor.name}`,
        `Generated AI explanation & next actions atop deterministic score (${det.fitScore}/100).`
      );
      pushToast('success', `AI explanation generated for ${startup.name} ↔ ${investor.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run AI explanation.';
      setAiError(msg);
      pushToast('error', msg);
    } finally {
      setAiLoadingId(null);
    }
  };

  const handleStageIntro = async (match: Match) => {
    const startup = orgStartups.find((s) => s.id === match.startupId);
    const investor = orgInvestors.find((i) => i.id === match.investorId);
    const contact = investor ? orgContacts.find((c) => c.id === investor.primaryContactId) : undefined;
    const subject = `Intro Request: ${startup?.name ?? 'Venture'} (${formatUsd(startup?.targetRaiseUsd ?? 0)} ${startup?.stage ?? ''})`;
    const body = `Hi ${contact?.fullName.split(' ')[0] ?? 'there'} — Sharing a qualified match from our cohort: ${startup?.name} (${startup?.sector}, ${formatUsd(startup?.arrUsd ?? 0)} ARR, Readiness ${startup?.readinessScore ?? '—'}/100). ${match.aiExplanation || match.rationale} Would you be open to a 25-minute intro call?`;
    await stageIntroductionFromMatch(match, subject, body);
  };

  const factorStatusColor = (status: 'Matched' | 'Partial' | 'Mismatch' | 'Missing Data') => {
    if (status === 'Matched') return 'text-emerald-400';
    if (status === 'Partial') return 'text-amber-400';
    if (status === 'Missing Data') return 'text-violet-300';
    return 'text-rose-400';
  };

  const factorBarColor = (status: 'Matched' | 'Partial' | 'Mismatch' | 'Missing Data') => {
    if (status === 'Matched') return 'bg-emerald-500';
    if (status === 'Partial') return 'bg-amber-500';
    if (status === 'Missing Data') return 'bg-violet-500';
    return 'bg-rose-500';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Phase 2 · CONNECT · Deterministic Weighted Matching & AI Explanation
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">AI Matching</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenWeights}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Configure Weights</span>
          </button>
          <button
            type="button"
            onClick={handleBatchScan}
            disabled={batchScanning}
            className="h-9 px-3.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-xs font-medium text-indigo-200 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>{batchScanning ? 'Scanning Cohort...' : 'Scan Cohort × Mandates'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('introduction-pipeline')}
            className="h-9 px-4 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <GitPullRequestArrow className="w-3.5 h-3.5" />
            <span>Introduction Pipeline</span>
          </button>
        </div>
      </div>

      {/* Pair Evaluator Bar */}
      <form
        onSubmit={handleDeterministicPairScore}
        className="bg-[#111726] border border-slate-800/90 rounded-xl p-4 flex flex-col lg:flex-row lg:items-end gap-3"
      >
        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-medium text-slate-400 mb-1">Startup Venture</label>
          <select
            value={selectedStartupId}
            onChange={(e) => setSelectedStartupId(e.target.value)}
            className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100"
          >
            {orgStartups.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.stage} · {formatUsd(s.targetRaiseUsd)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-medium text-slate-400 mb-1">Investor Mandate</label>
          <select
            value={selectedMandateId}
            onChange={(e) => setSelectedMandateId(e.target.value)}
            className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100"
          >
            {orgMandates.map((m) => {
              const inv = orgInvestors.find((i) => i.id === m.investorId);
              return (
                <option key={m.id} value={m.id}>
                  {inv?.name ?? m.investorId} — {m.title}
                </option>
              );
            })}
          </select>
        </div>

        <button
          type="submit"
          disabled={!selectedStartupId || !selectedMandateId}
          className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <ScanSearch className="w-3.5 h-3.5" />
          <span>Score Pair (Deterministic)</span>
        </button>
      </form>

      {aiError && (
        <div className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-3.5 text-xs text-rose-200">
          {aiError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#111726] border border-slate-800/90 rounded-lg overflow-x-auto">
          {(['ALL', 'New', 'Shortlisted', 'Queued for Intro', 'Dismissed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {st === 'ALL' ? `All (${orgMatches.length})` : st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            aria-label="Filter matches by sector"
            className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-slate-200"
          >
            <option value="ALL">All Sectors</option>
            {sectorOptions.map((sec) => (
              <option key={sec} value={sec}>{sec}</option>
            ))}
          </select>
          <select
            value={startupFilter}
            onChange={(e) => setStartupFilter(e.target.value)}
            aria-label="Filter matches by startup"
            className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-slate-200"
          >
            <option value="ALL">All Startups</option>
            {orgStartups.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            value={investorFilter}
            onChange={(e) => setInvestorFilter(e.target.value)}
            aria-label="Filter matches by investor"
            className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-slate-200"
          >
            <option value="ALL">All Investors</option>
            {orgInvestors.map((i) => (
              <option key={i.id} value={i.id}>{i.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Matches List */}
      <div className="space-y-4">
        {filteredMatches.length === 0 ? (
          <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-10 text-center text-xs text-slate-400">
            No matches under this filter. Score a startup × mandate pair above or run a cohort scan.
          </div>
        ) : (
          filteredMatches.map((match) => {
            const startup = orgStartups.find((s) => s.id === match.startupId);
            const investor = orgInvestors.find((i) => i.id === match.investorId);
            const mandate = orgMandates.find((m) => m.id === match.mandateId);
            const assessment = startup ? orgAssessments.find((a) => a.startupId === startup.id) : undefined;

            // Compute live deterministic breakdown if legacy record lacks factorScores
            const liveDet =
              startup && investor && mandate
                ? computeDeterministicMatch({
                    startup,
                    investor,
                    mandate,
                    assessment,
                    relationships: orgRelationships,
                    weights: configuredWeights,
                    passRecords: orgPassLedger,
                  })
                : null;

            const factorScores = match.factorScores ?? liveDet?.factorScores ?? [];
            const matchedReqs = match.matchedRequirements ?? liveDet?.matchedRequirements ?? [];
            const mismatches = match.mismatches ?? liveDet?.mismatches ?? [];
            const missingInfo = match.missingInformation ?? liveDet?.missingInformation ?? [];
            const warmRoute = match.warmIntroRoute ?? liveDet?.warmIntroRoute;
            const passConflict = liveDet?.priorPassConflict;

            return (
              <div
                key={match.id}
                className="bg-[#111726] border border-slate-800/90 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <VerificationLabel
                        status={match.origin === 'ai_suggested' ? 'ai_suggested' : 'verified'}
                      />
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-300">State: {match.status}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{mandate?.title ?? 'Mandate'}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-100">
                      {startup?.name ?? match.startupId} ↔ {investor?.name ?? match.investorId}
                    </h2>
                    <p className="text-xs text-slate-200 leading-relaxed max-w-4xl">
                      {match.aiExplanation || match.rationale}
                    </p>
                    {warmRoute && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-blue-300 pt-0.5">
                        <Route className="w-3.5 h-3.5" />
                        <span>Warm Intro Route: {warmRoute}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Deterministic Fit</div>
                      <div className="text-2xl font-mono font-semibold text-slate-50 tabular-nums">
                        {match.fitScore}
                        <span className="text-xs text-slate-500">/100</span>
                      </div>
                    </div>
                  </div>
                </div>

                {passConflict && (
                  <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-700/50 text-xs text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Pass Ledger Conflict: </span>
                      {investor?.name} declined on {passConflict.declinedDate} ({passConflict.rejectionReason}). A formal Re-Review in Pass Ledger is required before dispatching another introduction.
                    </div>
                  </div>
                )}

                {/* 8-Factor Breakdown */}
                {factorScores.length > 0 && (
                  <div className="pt-3 border-t border-slate-800/80">
                    <div className="text-[11px] font-medium text-slate-400 mb-2.5">
                      8-Factor Compatibility Breakdown (Configurable Weights · Deterministic)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                      {factorScores.map((f) => (
                        <div
                          key={f.key}
                          className="p-2.5 rounded-lg bg-[#0D1322] border border-slate-800/90 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-300 font-medium truncate" title={f.label}>
                              {f.label}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                              {f.weightPercent}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${factorBarColor(f.status)}`}
                              style={{ width: `${Math.max(4, Math.min(100, f.score))}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={factorStatusColor(f.status)}>{f.status}</span>
                            <span className="font-mono text-slate-200 tabular-nums">{f.score}/100</span>
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-2" title={f.detail}>
                            {f.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Matched Requirements, Mismatches, Missing Info & Next Actions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80 text-xs">
                  <div>
                    <div className="font-medium text-emerald-300 mb-1.5">Matched Requirements</div>
                    {matchedReqs.length === 0 ? (
                      <div className="text-slate-500">None flagged</div>
                    ) : (
                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                        {matchedReqs.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-amber-300 mb-1.5">Mismatches & Risks</div>
                    {mismatches.length === 0 && match.risks.length === 0 ? (
                      <div className="text-slate-500">No material mismatches</div>
                    ) : (
                      <ul className="space-y-1 text-amber-200/90 list-disc list-inside">
                        {[...mismatches, ...match.risks].slice(0, 4).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-violet-300 mb-1.5">
                      Missing Information & Next Actions
                    </div>
                    <ul className="space-y-1 text-slate-300 list-disc list-inside">
                      {missingInfo.map((item, idx) => (
                        <li key={`miss-${idx}`} className="text-rose-300/90">
                          Missing: {item}
                        </li>
                      ))}
                      {(match.suggestedNextActions ?? []).map((act, idx) => (
                        <li key={`act-${idx}`}>{act}</li>
                      ))}
                      {missingInfo.length === 0 && (match.suggestedNextActions ?? []).length === 0 && (
                        <li className="text-slate-500 list-none">Run AI explanation for tailored prep steps</li>
                      )}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">
                    Deterministic score cannot be overridden by AI · 5-check Introduction Gate required before sending
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExplainWithAi(match)}
                      disabled={aiLoadingId === match.id}
                      className="h-8 px-3 rounded-lg border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-violet-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {aiLoadingId === match.id ? 'Explaining...' : 'Explain & Suggest Actions (AI)'}
                      </span>
                    </button>
                    {match.status !== 'Queued for Intro' && (
                      <button
                        type="button"
                        onClick={() => handleStageIntro(match)}
                        className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <GitPullRequestArrow className="w-3.5 h-3.5" />
                        <span>Stage to Intro Pipeline</span>
                      </button>
                    )}
                    {match.status === 'New' && (
                      <button
                        type="button"
                        onClick={() => updateMatchStatus(match.id, 'Shortlisted')}
                        className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Shortlist</span>
                      </button>
                    )}
                    {match.status !== 'Dismissed' && match.status !== 'Queued for Intro' && (
                      <button
                        type="button"
                        onClick={() => updateMatchStatus(match.id, 'Dismissed')}
                        className="h-8 px-3 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-400 inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Configurable Weights Modal */}
      <Modal
        open={weightsOpen}
        onClose={() => setWeightsOpen(false)}
        title="Configure Matching Factor Weights"
        subtitle="Deterministic compatibility formula across 8 weighted factors (must sum to 100%)"
      >
        <form onSubmit={handleSaveWeights} className="space-y-4 text-xs">
          <div className="space-y-2.5">
            {MATCH_FACTOR_META.map((meta) => (
              <div key={meta.key} className="flex items-center justify-between gap-4">
                <label className="text-slate-200 flex-1">{meta.label}</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draftWeights[meta.key]}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({
                        ...prev,
                        [meta.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-20 h-8 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono text-right"
                  />
                  <span className="text-slate-400">%</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setDraftWeights({ ...DEFAULT_MATCHING_WEIGHTS })}
              className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <div className="font-mono text-xs">
              Total Weight:{' '}
              <span className={weightSum === 100 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                {weightSum}%
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWeightsOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={weightSum !== 100}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium disabled:opacity-50"
            >
              Save & Re-Score Cohort
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
