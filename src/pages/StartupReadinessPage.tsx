import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  ClipboardCheck,
  AlertTriangle,
  FileText,
  Plus,
  ShieldCheck,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Modal } from '../components/ui/Modal';
import { VerificationLabel } from '../components/ui/StatusIndicator';
import { aiClient } from '../services/aiClient';
import {
  CriterionKey,
  DocumentRecord,
  ReadinessCriterionDetail,
  ReadinessDomainScores,
} from '../types/domain';
import { createEntityId, formatShortDate, formatUsd } from '../utils/formatters';
import {
  CRITERION_META,
  DEFAULT_READINESS_THRESHOLDS,
  DEFAULT_READINESS_WEIGHTS,
  bandToLegacyTier,
  buildEmptyCriteria,
  computeWeightedReadinessScore,
  getReadinessBand,
} from '../utils/readiness';

function deriveLegacyDomainScores(
  criteria: Record<CriterionKey, ReadinessCriterionDetail>
): ReadinessDomainScores {
  return {
    team: criteria.teamStrength.score,
    productIp: criteria.productTechnology.score,
    marketTraction: Math.round(
      (criteria.marketValidation.score + criteria.businessModelTraction.score) / 2
    ),
    unitEconomics: criteria.financialReadiness.score,
    governanceDataRoom: criteria.fundraisingReadiness.score,
  };
}

