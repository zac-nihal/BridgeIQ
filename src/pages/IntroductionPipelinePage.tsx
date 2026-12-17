import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Columns3,
  Copy,
  FileWarning,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { SemanticStatusText, VerificationLabel } from '../components/ui/StatusIndicator';
import { aiClient } from '../services/aiClient';
import {
  FollowUpActivity,
  GateCheckStatus,
  Introduction,
  IntroductionStage,
  PassCoachingTask,
  PassRecord,
} from '../types/domain';
import { formatDateTime, formatShortDate } from '../utils/formatters';
import { evaluateIntroductionGate, GateEvaluationResult } from '../utils/introductionGate';
import { FollowUpAutomationAlert, scanFollowUpAlerts } from '../utils/followUpAutomation';

const PIPELINE_STAGES: IntroductionStage[] = [
  'Identified',
  'Match proposed',
  'Readiness review',
  'Introduction approved',
  'Introduction sent',
  'Investor meeting',
  'Due diligence',
  'Investment decision',
  'Closed / Passed',
];

const PRE_GATE_STAGES: IntroductionStage[] = ['Identified', 'Match proposed', 'Readiness review'];

type PipelineSubTab = 'kanban' | 'table' | 'pass-ledger' | 'follow-ups';

export const IntroductionPipelinePage: React.FC = () => {
  const {
    activeOrg,
    activeOrgId,
    orgStartups,
    orgInvestors,
    orgContacts,
    orgMandates,
    orgMatches,
    orgAssessments,
    orgDocuments,
    orgIntroductions,
    orgPassLedger,
    orgFollowUps,
    currentUser,
    createIntroduction,
    approveIntroductionWithGate,
    updateIntroductionDetails,
    recordInvestorPass,
    togglePassCoachingTask,
    completePassReReview,
    advanceIntroductionStage,
    addFollowUpActivity,
    logAiAuditEvent,
    pushToast,
  } = useBridgeQ();

  const [subTab, setSubTab] = useState<PipelineSubTab>('kanban');

  // Module F Filters: programme/cohort, sector, investor, startup, owner, stage
  const [cohortFilter, setCohortFilter] = useState('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [investorFilter, setInvestorFilter] = useState('ALL');
  const [startupFilter, setStartupFilter] = useState('ALL');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [stageFilter, setStageFilter] = useState<'ALL' | IntroductionStage>('ALL');

  const cohortOptions = useMemo(
    () => Array.from(new Set(orgStartups.map((s) => s.cohort).filter(Boolean))),
    [orgStartups]
  );
  const sectorOptions = useMemo(
    () => Array.from(new Set(orgStartups.map((s) => s.sector).filter(Boolean))),
    [orgStartups]
  );
  const ownerOptions = useMemo(
    () => Array.from(new Set(orgIntroductions.map((i) => i.assignedOwner).filter(Boolean))),
    [orgIntroductions]
  );

  const filteredIntros = useMemo(
    () =>
      orgIntroductions.filter((intro) => {
        if (stageFilter !== 'ALL' && intro.stage !== stageFilter) return false;
        if (investorFilter !== 'ALL' && intro.investorId !== investorFilter) return false;
        if (startupFilter !== 'ALL' && intro.startupId !== startupFilter) return false;
        if (ownerFilter !== 'ALL' && intro.assignedOwner !== ownerFilter) return false;
        const st = orgStartups.find((s) => s.id === intro.startupId);
        if (cohortFilter !== 'ALL' && st?.cohort !== cohortFilter) return false;
        if (sectorFilter !== 'ALL' && st?.sector !== sectorFilter) return false;
        return true;
      }),
    [orgIntroductions, stageFilter, investorFilter, startupFilter, ownerFilter, cohortFilter, sectorFilter, orgStartups]
  );

  const followUpAlerts = useMemo(
    () =>
      scanFollowUpAlerts({
        introductions: filteredIntros,
        followUps: orgFollowUps,
        startups: orgStartups,
        investors: orgInvestors,
      }),
    [filteredIntros, orgFollowUps, orgStartups, orgInvestors]
  );

  const filteredPassLedger = useMemo(
    () =>
      orgPassLedger.filter((p) => {
        if (investorFilter !== 'ALL' && p.investorId !== investorFilter) return false;
        if (startupFilter !== 'ALL' && p.startupId !== startupFilter) return false;
        const st = orgStartups.find((s) => s.id === p.startupId);
        if (cohortFilter !== 'ALL' && st?.cohort !== cohortFilter) return false;
        if (sectorFilter !== 'ALL' && st?.sector !== sectorFilter) return false;
        return true;
      }),
    [orgPassLedger, investorFilter, startupFilter, cohortFilter, sectorFilter, orgStartups]
  );

  // Module C: 5-Check Introduction Gate modal state
  const [gateIntro, setGateIntro] = useState<Introduction | null>(null);
  const [gateEval, setGateEval] = useState<GateEvaluationResult | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [warningsAck, setWarningsAck] = useState(false);
  const [overrideExpanded, setOverrideExpanded] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [sendImmediately, setSendImmediately] = useState(true);
  const [aiDrafting, setAiDrafting] = useState(false);

  // Detail & Activity Drawer state
  const [detailIntroId, setDetailIntroId] = useState<string | null>(null);
  const detailIntro = useMemo(
    () => orgIntroductions.find((i) => i.id === detailIntroId) ?? null,
    [orgIntroductions, detailIntroId]
  );
  const [dMeetingDate, setDMeetingDate] = useState('');
  const [dNextFollowUp, setDNextFollowUp] = useState('');
  const [dOwner, setDOwner] = useState('');
  const [dOutcome, setDOutcome] = useState<NonNullable<Introduction['outcome']>>('Pending');
  const [dMeetingNotes, setDMeetingNotes] = useState('');
  const [dFeedback, setDFeedback] = useState('');
  const [fupType, setFupType] = useState<FollowUpActivity['activityType']>('Partner Call');
  const [fupSummary, setFupSummary] = useState('');

  // Stage New Intro modal state
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [nStartupId, setNStartupId] = useState(orgStartups[0]?.id ?? '');
  const [nInvestorId, setNInvestorId] = useState(orgInvestors[0]?.id ?? '');
  const [nStage, setNStage] = useState<IntroductionStage>('Readiness review');
  const [nSubject, setNSubject] = useState('');
  const [nBody, setNBody] = useState('');

  // Module E: Record Investor Pass modal state
  const [passIntro, setPassIntro] = useState<Introduction | null>(null);
  const [pReason, setPReason] = useState('');
  const [pFeedback, setPFeedback] = useState('');
  const [pRevisitDate, setPRevisitDate] = useState('2027-01-15');
  const [pTask1, setPTask1] = useState('');
  const [pTask1Owner, setPTask1Owner] = useState('');
  const [pTask2, setPTask2] = useState('');

  // Module E: Pass Re-Review modal state
  const [reReviewPass, setReReviewPass] = useState<PassRecord | null>(null);
  const [reReviewNotes, setReReviewNotes] = useState('');

  // Module F: AI Follow-Up Email Review modal state
  const [followUpAlertModal, setFollowUpAlertModal] = useState<FollowUpAutomationAlert | null>(null);
  const [fupEmailSubject, setFupEmailSubject] = useState('');
  const [fupEmailBody, setFupEmailBody] = useState('');
  const [fupNextDate, setFupNextDate] = useState('2026-11-22');
  const [fupAiLoading, setFupAiLoading] = useState(false);

  const openIntroductionGate = (intro: Introduction) => {
    const startup = orgStartups.find((s) => s.id === intro.startupId);
    const investor = orgInvestors.find((i) => i.id === intro.investorId);
    const match = orgMatches.find((m) => m.id === intro.matchId);
    const mandate = match ? orgMandates.find((m) => m.id === match.mandateId) : undefined;
    const assessment = orgAssessments.find((a) => a.startupId === intro.startupId);

    if (startup && investor) {
      const evaluation = evaluateIntroductionGate({
        startup,
        investor,
        mandate,
        match,
        assessment,
        documents: orgDocuments,
        passRecords: orgPassLedger,
      });
      setGateEval(evaluation);
    } else {
      setGateEval(null);
    }

    setGateIntro(intro);
    setEditSubject(intro.draftSubject);
    setEditBody(intro.draftBody);
    setApprovalNotes(intro.approvalNotes || 'Verified 5-check Introduction Gate and double-opt-in copy.');
    setWarningsAck(false);
    setOverrideExpanded(false);
    setOverrideReason('');
    setSendImmediately(true);
  };

  const openDetailDrawer = (intro: Introduction) => {
    setDetailIntroId(intro.id);
    setDMeetingDate(intro.meetingDate ?? '');
    setDNextFollowUp(intro.nextFollowUpDate ?? '');
    setDOwner(intro.assignedOwner);
    setDOutcome(intro.outcome ?? 'Pending');
    setDMeetingNotes(intro.meetingNotes ?? '');
    setDFeedback(intro.investorFeedback ?? '');
    setFupSummary('');
  };

  const openPassModal = (intro: Introduction) => {
    const startup = orgStartups.find((s) => s.id === intro.startupId);
    setPassIntro(intro);
    setPReason('');
    setPFeedback('');
    setPRevisitDate('2027-01-15');
    setPTask1('Address investor unit-economics or traction feedback');
    setPTask1Owner(startup?.assignedProgrammeManager ?? currentUser.name);
    setPTask2('');
  };

  const handleAiRewriteDraft = async () => {
    if (!gateIntro) return;
    const startup = orgStartups.find((s) => s.id === gateIntro.startupId);
    const investor = orgInvestors.find((i) => i.id === gateIntro.investorId);
    const contact = orgContacts.find((c) => c.id === gateIntro.contactId);
    const match = orgMatches.find((m) => m.id === gateIntro.matchId);
    if (!startup || !investor) return;

    setAiDrafting(true);
    try {
      const draft = await aiClient.generateIntroDraft({ startup, investor, contact, match });
      setEditSubject(draft.subjectLine);
      setEditBody(draft.bodyText);
      await logAiAuditEvent(
        'Introduction',
        gateIntro.id,
        `${startup.name} → ${investor.name}`,
        'Refreshed double-opt-in introduction email draft via AI for human review.'
      );
      pushToast('success', 'AI draft refreshed. Human verification required before dispatch.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to draft introduction.');
    } finally {
      setAiDrafting(false);
    }
  };

  const handleConfirmGateApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gateIntro || !gateEval) return;
    if (gateEval.overallStatus === 'WARNING' && !warningsAck) {
      pushToast('error', 'Please acknowledge the Gate warning(s) before approving.');
      return;
    }
    if (gateEval.overallStatus === 'BLOCKED' && (!overrideExpanded || !overrideReason.trim())) {
      pushToast('error', 'A BLOCKED gate requires a documented human override reason.');
      return;
    }
    await approveIntroductionWithGate({
      introId: gateIntro.id,
      gateSnapshot: {
        evaluatedAt: gateEval.evaluatedAt,
        overallStatus: gateEval.overallStatus,
        checks: gateEval.checks,
        overrideUsed: gateEval.overallStatus === 'BLOCKED',
        warningsAcknowledged: warningsAck,
      },
      approvalNotes,
      updatedSubject: editSubject,
      updatedBody: editBody,
      overrideReason: gateEval.overallStatus === 'BLOCKED' ? overrideReason : undefined,
      markSentImmediately: sendImmediately,
    });
    setGateIntro(null);
  };

  const handleSaveIntroDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailIntro) return;
    await updateIntroductionDetails(detailIntro.id, {
      meetingDate: dMeetingDate || undefined,
      nextFollowUpDate: dNextFollowUp || undefined,
      assignedOwner: dOwner.trim() || detailIntro.assignedOwner,
      outcome: dOutcome,
      meetingNotes: dMeetingNotes.trim() || undefined,
      investorFeedback: dFeedback.trim() || undefined,
    });
  };

  const handleLogFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailIntro || !fupSummary.trim()) return;
    await addFollowUpActivity({
      organisationId: activeOrgId,
      introductionId: detailIntro.id,
      startupId: detailIntro.startupId,
      investorId: detailIntro.investorId,
      activityType: fupType,
      summary: fupSummary.trim(),
      ownerName: currentUser.name,
      activityDate: new Date().toISOString().slice(0, 10),
      recordStatus: 'active',
    });
    setFupSummary('');
  };

  const handleCreateIntro = async (e: React.FormEvent) => {
    e.preventDefault();
    const investor = orgInvestors.find((i) => i.id === nInvestorId);
    const startup = orgStartups.find((s) => s.id === nStartupId);
    if (!startup || !investor) return;

    const passConflict = orgPassLedger.find(
      (p) => p.startupId === startup.id && p.investorId === investor.id && !p.reReviewCompleted
    );
    if (passConflict) {
      pushToast(
        'error',
        `Pass Ledger block: ${investor.name} passed on ${passConflict.declinedDate}. Complete Re-Review in Pass Ledger first.`
      );
      return;
    }

    await createIntroduction({
      organisationId: activeOrgId,
      startupId: startup.id,
      investorId: investor.id,
      contactId: investor.primaryContactId,
      assignedOwner: startup.assignedProgrammeManager || currentUser.name,
      introducedDate: new Date().toISOString().slice(0, 10),
      stage: nStage,
      draftSubject: nSubject.trim() || `Warm Intro: ${startup.name} (${startup.stage})`,
      draftBody: nBody.trim() || `Introducing ${startup.name} (${startup.sector}) for your mandate review.`,
      origin: 'human_curated',
      nextFollowUpDate: new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
      outcome: 'Pending',
      recordStatus: 'active',
    });
    setNewModalOpen(false);
  };

  const handleConfirmPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passIntro || !pReason.trim() || !pFeedback.trim()) return;
    const tasks: Array<Omit<PassCoachingTask, 'id'>> = [];
    if (pTask1.trim()) {
      tasks.push({
        title: pTask1.trim(),
        owner: pTask1Owner.trim() || currentUser.name,
        dueDate: pRevisitDate || '2026-12-15',
        completed: false,
      });
    }
    if (pTask2.trim()) {
      tasks.push({
        title: pTask2.trim(),
        owner: currentUser.name,
        dueDate: pRevisitDate || '2026-12-15',
        completed: false,
      });
    }
    await recordInvestorPass({
      introductionId: passIntro.id,
      rejectionReason: pReason.trim(),
      investorFeedback: pFeedback.trim(),
      coachingTasks: tasks,
      revisitDate: pRevisitDate || undefined,
    });
    setPassIntro(null);
  };

  const handleConfirmReReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reReviewPass || !reReviewNotes.trim()) return;
    await completePassReReview(reReviewPass.id, reReviewNotes);
    setReReviewPass(null);
    setReReviewNotes('');
  };

  const openFollowUpDraftModal = async (alert: FollowUpAutomationAlert) => {
    setFollowUpAlertModal(alert);
    setFupEmailSubject(alert.suggestedSubject);
    setFupEmailBody(
      `Hi,\n\nChecking in regarding ${alert.startupName} (${alert.alertType.toLowerCase()}). Let us know if you need any updated materials or would like to confirm next steps.\n\nBest regards,\n${currentUser.name}`
    );
    setFupNextDate('2026-11-22');

    const intro = orgIntroductions.find((i) => i.id === alert.introductionId);
    const startup = orgStartups.find((s) => s.id === alert.startupId);
    const investor = orgInvestors.find((i) => i.id === alert.investorId);
    const contact = investor ? orgContacts.find((c) => c.id === investor.primaryContactId) : undefined;
    if (!intro || !startup || !investor) return;

    setFupAiLoading(true);
    try {
      const res = await aiClient.generateFollowUpDraft({
        startup,
        investor,
        contact,
        introduction: intro,
        alertType: alert.alertType,
        followUps: orgFollowUps.filter((f) => f.introductionId === intro.id),
      });
      setFupEmailSubject(res.subjectLine);
      setFupEmailBody(res.bodyText);
      await logAiAuditEvent(
        'FollowUpDraft',
        intro.id,
        `${startup.name} → ${investor.name}`,
        `Generated AI suggested follow-up email for ${alert.alertType} (human review required).`
      );
    } catch {
      // Keep fallback template silently if GEMINI_API_KEY is absent; toast notifies user
      pushToast('info', 'Loaded structured template; configure GEMINI_API_KEY for AI customisation.');
    } finally {
      setFupAiLoading(false);
    }
  };

  const handleLogSuggestedFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpAlertModal) return;
    await addFollowUpActivity({
      organisationId: activeOrgId,
      introductionId: followUpAlertModal.introductionId,
      startupId: followUpAlertModal.startupId,
      investorId: followUpAlertModal.investorId,
      activityType: 'Email Follow-up',
      summary: `Human-reviewed follow-up logged (${followUpAlertModal.alertType}): "${fupEmailSubject}"`,
      ownerName: currentUser.name,
      activityDate: '2026-11-15',
      recordStatus: 'active',
    });
    await updateIntroductionDetails(followUpAlertModal.introductionId, {
      nextFollowUpDate: fupNextDate,
    });
    setFollowUpAlertModal(null);
  };

  const gateStatusStyle = (status: GateCheckStatus) => {
    if (status === 'PASS') return 'text-emerald-400 border-emerald-500/40 bg-emerald-950/25';
    if (status === 'WARNING') return 'text-amber-300 border-amber-500/40 bg-amber-950/25';
    return 'text-rose-300 border-rose-500/40 bg-rose-950/30';
  };

  const stageTone = (stage: IntroductionStage): 'nominal' | 'warning' | 'critical' | 'accent' => {
    if (PRE_GATE_STAGES.includes(stage)) return 'warning';
    if (stage === 'Closed / Passed') return 'critical';
    if (['Due diligence', 'Investment decision', 'Introduction approved'].includes(stage)) return 'nominal';
    return 'accent';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Phase 2 · CONNECT · {activeOrg?.name} · 9-Stage Deal Flow, Gate & Pass Ledger
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">
            Introduction Pipeline
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNStartupId(orgStartups[0]?.id ?? '');
              setNInvestorId(orgInvestors[0]?.id ?? '');
              setNStage('Readiness review');
              setNSubject('');
              setNBody('');
              setNewModalOpen(true);
            }}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Stage Introduction</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#111726] border border-slate-800/90 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('kanban')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'kanban' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Kanban Board ({filteredIntros.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('table')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Table View</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pass-ledger')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'pass-ledger' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <FileWarning className="w-3.5 h-3.5" />
            <span>Pass Ledger ({filteredPassLedger.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('follow-ups')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'follow-ups' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Follow-Up Alerts ({followUpAlerts.length})</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Pre-Gate: {filteredIntros.filter((i) => PRE_GATE_STAGES.includes(i.stage)).length} · Active:{' '}
          {filteredIntros.filter((i) => !PRE_GATE_STAGES.includes(i.stage) && i.stage !== 'Closed / Passed').length} ·
          Closed/Passed: {filteredIntros.filter((i) => i.stage === 'Closed / Passed').length}
        </div>
      </div>

      {/* Multi-Criteria Filters (Programme/Cohort, Sector, Investor, Startup, Owner, Status) */}
      <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 text-xs">
        <select
          value={cohortFilter}
          onChange={(e) => setCohortFilter(e.target.value)}
          aria-label="Filter by programme cohort"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All Programmes</option>
          {cohortOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          aria-label="Filter by sector"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All Sectors</option>
          {sectorOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={investorFilter}
          onChange={(e) => setInvestorFilter(e.target.value)}
          aria-label="Filter by investor"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All Investors</option>
          {orgInvestors.map((i) => (
            <option key={i.id} value={i.id}>{i.name}</option>
          ))}
        </select>

        <select
          value={startupFilter}
          onChange={(e) => setStartupFilter(e.target.value)}
          aria-label="Filter by startup"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All Startups</option>
          {orgStartups.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>

        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          aria-label="Filter by assigned owner"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All Owners</option>
          {ownerOptions.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as 'ALL' | IntroductionStage)}
          aria-label="Filter by introduction stage"
          className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
        >
          <option value="ALL">All 9 Stages</option>
          {PIPELINE_STAGES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {/* VIEW 1: 9-STAGE KANBAN BOARD */}
      {subTab === 'kanban' && (
        <div className="overflow-x-auto pb-3">
          <div className="grid grid-flow-col auto-cols-[270px] gap-3 min-w-max">
            {PIPELINE_STAGES.map((stage, idx) => {
              const cards = filteredIntros.filter((i) => i.stage === stage);
              const isPreGate = PRE_GATE_STAGES.includes(stage);
              return (
                <div
                  key={stage}
                  className="bg-[#0D1322] border border-slate-800/90 rounded-xl flex flex-col min-h-[420px]"
                >
                  <div className="px-3.5 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-slate-500">Stage {idx + 1}</div>
                      <div className="text-xs font-semibold text-slate-100 truncate">{stage}</div>
                    </div>
                    <span className="font-mono text-xs text-slate-300 bg-slate-800/90 px-2 py-0.5 rounded tabular-nums">
                      {cards.length}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1">
                    {cards.length === 0 ? (
                      <div className="text-[11px] text-slate-600 text-center py-8">No introductions</div>
                    ) : (
                      cards.map((intro) => {
                        const startup = orgStartups.find((s) => s.id === intro.startupId);
                        const investor = orgInvestors.find((i) => i.id === intro.investorId);
                        const prevCount = orgFollowUps.filter((f) => f.introductionId === intro.id).length;

                        return (
                          <div
                            key={intro.id}
                            className="bg-[#111726] border border-slate-800 hover:border-slate-700 rounded-lg p-3 space-y-2 text-xs transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-medium text-slate-100 leading-snug">
                                {startup?.name ?? intro.startupId}
                              </div>
                              {intro.matchScore !== undefined && (
                                <span className="font-mono text-[11px] text-blue-300 tabular-nums shrink-0">
                                  {intro.matchScore}/100
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              → {investor?.name ?? intro.investorId}
                            </div>
                            <div className="text-[11px] text-slate-500 space-y-0.5">
                              <div>Owner: {intro.assignedOwner}</div>
                              <div className="font-mono tabular-nums">
                                Date: {formatShortDate(intro.introducedDate)} · Next: {formatShortDate(intro.nextFollowUpDate)}
                              </div>
                              <div>
                                Activities: {prevCount} · Outcome: {intro.outcome ?? 'Pending'}
                              </div>
                            </div>

                            {intro.gateSnapshot?.overrideUsed && (
                              <div className="text-[11px] text-amber-300">Gate Override Recorded</div>
                            )}

                            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                              {isPreGate && (
                                <button
                                  type="button"
                                  onClick={() => openIntroductionGate(intro)}
                                  className="h-7 px-2.5 rounded bg-indigo-600 hover:bg-indigo-500 text-[11px] font-medium text-white inline-flex items-center gap-1"
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  <span>Intro Gate</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDetailDrawer(intro)}
                                className="h-7 px-2.5 rounded border border-slate-700 hover:bg-slate-800 text-[11px] text-slate-200"
                              >
                                Details
                              </button>
                              {stage !== 'Closed / Passed' && (
                                <button
                                  type="button"
                                  onClick={() => openPassModal(intro)}
                                  className="h-7 px-2 rounded border border-slate-800 hover:border-rose-800 text-[11px] text-slate-400 hover:text-rose-300"
                                >
                                  Pass
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: TABLE VIEW */}
      {subTab === 'table' && (
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1322] border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Startup</th>
                  <th className="py-3 px-4 font-medium">Investor</th>
                  <th className="py-3 px-4 font-medium">Fit Score</th>
                  <th className="py-3 px-4 font-medium">Owner</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Current Stage</th>
                  <th className="py-3 px-4 font-medium">Activities / Follow-up</th>
                  <th className="py-3 px-4 font-medium">Feedback / Outcome</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredIntros.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      No introductions match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredIntros.map((intro) => {
                    const startup = orgStartups.find((s) => s.id === intro.startupId);
                    const investor = orgInvestors.find((i) => i.id === intro.investorId);
                    const acts = orgFollowUps.filter((f) => f.introductionId === intro.id);
                    const isPreGate = PRE_GATE_STAGES.includes(intro.stage);

                    return (
                      <tr key={intro.id} className="hover:bg-slate-800/25">
                        <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                          {startup?.name ?? intro.startupId}
                        </td>
                        <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                          {investor?.name ?? intro.investorId}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-200 tabular-nums">
                          {intro.matchScore !== undefined ? `${intro.matchScore}/100` : '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{intro.assignedOwner}</td>
                        <td className="py-3 px-4 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                          {formatShortDate(intro.introducedDate)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <SemanticStatusText tone={stageTone(intro.stage)} label={intro.stage} />
                        </td>
                        <td className="py-3 px-4 text-slate-400">
                          <div>{acts.length} logged</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            Next: {formatShortDate(intro.nextFollowUpDate)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-300 max-w-[220px]">
                          <div className="font-medium text-slate-200">{intro.outcome ?? 'Pending'}</div>
                          {intro.investorFeedback && (
                            <div className="text-[11px] text-slate-400 truncate" title={intro.investorFeedback}>
                              {intro.investorFeedback}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isPreGate && (
                              <button
                                type="button"
                                onClick={() => openIntroductionGate(intro)}
                                className="h-7 px-2.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                              >
                                Intro Gate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openDetailDrawer(intro)}
                              className="h-7 px-2.5 rounded border border-slate-700 hover:bg-slate-800 text-slate-200"
                            >
                              Details
                            </button>
                            {intro.stage !== 'Closed / Passed' && (
                              <button
                                type="button"
                                onClick={() => openPassModal(intro)}
                                className="h-7 px-2.5 rounded border border-slate-800 hover:border-rose-800 text-slate-400 hover:text-rose-300"
                              >
                                Record Pass
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: PASS LEDGER (MODULE E) */}
      {subTab === 'pass-ledger' && (
        <div className="space-y-4">
          {filteredPassLedger.length === 0 ? (
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-10 text-center text-xs text-slate-400">
              No declined introductions recorded in the Pass Ledger.
            </div>
          ) : (
            filteredPassLedger.map((pass) => {
              const startup = orgStartups.find((s) => s.id === pass.startupId);
              const investor = orgInvestors.find((i) => i.id === pass.investorId);
              return (
                <div
                  key={pass.id}
                  className="bg-[#111726] border border-slate-800/90 rounded-xl p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <SemanticStatusText
                          tone={pass.reReviewCompleted ? 'nominal' : 'warning'}
                          label={
                            pass.reReviewCompleted
                              ? 'Re-Review Completed (Unlocked)'
                              : 'Duplicate Intro Blocked Pending Re-Review'
                          }
                        />
                        <span className="text-slate-600">·</span>
                        <span className="font-mono text-slate-400">
                          Declined {formatShortDate(pass.declinedDate)}
                        </span>
                        {pass.revisitDate && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="font-mono text-blue-300">
                              Revisit {formatShortDate(pass.revisitDate)}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100 mt-1.5">
                        {startup?.name ?? pass.startupId} ↔ {investor?.name ?? pass.investorId}
                      </h3>
                      <div className="text-rose-300 font-medium mt-1">
                        Rejection Reason: {pass.rejectionReason}
                      </div>
                    </div>

                    {!pass.reReviewCompleted ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReReviewPass(pass);
                          setReReviewNotes('');
                        }}
                        className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium inline-flex items-center gap-1.5 shrink-0"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Complete Re-Review</span>
                      </button>
                    ) : (
                      <div className="text-right text-[11px] text-emerald-400">
                        <div>Re-reviewed by {pass.reReviewedBy}</div>
                        <div className="font-mono text-slate-400">{formatDateTime(pass.reReviewedAt)}</div>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-slate-400 mb-1">Investor Feedback</div>
                    <p className="text-slate-200 leading-relaxed">{pass.investorFeedback}</p>
                    {pass.reReviewNotes && (
                      <div className="mt-2 p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-700/40 text-emerald-200">
                        Re-review notes: {pass.reReviewNotes}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-slate-300 font-medium mb-2">
                      Assigned Startup Coaching Tasks ({pass.coachingTasks.filter((t) => t.completed).length}/
                      {pass.coachingTasks.length} completed)
                    </div>
                    {pass.coachingTasks.length === 0 ? (
                      <div className="text-slate-500">No coaching tasks assigned.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {pass.coachingTasks.map((task) => (
                          <label
                            key={task.id}
                            className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#0D1322] border border-slate-800 cursor-pointer hover:border-slate-700"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={task.completed}
                                onChange={() => togglePassCoachingTask(pass.id, task.id)}
                                className="accent-emerald-500"
                              />
                              <span
                                className={
                                  task.completed ? 'line-through text-slate-500' : 'text-slate-200'
                                }
                              >
                                {task.title}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                              {task.owner} · Due {formatShortDate(task.dueDate)}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 4: FOLLOW-UP AUTOMATION ALERTS (MODULE F) */}
      {subTab === 'follow-ups' && (
        <div className="space-y-3">
          {followUpAlerts.length === 0 ? (
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-10 text-center text-xs text-slate-400">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto mb-2" />
              All active introductions are within follow-up SLA targets.
            </div>
          ) : (
            followUpAlerts.map((alert) => {
              const intro = orgIntroductions.find((i) => i.id === alert.introductionId);
              return (
                <div
                  key={alert.id}
                  className="bg-[#111726] border border-slate-800/90 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <SemanticStatusText
                        tone={
                          alert.severity === 'High'
                            ? 'critical'
                            : alert.severity === 'Medium'
                              ? 'warning'
                              : 'accent'
                        }
                        label={`${alert.alertType} (${alert.severity})`}
                      />
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">Owner: {alert.ownerName}</span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-slate-400">Ref Date: {alert.dueOrLastDate}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-100">
                      {alert.startupName} → {alert.investorName}
                    </div>
                    <p className="text-slate-300">{alert.summary}</p>
                    <div className="text-[11px] text-slate-500">Recommended: {alert.suggestedAction}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openFollowUpDraftModal(alert)}
                      className="h-8 px-3.5 rounded-lg border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-violet-200 font-medium inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Draft Follow-Up (AI)</span>
                    </button>
                    {intro && (
                      <button
                        type="button"
                        onClick={() => openDetailDrawer(intro)}
                        className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
                      >
                        Open Record
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MODULE C: 5-CHECK INTRODUCTION GATE & HUMAN APPROVAL MODAL */}
      <Modal
        open={Boolean(gateIntro)}
        onClose={() => setGateIntro(null)}
        title="5-Check Introduction Gate & Approval"
        subtitle="Mandatory pre-flight verification before external investor introduction dispatch"
        maxWidthClass="max-w-3xl"
      >
        {gateIntro && (
          <form onSubmit={handleConfirmGateApproval} className="space-y-4 text-xs">
            {/* Gate Header Banner */}
            {gateEval && (
              <div className="p-3.5 rounded-xl bg-[#0D1322] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    {gateEval.overallStatus === 'PASS' ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    ) : gateEval.overallStatus === 'WARNING' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-rose-400" />
                    )}
                    <span>Introduction Gate Result: {gateEval.overallStatus}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    Reviewer: {currentUser.name} ({currentUser.role})
                  </span>
                </div>

                {/* 5 Checks */}
                <div className="space-y-2">
                  {gateEval.checks.map((chk) => (
                    <div
                      key={chk.key}
                      className={`p-2.5 rounded-lg border ${gateStatusStyle(chk.status)}`}
                    >
                      <div className="flex items-center justify-between gap-2 font-medium">
                        <span>{chk.label}</span>
                        <span className="font-mono">{chk.status}</span>
                      </div>
                      <p className="text-slate-200 mt-1">{chk.explanation}</p>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono">{chk.evidence}</div>
                    </div>
                  ))}
                </div>

                {gateEval.overallStatus === 'WARNING' && (
                  <label className="flex items-start gap-2 pt-2 border-t border-slate-800 text-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={warningsAck}
                      onChange={(e) => setWarningsAck(e.target.checked)}
                      className="mt-0.5 accent-amber-500"
                    />
                    <span>
                      I have reviewed the Gate warning(s) above and confirm that this introduction should proceed.
                    </span>
                  </label>
                )}

                {gateEval.overallStatus === 'BLOCKED' && (
                  <div className="pt-2 border-t border-rose-800/60 space-y-2">
                    <div className="text-rose-300 font-medium">
                      This introduction is BLOCKED and cannot be sent under standard policy.
                    </div>
                    {!overrideExpanded ? (
                      <button
                        type="button"
                        onClick={() => setOverrideExpanded(true)}
                        className="h-8 px-3 rounded-lg border border-amber-500/50 bg-amber-500/10 text-amber-200 font-medium"
                      >
                        Initiate Human Review & Override
                      </button>
                    ) : (
                      <div className="p-3 rounded-lg bg-[#0B0F19] border border-amber-600/40 space-y-2">
                        <div className="text-amber-300 font-medium">
                          Human Override Audit Record — Actor: {currentUser.name} ({currentUser.role}) · Timestamp recorded on save
                        </div>
                        <textarea
                          required
                          rows={2}
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Mandatory override justification (e.g. off-system founder update verified, syndicate partner pre-cleared)..."
                          className="w-full p-2.5 rounded-lg bg-[#111726] border border-slate-700 text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Draft Review */}
            <div className="flex items-center justify-between pt-1">
              <div className="font-semibold text-slate-200">Introduction Copy & Sign-Off</div>
              <button
                type="button"
                onClick={handleAiRewriteDraft}
                disabled={aiDrafting}
                className="h-8 px-3 rounded-lg border border-violet-500/40 bg-violet-500/10 text-violet-200 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiDrafting ? 'Drafting...' : 'Refresh Intro Draft (AI)'}</span>
              </button>
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Email Subject</label>
              <input
                required
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Introduction Message Body</label>
              <textarea
                required
                rows={4}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="w-full p-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Approval Verification Notes *</label>
                <input
                  required
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Target Post-Approval Stage</label>
                <select
                  value={sendImmediately ? 'sent' : 'approved'}
                  onChange={(e) => setSendImmediately(e.target.value === 'sent')}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
                >
                  <option value="sent">Approve & Send (Introduction sent)</option>
                  <option value="approved">Approve Only (Introduction approved)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setGateIntro(null)}
                className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  (gateEval?.overallStatus === 'WARNING' && !warningsAck) ||
                  (gateEval?.overallStatus === 'BLOCKED' && (!overrideExpanded || !overrideReason.trim()))
                }
                className={`h-9 px-4 rounded-lg text-white font-medium inline-flex items-center gap-1.5 disabled:opacity-40 ${
                  gateEval?.overallStatus === 'BLOCKED'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {gateEval?.overallStatus === 'BLOCKED'
                    ? 'Record Override & Approve'
                    : sendImmediately
                      ? 'Approve & Send Introduction'
                      : 'Approve Introduction'}
                </span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* DETAIL, STAGE, MEETING NOTES & ACTIVITY DRAWER */}
      <Drawer
        open={Boolean(detailIntro)}
        onClose={() => setDetailIntroId(null)}
        title="Introduction Record & Activity"
        subtitle={detailIntro?.draftSubject}
      >
        {detailIntro && (
          <div className="space-y-5 text-xs">
            {/* Stage + Gate Status */}
            <div className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <SemanticStatusText tone={stageTone(detailIntro.stage)} label={detailIntro.stage} />
                <VerificationLabel
                  status={detailIntro.origin === 'ai_suggested' ? 'ai_suggested' : 'verified'}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={detailIntro.stage}
                  onChange={(e) => advanceIntroductionStage(detailIntro.id, e.target.value as IntroductionStage)}
                  aria-label="Update pipeline stage"
                  className="flex-1 h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                {PRE_GATE_STAGES.includes(detailIntro.stage) && (
                  <button
                    type="button"
                    onClick={() => openIntroductionGate(detailIntro)}
                    className="h-8 px-3 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                  >
                    Run Intro Gate
                  </button>
                )}
                {detailIntro.stage !== 'Closed / Passed' && (
                  <button
                    type="button"
                    onClick={() => openPassModal(detailIntro)}
                    className="h-8 px-3 rounded border border-rose-700/60 text-rose-300 hover:bg-rose-950/30"
                  >
                    Record Pass
                  </button>
                )}
              </div>

              {detailIntro.approvedBy && (
                <div className="text-[11px] text-emerald-400">
                  Approved by {detailIntro.approvedBy} ({formatShortDate(detailIntro.approvedAt)}) —{' '}
                  {detailIntro.approvalNotes}
                </div>
              )}
              {detailIntro.gateSnapshot?.overrideUsed && (
                <div className="p-2 rounded bg-amber-950/30 border border-amber-700/50 text-[11px] text-amber-200">
                  Gate Override by {detailIntro.gateSnapshot.overrideBy} on{' '}
                  {formatDateTime(detailIntro.gateSnapshot.overrideAt)}: {detailIntro.gateSnapshot.overrideReason}
                </div>
              )}
            </div>

            {/* Editable Meeting Notes, Feedback, Dates & Outcome */}
            <form onSubmit={handleSaveIntroDetails} className="space-y-3 pb-4 border-b border-slate-800">
              <div className="font-semibold text-slate-200">Deal-Flow Tracking & Notes</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Assigned Owner</label>
                  <input
                    value={dOwner}
                    onChange={(e) => setDOwner(e.target.value)}
                    className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Outcome</label>
                  <select
                    value={dOutcome}
                    onChange={(e) => setDOutcome(e.target.value as NonNullable<Introduction['outcome']>)}
                    className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Invested">Invested</option>
                    <option value="Passed">Passed</option>
                    <option value="Deferred">Deferred</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Meeting Date</label>
                  <input
                    type="date"
                    value={dMeetingDate}
                    onChange={(e) => setDMeetingDate(e.target.value)}
                    className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Next Follow-Up Date</label>
                  <input
                    type="date"
                    value={dNextFollowUp}
                    onChange={(e) => setDNextFollowUp(e.target.value)}
                    className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Meeting Notes</label>
                <textarea
                  rows={2}
                  value={dMeetingNotes}
                  onChange={(e) => setDMeetingNotes(e.target.value)}
                  className="w-full p-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Investor Feedback</label>
                <textarea
                  rows={2}
                  value={dFeedback}
                  onChange={(e) => setDFeedback(e.target.value)}
                  className="w-full p-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium"
              >
                Save Tracking Details
              </button>
            </form>

            {/* Draft Body */}
            <div className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-1.5">
              <div className="font-semibold text-slate-200">Introduction Message</div>
              <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">{detailIntro.draftBody}</p>
            </div>

            {/* Log Follow-up */}
            <form onSubmit={handleLogFollowUp} className="space-y-3 pb-4 border-b border-slate-800">
              <div className="font-semibold text-slate-200">Log Follow-Up Activity</div>
              <select
                value={fupType}
                onChange={(e) => setFupType(e.target.value as FollowUpActivity['activityType'])}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                <option value="Partner Call">Partner Call</option>
                <option value="Data Room Shared">Data Room Shared</option>
                <option value="Email Follow-up">Email Follow-up</option>
                <option value="IC Review">IC Review</option>
                <option value="Outcome Update">Outcome Update</option>
                <option value="Coaching Review">Coaching Review</option>
              </select>
              <textarea
                required
                rows={2}
                value={fupSummary}
                onChange={(e) => setFupSummary(e.target.value)}
                placeholder="Record investor feedback, next steps, or diligence requests..."
                className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              >
                Add Activity Log
              </button>
            </form>

            <div className="space-y-2.5">
              <div className="font-semibold text-slate-200">Activity Timeline</div>
              {orgFollowUps.filter((f) => f.introductionId === detailIntro.id).length === 0 ? (
                <p className="text-slate-500">No follow-up activities logged yet.</p>
              ) : (
                orgFollowUps
                  .filter((f) => f.introductionId === detailIntro.id)
                  .map((f) => (
                    <div key={f.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span className="font-medium text-blue-400">{f.activityType}</span>
                        <span className="font-mono">{formatShortDate(f.activityDate)}</span>
                      </div>
                      <p className="text-slate-200 mt-1">{f.summary}</p>
                      <div className="text-[11px] text-slate-500 mt-1">Owner: {f.ownerName}</div>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* STAGE NEW INTRODUCTION MODAL */}
      <Modal open={newModalOpen} onClose={() => setNewModalOpen(false)} title="Stage New Introduction">
        <form onSubmit={handleCreateIntro} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 mb-1">Startup</label>
            <select
              value={nStartupId}
              onChange={(e) => setNStartupId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            >
              {orgStartups.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Investor</label>
            <select
              value={nInvestorId}
              onChange={(e) => setNInvestorId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            >
              {orgInvestors.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Initial Stage</label>
            <select
              value={nStage}
              onChange={(e) => setNStage(e.target.value as IntroductionStage)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            >
              <option value="Identified">Identified</option>
              <option value="Match proposed">Match proposed</option>
              <option value="Readiness review">Readiness review</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Subject</label>
            <input
              value={nSubject}
              onChange={(e) => setNSubject(e.target.value)}
              placeholder="Warm Intro: ..."
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Draft Copy</label>
            <textarea
              rows={4}
              value={nBody}
              onChange={(e) => setNBody(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setNewModalOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Stage Introduction
            </button>
          </div>
        </form>
      </Modal>

      {/* MODULE E: RECORD INVESTOR PASS MODAL */}
      <Modal
        open={Boolean(passIntro)}
        onClose={() => setPassIntro(null)}
        title="Record Investor Pass (Pass Ledger)"
        subtitle="Logs rejection reason, investor feedback, coaching tasks, and prevents duplicate outreach until re-reviewed"
        maxWidthClass="max-w-xl"
      >
        {passIntro && (
          <form onSubmit={handleConfirmPass} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Primary Rejection Reason *</label>
              <input
                required
                value={pReason}
                onChange={(e) => setPReason(e.target.value)}
                placeholder="e.g. Revenue traction below $250k ARR threshold"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Detailed Investor Feedback *</label>
              <textarea
                required
                rows={3}
                value={pFeedback}
                onChange={(e) => setPFeedback(e.target.value)}
                placeholder="Verbatim takeaways from partner call or IC pass note..."
                className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Optional Revisit Date</label>
                <input
                  type="date"
                  value={pRevisitDate}
                  onChange={(e) => setPRevisitDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Coaching Task 1 Owner</label>
                <input
                  value={pTask1Owner}
                  onChange={(e) => setPTask1Owner(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Coaching Task 1 (Assigned to Startup)</label>
              <input
                value={pTask1}
                onChange={(e) => setPTask1(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Coaching Task 2 (Optional)</label>
              <input
                value={pTask2}
                onChange={(e) => setPTask2(e.target.value)}
                placeholder="Additional remediation milestone before re-intro..."
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setPassIntro(null)}
                className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Close & Log in Pass Ledger</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODULE E: PASS RE-REVIEW MODAL */}
      <Modal
        open={Boolean(reReviewPass)}
        onClose={() => setReReviewPass(null)}
        title="Complete Pass Ledger Re-Review"
        subtitle="Confirms startup remediation milestones before lifting duplicate-introduction lock"
      >
        {reReviewPass && (
          <form onSubmit={handleConfirmReReview} className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 space-y-1">
              <div className="text-slate-400">Original Rejection Reason ({reReviewPass.declinedDate})</div>
              <div className="text-slate-100 font-medium">{reReviewPass.rejectionReason}</div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Re-Review Evidence & Justification *</label>
              <textarea
                required
                rows={3}
                value={reReviewNotes}
                onChange={(e) => setReReviewNotes(e.target.value)}
                placeholder="Document new ARR, completed coaching tasks, or verified product milestone..."
                className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setReReviewPass(null)}
                className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Sign Off Re-Review</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODULE F: FOLLOW-UP EMAIL REVIEW MODAL (NEVER AUTO-SENDS) */}
      <Modal
        open={Boolean(followUpAlertModal)}
        onClose={() => setFollowUpAlertModal(null)}
        title="Human Review: Suggested Follow-Up Email"
        subtitle="BridgeQ never sends external emails automatically — review, copy, and log your touchpoint"
        maxWidthClass="max-w-xl"
      >
        {followUpAlertModal && (
          <form onSubmit={handleLogSuggestedFollowUp} className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#0D1322] border border-slate-800">
              <span className="text-slate-300">
                {followUpAlertModal.startupName} → {followUpAlertModal.investorName}
              </span>
              <VerificationLabel status="ai_suggested" />
            </div>

            {fupAiLoading ? (
              <div className="p-6 text-center text-slate-400">Generating suggested follow-up draft via Gemini...</div>
            ) : (
              <>
                <div>
                  <label className="block text-slate-300 mb-1">Suggested Subject</label>
                  <input
                    required
                    value={fupEmailSubject}
                    onChange={(e) => setFupEmailSubject(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Suggested Body (Editable)</label>
                  <textarea
                    required
                    rows={6}
                    value={fupEmailBody}
                    onChange={(e) => setFupEmailBody(e.target.value)}
                    className="w-full p-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 leading-relaxed"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-slate-300 mb-1">Schedule Next Follow-Up</label>
                    <input
                      type="date"
                      value={fupNextDate}
                      onChange={(e) => setFupNextDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`Subject: ${fupEmailSubject}\n\n${fupEmailBody}`);
                      pushToast('success', 'Follow-up draft copied to clipboard.');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 inline-flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Email to Clipboard</span>
                  </button>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setFollowUpAlertModal(null)}
                className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={fupAiLoading}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium disabled:opacity-50"
              >
                Log Follow-Up Sent Manually
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