export const StartupReadinessPage: React.FC = () => {
  const {
    activeOrgId,
    activeOrg,
    orgStartups,
    orgAssessments,
    orgRunwaySnapshots,
    orgDocuments,
    selectedStartupId,
    setSelectedStartupId,
    saveReadinessAssessment,
    addDocumentRecord,
    currentUser,
    pushToast,
    logAiAuditEvent,
    setActivePage,
  } = useBridgeQ();

  const weights = activeOrg?.readinessWeights ?? DEFAULT_READINESS_WEIGHTS;
  const thresholds = activeOrg?.readinessThresholds ?? DEFAULT_READINESS_THRESHOLDS;

  const activeStartup = useMemo(
    () => orgStartups.find((s) => s.id === selectedStartupId) ?? orgStartups[0] ?? null,
    [orgStartups, selectedStartupId]
  );

  const activeAssessment = useMemo(
    () => (activeStartup ? orgAssessments.find((a) => a.startupId === activeStartup.id) : undefined),
    [orgAssessments, activeStartup]
  );

  const activeRunway = useMemo(
    () => (activeStartup ? orgRunwaySnapshots.find((r) => r.startupId === activeStartup.id) : undefined),
    [orgRunwaySnapshots, activeStartup]
  );

  const startupDocuments = useMemo(
    () =>
      activeStartup
        ? orgDocuments.filter((d) => d.entityType === 'Startup' && d.entityId === activeStartup.id)
        : [],
    [orgDocuments, activeStartup]
  );

  const [aiAssessmentLoading, setAiAssessmentLoading] = useState(false);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);

  // 6-Criteria Editor State
  const [draftCriteria, setDraftCriteria] = useState<Record<CriterionKey, ReadinessCriterionDetail>>(
    () => buildEmptyCriteria(weights)
  );
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [strengthsText, setStrengthsText] = useState('');
  const [weaknessesText, setWeaknessesText] = useState('');
  const [actionsText, setActionsText] = useState('');

  // Inline Task Adder
  const [addingTaskFor, setAddingTaskFor] = useState<CriterionKey | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState(currentUser.name);
  const [newTaskDue, setNewTaskDue] = useState('2026-12-05');

  // Attach Document Modal State
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentRecord['docCategory']>('Pitch Deck');
  const [docSize, setDocSize] = useState('2.4 MB');
  const [docVerified, setDocVerified] = useState(true);

  const effectiveCriteria = useMemo(() => {
    if (activeAssessment?.criteria) return activeAssessment.criteria;
    return buildEmptyCriteria(weights);
  }, [activeAssessment, weights]);

  const computedScore = useMemo(() => {
    if (!activeAssessment) return activeStartup?.readinessScore ?? 0;
    return computeWeightedReadinessScore(activeAssessment.criteria, weights);
  }, [activeAssessment, activeStartup, weights]);

  const activeBand = useMemo(
    () => getReadinessBand(computedScore, thresholds),
    [computedScore, thresholds]
  );

  const openEditor = () => {
    if (!activeStartup) return;
    const base = activeAssessment?.criteria
      ? (JSON.parse(JSON.stringify(activeAssessment.criteria)) as Record<CriterionKey, ReadinessCriterionDetail>)
      : buildEmptyCriteria(weights);
    CRITERION_META.forEach(({ key }) => {
      base[key].weightPercent = weights[key];
    });
    setDraftCriteria(base);
    setEvidenceSummary(activeAssessment?.evidenceSummary ?? '');
    setStrengthsText((activeAssessment?.strengths ?? []).join('\n'));
    setWeaknessesText((activeAssessment?.weaknesses ?? []).join('\n'));
    setActionsText((activeAssessment?.recommendedActions ?? []).join('\n'));
    setEditOpen(true);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStartup) return;
    const overallScore = computeWeightedReadinessScore(draftCriteria, weights);
    const bandLabel = getReadinessBand(overallScore, thresholds);
    const missingEvidenceFlags = CRITERION_META.flatMap(({ key }) => draftCriteria[key].missingDocuments);
    const actions = actionsText.split('\n').map((x) => x.trim()).filter(Boolean);

    await saveReadinessAssessment({
      id: activeAssessment?.id,
      organisationId: activeOrgId,
      startupId: activeStartup.id,
      assessedBy: currentUser.name,
      assessmentDate: new Date().toISOString().slice(0, 10),
      overallScore,
      bandLabel,
      criteria: draftCriteria,
      domainScores: deriveLegacyDomainScores(draftCriteria),
      tierLabel: bandToLegacyTier(bandLabel),
      verificationStatus: 'unverified', // Requires explicit human approval button after edits
      approvedBy: undefined,
      approvedAt: undefined,
      evidenceSummary: evidenceSummary.trim() || 'Programme manager rubric review updated.',
      strengths: strengthsText.split('\n').map((x) => x.trim()).filter(Boolean),
      weaknesses: weaknessesText.split('\n').map((x) => x.trim()).filter(Boolean),
      recommendedActions: actions,
      missingEvidenceFlags,
      keyGaps: actions.length > 0 ? actions : missingEvidenceFlags,
      aiBrief: activeAssessment?.aiBrief,
      recordStatus: 'draft',
    });
    setEditOpen(false);
  };

  const handleApproveVerified = async () => {
    if (!activeStartup || !activeAssessment) return;
    const now = new Date().toISOString();
    const overallScore = computeWeightedReadinessScore(activeAssessment.criteria, weights);
    const bandLabel = getReadinessBand(overallScore, thresholds);
    await saveReadinessAssessment({
      ...activeAssessment,
      overallScore,
      bandLabel,
      tierLabel: bandToLegacyTier(bandLabel),
      verificationStatus: 'verified',
      approvedBy: currentUser.name,
      approvedAt: now,
      recordStatus: 'verified',
    });
  };

  const handleToggleTask = async (criterionKey: CriterionKey, taskId: string) => {
    if (!activeStartup || !activeAssessment) return;
    const updatedCriteria = {
      ...activeAssessment.criteria,
      [criterionKey]: {
        ...activeAssessment.criteria[criterionKey],
        improvementTasks: activeAssessment.criteria[criterionKey].improvementTasks.map((t) =>
          t.id === taskId ? { ...t, completed: !t.completed } : t
        ),
      },
    };
    await saveReadinessAssessment({
      ...activeAssessment,
      criteria: updatedCriteria,
    });
  };

  const handleAddCriterionTask = async (e: React.FormEvent, criterionKey: CriterionKey) => {
    e.preventDefault();
    if (!activeStartup || !activeAssessment || !newTaskTitle.trim()) return;
    const updatedCriteria = {
      ...activeAssessment.criteria,
      [criterionKey]: {
        ...activeAssessment.criteria[criterionKey],
        improvementTasks: [
          ...activeAssessment.criteria[criterionKey].improvementTasks,
          {
            id: createEntityId('tsk'),
            title: newTaskTitle.trim(),
            owner: newTaskOwner.trim() || currentUser.name,
            dueDate: newTaskDue,
            completed: false,
          },
        ],
      },
    };
    await saveReadinessAssessment({
      ...activeAssessment,
      criteria: updatedCriteria,
    });
    setAddingTaskFor(null);
    setNewTaskTitle('');
  };

  const handleRunAiAssessment = async () => {
    if (!activeStartup) return;
    setAiAssessmentLoading(true);
    setAiError(null);
    try {
      const res = await aiClient.generateReadinessAssessment({
        startup: activeStartup,
        documents: startupDocuments,
        runway: activeRunway,
        weights,
      });

      const base = activeAssessment?.criteria
        ? (JSON.parse(JSON.stringify(activeAssessment.criteria)) as Record<CriterionKey, ReadinessCriterionDetail>)
        : buildEmptyCriteria(weights);

      res.criteriaResults.forEach((item) => {
        const k = item.key as CriterionKey;
        if (!base[k]) return;
        base[k] = {
          ...base[k],
          weightPercent: weights[k],
          score: Math.max(0, Math.min(100, Math.round(item.score))),
          aiObservations: item.aiObservations,
          missingDocuments: Array.from(new Set([...(item.missingDocuments ?? [])])),
          improvementTasks:
            item.suggestedTask && !base[k].improvementTasks.some((t) => t.title === item.suggestedTask)
              ? [
                  ...base[k].improvementTasks,
                  {
                    id: createEntityId('tsk'),
                    title: item.suggestedTask,
                    owner: activeStartup.assignedProgrammeManager || currentUser.name,
                    dueDate: '2026-12-05',
                    completed: false,
                  },
                ]
              : base[k].improvementTasks,
        };
      });

      const overallScore = computeWeightedReadinessScore(base, weights);
      const bandLabel = getReadinessBand(overallScore, thresholds);

      await saveReadinessAssessment({
        id: activeAssessment?.id,
        organisationId: activeOrgId,
        startupId: activeStartup.id,
        assessedBy: currentUser.name,
        assessmentDate: new Date().toISOString().slice(0, 10),
        overallScore,
        bandLabel,
        criteria: base,
        domainScores: deriveLegacyDomainScores(base),
        tierLabel: bandToLegacyTier(bandLabel),
        verificationStatus: 'ai_suggested',
        approvedBy: undefined,
        approvedAt: undefined,
        evidenceSummary:
          activeAssessment?.evidenceSummary ||
          `AI-assisted rubric evaluation grounded in ${startupDocuments.length} data room record(s) and stored startup metrics.`,
        strengths: res.strengths,
        weaknesses: res.weaknesses,
        recommendedActions: res.recommendedActions,
        missingEvidenceFlags: res.missingEvidenceFlags,
        keyGaps: res.recommendedActions,
        aiBrief: activeAssessment?.aiBrief,
        recordStatus: 'draft',
      });

      await logAiAuditEvent(
        'ReadinessAssessment',
        activeStartup.id,
        activeStartup.name,
        `Generated 6-criteria AI readiness assessment (${overallScore}/100 · ${bandLabel}); awaiting human verification.`
      );
      pushToast('info', `AI assessment generated for ${activeStartup.name}. Review evidence and approve to verify.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI assessment failed.';
      setAiError(msg);
      pushToast('error', msg);
    } finally {
      setAiAssessmentLoading(false);
    }
  };

  const handleGenerateBrief = async () => {
    if (!activeStartup) return;
    setAiBriefLoading(true);
    setAiError(null);
    try {
      const brief = await aiClient.generateReadinessBrief({
        startup: activeStartup,
        assessment: activeAssessment,
        runway: activeRunway,
      });
      const base = activeAssessment?.criteria ?? buildEmptyCriteria(weights);
      const overallScore = activeAssessment?.overallScore ?? computeWeightedReadinessScore(base, weights);
      const bandLabel = getReadinessBand(overallScore, thresholds);
      await saveReadinessAssessment({
        id: activeAssessment?.id,
        organisationId: activeOrgId,
        startupId: activeStartup.id,
        assessedBy: activeAssessment?.assessedBy ?? currentUser.name,
        assessmentDate: activeAssessment?.assessmentDate ?? new Date().toISOString().slice(0, 10),
        overallScore,
        bandLabel,
        criteria: base,
        domainScores: activeAssessment?.domainScores ?? deriveLegacyDomainScores(base),
        tierLabel: bandToLegacyTier(bandLabel),
        verificationStatus: activeAssessment?.verificationStatus ?? activeStartup.verificationStatus,
        approvedBy: activeAssessment?.approvedBy,
        approvedAt: activeAssessment?.approvedAt,
        evidenceSummary: activeAssessment?.evidenceSummary ?? activeStartup.summary,
        strengths: activeAssessment?.strengths ?? [],
        weaknesses: activeAssessment?.weaknesses ?? [],
        recommendedActions: activeAssessment?.recommendedActions ?? [],
        missingEvidenceFlags: activeAssessment?.missingEvidenceFlags ?? [],
        keyGaps: activeAssessment?.keyGaps ?? [],
        aiBrief: {
          executiveSummary: brief.executiveSummary,
          strengths: brief.strengths,
          criticalGaps: brief.criticalGaps,
          recommendedNextStep: brief.recommendedNextStep,
          generatedAt: brief.generatedAt,
        },
        recordStatus: activeAssessment?.recordStatus ?? 'active',
      });
      await logAiAuditEvent(
        'ReadinessAssessment',
        activeStartup.id,
        activeStartup.name,
        'Generated AI-assisted investor readiness executive brief.'
      );
      pushToast('success', `AI Executive Brief generated for ${activeStartup.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI readiness brief.';
      setAiError(msg);
      pushToast('error', msg);
    } finally {
      setAiBriefLoading(false);
    }
  };

  const handleAttachDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStartup || !docTitle.trim()) return;
    await addDocumentRecord({
      organisationId: activeOrgId,
      entityType: 'Startup',
      entityId: activeStartup.id,
      title: docTitle.trim(),
      docCategory,
      verificationStatus: docVerified ? 'verified' : 'unverified',
      lastReviewedBy: currentUser.name,
      fileSizeLabel: docSize.trim() || '1.2 MB',
      recordStatus: docVerified ? 'verified' : 'active',
    });
    setDocModalOpen(false);
    setDocTitle('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Phase 1 · MAP · 6-Criteria Weighted Startup Readiness Passports
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">Startup Readiness</h1>
        </div>
        {activeStartup && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className="h-9 px-3 rounded-lg border border-slate-800 hover:border-slate-700 text-xs text-slate-300 hover:bg-slate-800/60"
            >
              Configure Weights
            </button>
            <button
              type="button"
              onClick={handleRunAiAssessment}
              disabled={aiAssessmentLoading}
              className="h-9 px-3.5 rounded-lg border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-xs font-medium text-violet-200 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiAssessmentLoading ? 'Evaluating Data...' : 'Run AI-Assisted Assessment'}</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateBrief}
              disabled={aiBriefLoading}
              className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>{aiBriefLoading ? 'Drafting Brief...' : 'AI Brief'}</span>
            </button>
            <button
              type="button"
              onClick={openEditor}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Score Criteria</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Startup Selector */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden self-start">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Cohort Ventures ({orgStartups.length})</span>
            <span className="font-mono text-[11px] text-slate-500">
              {thresholds.investorReadyMin}+ Investor-ready
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {orgStartups.map((s) => {
              const selected = activeStartup?.id === s.id;
              const ass = orgAssessments.find((a) => a.startupId === s.id);
              const score = ass ? computeWeightedReadinessScore(ass.criteria, weights) : s.readinessScore;
              const band = getReadinessBand(score, thresholds);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedStartupId(s.id);
                    setAiError(null);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-3 ${
                    selected ? 'bg-indigo-500/12' : 'hover:bg-slate-800/35'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100 truncate">{s.name}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {s.stage} · {band}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                      {score}/100
                    </div>
                    <div className="mt-0.5">
                      <VerificationLabel status={ass?.verificationStatus ?? s.verificationStatus} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 6-Criteria Passport */}
        <div className="lg:col-span-2 space-y-4">
          {activeStartup ? (
            <>
              {/* Human Approval Gate Banner if not verified */}
              {activeAssessment && activeAssessment.verificationStatus !== 'verified' && (
                <div className="bg-amber-950/25 border border-amber-600/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-amber-200">
                        Human Reviewer Approval Required Before Marking Verified
                      </div>
                      <p className="text-amber-200/80 mt-0.5">
                        Current status is <span className="font-mono">{activeAssessment.verificationStatus}</span>. Confirm supporting data room evidence and approve to certify this Startup Readiness Passport.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApproveVerified}
                    className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Approve & Mark Verified</span>
                  </button>
                </div>
              )}

              {aiError && (
                <div className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-4 text-xs text-rose-200">
                  {aiError}
                </div>
              )}

              {/* Passport Header Card */}
              <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800/80">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <VerificationLabel status={activeAssessment?.verificationStatus ?? activeStartup.verificationStatus} />
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        Assessed {formatShortDate(activeAssessment?.assessmentDate)} by {activeAssessment?.assessedBy ?? 'Pending'}
                      </span>
                      {activeAssessment?.approvedBy && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-emerald-400">
                            Approved by {activeAssessment.approvedBy} ({formatShortDate(activeAssessment.approvedAt)})
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-xl font-semibold text-slate-50 mt-1.5">{activeStartup.name}</h2>
                    <p className="text-xs text-slate-400 mt-1">{activeStartup.summary}</p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-xs text-slate-400">Weighted Score</div>
                    <div className="text-3xl font-mono font-semibold text-slate-50 tabular-nums mt-0.5">
                      {computedScore}
                      <span className="text-base text-slate-500">/100</span>
                    </div>
                    <div className="text-xs font-medium text-blue-400 mt-0.5">{activeBand}</div>
                  </div>
                </div>

                {/* Financial & Venture Context */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-800/80 text-xs">
                  <div>
                    <div className="text-slate-400">Target Raise</div>
                    <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5">
                      {formatUsd(activeStartup.targetRaiseUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Revenue (ARR)</div>
                    <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5">
                      {formatUsd(activeStartup.arrUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Runway</div>
                    <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5">
                      {activeRunway
                        ? activeRunway.runwayMonths === null
                          ? 'N/A (CF+)'
                          : `${activeRunway.runwayMonths}m`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Documents</div>
                    <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5">
                      {startupDocuments.length} attached
                    </div>
                  </div>
                </div>

                {/* Overall Strengths / Weaknesses / Missing Evidence / Actions */}
                {activeAssessment && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-xs">
                    <div className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-1.5">
                      <div className="font-semibold text-emerald-300">Key Strengths</div>
                      {activeAssessment.strengths.length === 0 ? (
                        <p className="text-slate-500">None logged yet.</p>
                      ) : (
                        <ul className="space-y-1 text-slate-300 list-disc list-inside">
                          {activeAssessment.strengths.map((s, idx) => <li key={idx}>{s}</li>)}
                        </ul>
                      )}
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-1.5">
                      <div className="font-semibold text-amber-300">Weaknesses & Missing Evidence</div>
                      {activeAssessment.weaknesses.length === 0 && activeAssessment.missingEvidenceFlags.length === 0 ? (
                        <p className="text-slate-400 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>No missing evidence flags.</span>
                        </p>
                      ) : (
                        <ul className="space-y-1 text-slate-300 list-disc list-inside">
                          {activeAssessment.weaknesses.map((w, idx) => <li key={`w-${idx}`}>{w}</li>)}
                          {activeAssessment.missingEvidenceFlags.map((m, idx) => (
                            <li key={`m-${idx}`} className="text-rose-300">Missing evidence: {m}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 6 Configurable Criteria Cards */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <h3 className="font-semibold text-slate-200">
                    6 Weighted Readiness Criteria (Configured Sum: 100%)
                  </h3>
                  <span className="text-slate-400">
                    Bands: {thresholds.investorReadyMin}+ Investor-ready · {thresholds.nearlyReadyMin}+ Nearly ready · {thresholds.needsImprovementMin}+ Needs improvement
                  </span>
                </div>

                {CRITERION_META.map(({ key, label }) => {
                  const detail = effectiveCriteria[key];
                  const weight = weights[key];
                  return (
                    <div key={key} className="bg-[#111726] border border-slate-800/90 rounded-xl p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-100">{label}</span>
                          <span className="font-mono text-[11px] text-indigo-300">Weight {weight}%</span>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                          {detail.score}/100
                        </span>
                      </div>

                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${detail.score}%`,
                            backgroundColor:
                              detail.score >= thresholds.investorReadyMin
                                ? '#3B82F6'
                                : detail.score >= thresholds.nearlyReadyMin
                                  ? '#8B5CF6'
                                  : detail.score >= thresholds.needsImprovementMin
                                    ? '#D97706'
                                    : '#DC2626',
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div>
                          <div className="text-[11px] font-medium text-slate-400">Reviewer Notes</div>
                          <p className="text-slate-200 mt-0.5 leading-relaxed">
                            {detail.reviewerNotes || 'No human reviewer notes recorded yet.'}
                          </p>
                          {detail.supportingEvidence.length > 0 && (
                            <div className="mt-2">
                              <div className="text-[11px] font-medium text-emerald-400">Supporting Evidence</div>
                              <ul className="text-slate-300 list-disc list-inside mt-0.5">
                                {detail.supportingEvidence.map((ev, i) => <li key={i}>{ev}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          {detail.aiObservations && (
                            <div className="p-2.5 rounded-lg bg-violet-950/20 border border-violet-500/25">
                              <div className="text-[11px] font-medium text-violet-300">AI Observation (Advisory)</div>
                              <p className="text-slate-300 mt-0.5 leading-relaxed">{detail.aiObservations}</p>
                            </div>
                          )}
                          {detail.missingDocuments.length > 0 && (
                            <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/25">
                              <div className="text-[11px] font-medium text-rose-300">Missing Documents</div>
                              <ul className="text-rose-200/90 list-disc list-inside mt-0.5">
                                {detail.missingDocuments.map((md, i) => <li key={i}>{md}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Improvement Tasks */}
                      <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-slate-400">
                            Improvement Tasks ({detail.improvementTasks.filter((t) => t.completed).length}/{detail.improvementTasks.length})
                          </span>
                          {activeAssessment && (
                            <button
                              type="button"
                              onClick={() => setAddingTaskFor((prev) => (prev === key ? null : key))}
                              className="text-[11px] text-blue-400 hover:text-blue-300"
                            >
                              + Add Task
                            </button>
                          )}
                        </div>

                        {detail.improvementTasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => handleToggleTask(key, task.id)}
                            className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0D1322] hover:bg-slate-800/60"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              {task.completed ? (
                                <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Square className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className={task.completed ? 'line-through text-slate-500 truncate' : 'text-slate-200 truncate'}>
                                {task.title}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {task.owner} · {task.dueDate}
                            </span>
                          </button>
                        ))}

                        {addingTaskFor === key && (
                          <form onSubmit={(e) => handleAddCriterionTask(e, key)} className="flex flex-wrap gap-2 pt-1">
                            <input
                              required
                              value={newTaskTitle}
                              onChange={(e) => setNewTaskTitle(e.target.value)}
                              placeholder="Improvement task title..."
                              className="flex-1 min-w-[180px] h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                            />
                            <input
                              value={newTaskOwner}
                              onChange={(e) => setNewTaskOwner(e.target.value)}
                              placeholder="Owner"
                              className="w-32 h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                            />
                            <input
                              type="date"
                              value={newTaskDue}
                              onChange={(e) => setNewTaskDue(e.target.value)}
                              className="h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                            />
                            <button type="submit" className="h-8 px-3 rounded bg-indigo-600 text-white font-medium">
                              Add
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Linked Data Room Documents */}
              <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>Verified Data Room Documents ({startupDocuments.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocModalOpen(true)}
                    className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Attach Document</span>
                  </button>
                </div>
                {startupDocuments.length === 0 ? (
                  <p className="text-amber-300">No documents attached — AI assessment will explicitly penalise missing data room evidence.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {startupDocuments.map((doc) => (
                      <div key={doc.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-100 truncate">{doc.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {doc.docCategory} · {doc.fileSizeLabel} · {doc.lastReviewedBy}
                          </div>
                        </div>
                        <VerificationLabel status={doc.verificationStatus} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* AI-Suggested Brief Panel */}
              {activeAssessment?.aiBrief && (
                <div className="bg-[#111726] border border-violet-500/30 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <VerificationLabel status="ai_suggested" />
                    <span className="font-mono text-slate-500">
                      Generated {formatShortDate(activeAssessment.aiBrief.generatedAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed">{activeAssessment.aiBrief.executiveSummary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <div className="font-semibold text-slate-200 mb-1">Evidence-Backed Strengths</div>
                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                        {activeAssessment.aiBrief.strengths.map((s, idx) => <li key={idx}>{s}</li>)}
                      </ul>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-200 mb-1">Critical Gaps Before Outreach</div>
                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                        {activeAssessment.aiBrief.criticalGaps.map((g, idx) => <li key={idx}>{g}</li>)}
                      </ul>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-800/80 text-slate-200">
                    <span className="font-semibold text-violet-300">Recommended Next Step: </span>
                    {activeAssessment.aiBrief.recommendedNextStep}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-8 text-center text-xs text-slate-400">
              No startups in this organisation yet. Add a startup in Ecosystem Directory first.
            </div>
          )}
        </div>
      </div>

      {/* 6-Criteria Rubric Editor Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Score 6 Readiness Criteria · ${activeStartup?.name ?? ''}`}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSaveEditor} className="space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-[#0B0F19] border border-slate-800 flex items-center justify-between">
            <span className="text-slate-300">Live Weighted Preview Score</span>
            <span className="font-mono text-sm font-semibold text-indigo-300">
              {computeWeightedReadinessScore(draftCriteria, weights)}/100 ·{' '}
              {getReadinessBand(computeWeightedReadinessScore(draftCriteria, weights), thresholds)}
            </span>
          </div>

          <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
            {CRITERION_META.map(({ key, label }) => {
              const item = draftCriteria[key];
              return (
                <div key={key} className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-100">
                      {label} <span className="font-mono text-indigo-300">({weights[key]}%)</span>
                    </span>
                    <span className="font-mono text-slate-100">{item.score}/100</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={item.score}
                    onChange={(e) =>
                      setDraftCriteria((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], score: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-indigo-500"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-400 mb-1">Reviewer Notes</label>
                      <input
                        value={item.reviewerNotes}
                        onChange={(e) =>
                          setDraftCriteria((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], reviewerNotes: e.target.value },
                          }))
                        }
                        className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Missing Documents (comma separated)</label>
                      <input
                        value={item.missingDocuments.join(', ')}
                        onChange={(e) =>
                          setDraftCriteria((prev) => ({
                            ...prev,
                            [key]: {
                              ...prev[key],
                              missingDocuments: e.target.value.split(',').map((x) => x.trim()).filter(Boolean),
                            },
                          }))
                        }
                        className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Evidence Summary</label>
            <textarea
              rows={2}
              value={evidenceSummary}
              onChange={(e) => setEvidenceSummary(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Strengths (one per line)</label>
              <textarea
                rows={2}
                value={strengthsText}
                onChange={(e) => setStrengthsText(e.target.value)}
                className="w-full p-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Weaknesses (one per line)</label>
              <textarea
                rows={2}
                value={weaknessesText}
                onChange={(e) => setWeaknessesText(e.target.value)}
                className="w-full p-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Recommended Actions</label>
              <textarea
                rows={2}
                value={actionsText}
                onChange={(e) => setActionsText(e.target.value)}
                className="w-full p-2 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setEditOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">
              Cancel
            </button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
              Save Draft for Review
            </button>
          </div>
        </form>
      </Modal>

      {/* Attach Document Modal */}
      <Modal open={docModalOpen} onClose={() => setDocModalOpen(false)} title={`Attach Data Room Document · ${activeStartup?.name ?? ''}`}>
        <form onSubmit={handleAttachDoc} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 mb-1">Document Title *</label>
            <input
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. Seed Pitch Deck v3 (Nov 2026)"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Category</label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as DocumentRecord['docCategory'])}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                <option value="Pitch Deck">Pitch Deck</option>
                <option value="Financial Model">Financial Model</option>
                <option value="Cap Table">Cap Table</option>
                <option value="IP Filing">IP Filing</option>
                <option value="Impact Report">Impact Report</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">File Size Label</label>
              <input
                value={docSize}
                onChange={(e) => setDocSize(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={docVerified}
              onChange={(e) => setDocVerified(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>Document contents verified by programme manager</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setDocModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Attach Document</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
