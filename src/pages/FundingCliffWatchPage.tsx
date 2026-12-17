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
  CheckCircle2,
  Edit3,
  Link2,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { SemanticStatusText, VerificationLabel } from '../components/ui/StatusIndicator';
import {
  ContributionType,
  CurrencyCode,
  FundingRecord,
  FundingStageStatus,
  RunwaySnapshot,
} from '../types/domain';
import { aiClient, RunwayRiskResponse } from '../services/aiClient';
import { downloadCsv, formatShortDate } from '../utils/formatters';
import {
  CURRENCY_CODES,
  DEFAULT_RUNWAY_THRESHOLDS,
  PROVE_REFERENCE_TODAY,
  SUGGESTED_FX_RATES_TO_QAR,
  computeCapitalLedgerSummary,
  computeRunwayMetrics,
  convertToQar,
  formatCurrency,
  formatCurrencyCompact,
  normaliseRiskLevel,
  scanProveProactiveAlerts,
} from '../utils/proveMetrics';

const CONTRIBUTION_TYPES: ContributionType[] = [
  'Warm Introduction',
  'Readiness Coaching',
  'Investor Syndication',
  'Data Room & Diligence Support',
  'Direct / Unattributed',
];

const LEDGER_STATUSES: FundingStageStatus[] = [
  'Requested',
  'Under Discussion',
  'Committed',
  'Received',
];

export const FundingCliffWatchPage: React.FC = () => {
  const {
    activeOrg,
    activeOrgId,
    orgStartups,
    orgInvestors,
    orgIntroductions,
    orgFollowUps,
    orgRunwaySnapshots,
    orgAlerts,
    orgFundingRecords,
    saveRunwaySnapshot,
    updateRunwayRiskThresholds,
    acknowledgeAlert,
    addFundingRecord,
    updateFundingRecord,
    verifyFundingRecord,
    logAiAuditEvent,
    pushToast,
  } = useBridgeQ();

  const thresholds = activeOrg?.runwayRiskThresholds ?? DEFAULT_RUNWAY_THRESHOLDS;

  const [activeTab, setActiveTab] = useState<'runway' | 'ledger'>('runway');

  // Configurable thresholds modal
  const [thresholdModalOpen, setThresholdModalOpen] = useState(false);
  const [critMax, setCritMax] = useState(String(thresholds.criticalMaxMonths));
  const [warnMax, setWarnMax] = useState(String(thresholds.warningMaxMonths));

  // Runway Snapshot modal
  const [runwayModalOpen, setRunwayModalOpen] = useState(false);
  const [rStartupId, setRStartupId] = useState(orgStartups[0]?.id ?? '');
  const [rSnapshotDate, setRSnapshotDate] = useState(PROVE_REFERENCE_TODAY);
  const [rCurrency, setRCurrency] = useState<CurrencyCode>('QAR');
  const [rFxRate, setRFxRate] = useState('1');
  const [rConversionDate, setRConversionDate] = useState(PROVE_REFERENCE_TODAY);
  const [rCash, setRCash] = useState('1000000');
  const [rOpEx, setROpEx] = useState('220000');
  const [rRevenue, setRRevenue] = useState('60000');
  const [rExistingFunding, setRExistingFunding] = useState('500000');
  const [rExpectedRaise, setRExpectedRaise] = useState('3500000');
  const [rTargetDate, setRTargetDate] = useState('2026-12-30');
  const [rSources, setRSources] = useState('');

  // AI Risk Drawer/Modal
  const [aiRiskTarget, setAiRiskTarget] = useState<RunwaySnapshot | null>(null);
  const [aiRiskLoading, setAiRiskLoading] = useState(false);
  const [aiRiskError, setAiRiskError] = useState<string | null>(null);
  const [aiRiskResult, setAiRiskResult] = useState<RunwayRiskResponse | null>(null);

  // Funding & Attribution Ledger state
  const [statusFilter, setStatusFilter] = useState<'ALL' | FundingStageStatus>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [fundModalOpen, setFundModalOpen] = useState(false);
  const [editingFundingId, setEditingFundingId] = useState<string | null>(null);
  const [fStartupId, setFStartupId] = useState(orgStartups[0]?.id ?? '');
  const [fInvestorId, setFInvestorId] = useState(orgInvestors[0]?.id ?? '');
  const [fRound, setFRound] = useState<FundingRecord['roundType']>('Seed');
  const [fStatus, setFStatus] = useState<FundingStageStatus>('Under Discussion');
  const [fCurrency, setFCurrency] = useState<CurrencyCode>('QAR');
  const [fAmount, setFAmount] = useState('1500000');
  const [fFxRate, setFFxRate] = useState('1');
  const [fConversionDate, setFConversionDate] = useState(PROVE_REFERENCE_TODAY);
  const [fRecordedDate, setFRecordedDate] = useState(PROVE_REFERENCE_TODAY);
  const [fCloseDate, setFCloseDate] = useState(PROVE_REFERENCE_TODAY);
  const [fEvidence, setFEvidence] = useState('');
  const [fIntroId, setFIntroId] = useState('');
  const [fContribType, setFContribType] = useState<ContributionType>('Warm Introduction');
  const [fAttribEvidence, setFAttribEvidence] = useState('');
  const [fDedupKey, setFDedupKey] = useState('');
  const [fNotes, setFNotes] = useState('');
  const [fVerifyNow, setFVerifyNow] = useState(false);

  const sortedSnapshots = useMemo(
    () =>
      [...orgRunwaySnapshots].sort((a, b) => {
        const am = a.runwayMonths ?? 999;
        const bm = b.runwayMonths ?? 999;
        return am - bm;
      }),
    [orgRunwaySnapshots]
  );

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

  const unackStoredAlerts = useMemo(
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

  const ledgerSummary = useMemo(
    () => computeCapitalLedgerSummary(orgFundingRecords),
    [orgFundingRecords]
  );

  const filteredFundingRecords = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return orgFundingRecords.filter((rec) => {
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      if (!q) return true;
      const st = orgStartups.find((s) => s.id === rec.startupId)?.name ?? '';
      const inv = orgInvestors.find((i) => i.id === rec.investorId)?.name ?? '';
      return (
        st.toLowerCase().includes(q) ||
        inv.toLowerCase().includes(q) ||
        rec.roundType.toLowerCase().includes(q) ||
        rec.supportingEvidence.toLowerCase().includes(q)
      );
    });
  }, [orgFundingRecords, statusFilter, ledgerSearch, orgStartups, orgInvestors]);

  const riskCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let healthy = 0;
    let cashFlowPositive = 0;
    for (const s of sortedSnapshots) {
      const level = normaliseRiskLevel(s.cliffRiskLevel, s.runwayMonths, thresholds);
      if (level === 'Critical') critical += 1;
      else if (level === 'Warning') warning += 1;
      else if (level === 'Cash-Flow Positive') cashFlowPositive += 1;
      else healthy += 1;
    }
    return { critical, warning, healthy, cashFlowPositive };
  }, [sortedSnapshots, thresholds]);

  const chartData = useMemo(
    () =>
      sortedSnapshots.map((r) => {
        const st = orgStartups.find((s) => s.id === r.startupId);
        const level = normaliseRiskLevel(r.cliffRiskLevel, r.runwayMonths, thresholds);
        return {
          id: r.id,
          name: st ? (st.name.length > 16 ? `${st.name.slice(0, 15)}…` : st.name) : r.startupId,
          months: r.runwayMonths ?? 12,
          displayMonths: r.runwayMonths === null ? 'N/A (CF+)' : `${r.runwayMonths}m`,
          riskLevel: level,
        };
      }),
    [sortedSnapshots, orgStartups, thresholds]
  );

  const liveRunwayPreview = useMemo(
    () =>
      computeRunwayMetrics({
        cashBalance: Number(rCash) || 0,
        monthlyOperatingExpenses: Number(rOpEx) || 0,
        monthlyRevenue: Number(rRevenue) || 0,
        thresholds,
        currency: rCurrency,
      }),
    [rCash, rOpEx, rRevenue, thresholds, rCurrency]
  );

  const openRunwayModal = (snap?: RunwaySnapshot) => {
    const targetId = snap?.startupId ?? orgStartups[0]?.id ?? '';
    setRStartupId(targetId);
    setRSnapshotDate(snap?.snapshotDate ?? PROVE_REFERENCE_TODAY);
    const cur = snap?.currency ?? 'QAR';
    setRCurrency(cur);
    setRFxRate(String(snap?.fxRateToQar ?? SUGGESTED_FX_RATES_TO_QAR[cur] ?? ''));
    setRConversionDate(snap?.conversionDate ?? PROVE_REFERENCE_TODAY);
    setRCash(String(snap?.cashBalance ?? 1000000));
    setROpEx(String(snap?.monthlyOperatingExpenses ?? 220000));
    setRRevenue(String(snap?.monthlyRevenue ?? 50000));
    setRExistingFunding(String(snap?.existingFunding ?? 0));
    setRExpectedRaise(String(snap?.expectedFundraisingAmount ?? 0));
    setRTargetDate(snap?.fundingTargetDate ?? '2026-12-30');
    setRSources((snap?.fundingSources ?? []).join(', '));
    setRunwayModalOpen(true);
  };

  const handleSaveRunway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rStartupId) return;
    await saveRunwaySnapshot({
      startupId: rStartupId,
      snapshotDate: rSnapshotDate,
      currency: rCurrency,
      fxRateToQar: rCurrency === 'QAR' ? 1 : Number(rFxRate) > 0 ? Number(rFxRate) : undefined,
      conversionDate: rCurrency === 'QAR' ? rSnapshotDate : rConversionDate || undefined,
      cashBalance: Number(rCash) || 0,
      monthlyOperatingExpenses: Number(rOpEx) || 0,
      monthlyRevenue: Number(rRevenue) || 0,
      existingFunding: Number(rExistingFunding) || 0,
      expectedFundraisingAmount: Number(rExpectedRaise) || 0,
      fundingTargetDate: rTargetDate || undefined,
      fundingSources: rSources
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setRunwayModalOpen(false);
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = Math.max(1, Number(critMax) || 3);
    const w = Math.max(c + 1, Number(warnMax) || 6);
    await updateRunwayRiskThresholds({ criticalMaxMonths: c, warningMaxMonths: w });
    setThresholdModalOpen(false);
  };

  const handleRunAiRiskAnalysis = async (snap: RunwaySnapshot) => {
    const startup = orgStartups.find((s) => s.id === snap.startupId);
    if (!startup) return;
    setAiRiskTarget(snap);
    setAiRiskResult(null);
    setAiRiskError(null);
    setAiRiskLoading(true);
    try {
      const startupAlerts = proactiveAlerts.filter((a) => a.startupId === snap.startupId);
      const startupFunding = orgFundingRecords.filter((f) => f.startupId === snap.startupId);
      const res = await aiClient.generateRunwayRiskAnalysis({
        startup,
        runwaySnapshot: snap,
        alerts: startupAlerts,
        fundingRecords: startupFunding,
        thresholds,
      });
      setAiRiskResult(res);
      await logAiAuditEvent(
        'RunwaySnapshot',
        snap.id,
        startup.name,
        'Generated AI-grounded runway & funding cliff risk analysis from stored records.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate risk explanation.';
      setAiRiskError(msg);
      pushToast('error', msg);
    } finally {
      setAiRiskLoading(false);
    }
  };

  const openCreateFundingModal = () => {
    setEditingFundingId(null);
    setFStartupId(orgStartups[0]?.id ?? '');
    setFInvestorId(orgInvestors[0]?.id ?? '');
    setFRound('Seed');
    setFStatus('Under Discussion');
    setFCurrency('QAR');
    setFAmount('1500000');
    setFFxRate('1');
    setFConversionDate(PROVE_REFERENCE_TODAY);
    setFRecordedDate(PROVE_REFERENCE_TODAY);
    setFCloseDate(PROVE_REFERENCE_TODAY);
    setFEvidence('');
    setFIntroId('');
    setFContribType('Warm Introduction');
    setFAttribEvidence('');
    setFDedupKey('');
    setFNotes('');
    setFVerifyNow(false);
    setFundModalOpen(true);
  };

  const openEditFundingModal = (rec: FundingRecord) => {
    setEditingFundingId(rec.id);
    setFStartupId(rec.startupId);
    setFInvestorId(rec.investorId ?? '');
    setFRound(rec.roundType);
    setFStatus(rec.status);
    setFCurrency(rec.currency);
    setFAmount(String(rec.amount));
    setFFxRate(rec.fxRateToQar ? String(rec.fxRateToQar) : '');
    setFConversionDate(rec.conversionDate ?? '');
    setFRecordedDate(rec.recordedDate);
    setFCloseDate(rec.closeDate);
    setFEvidence(rec.supportingEvidence);
    setFIntroId(rec.linkedIntroductionId ?? '');
    setFContribType(rec.attribution?.contributionType ?? 'Warm Introduction');
    setFAttribEvidence(rec.attribution?.attributionEvidence ?? '');
    setFDedupKey(rec.attribution?.dedupGroupKey ?? '');
    setFNotes(rec.notes);
    setFVerifyNow(rec.verificationStatus === 'verified');
    setFundModalOpen(true);
  };

  const handleSaveFunding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fStartupId) return;
    const numericAmount = Number(fAmount) || 0;
    const parsedFx = fCurrency === 'QAR' ? 1 : Number(fFxRate) > 0 ? Number(fFxRate) : undefined;
    const cleanConvDate = fCurrency === 'QAR' ? fCloseDate : fConversionDate.trim() || undefined;

    const qarConv = convertToQar(numericAmount, fCurrency, parsedFx, cleanConvDate);
    const amountUsd =
      fCurrency === 'USD'
        ? Math.round(numericAmount)
        : qarConv.qarAmount !== null
          ? Math.round(qarConv.qarAmount / 3.64)
          : 0;

    const linkedFollowUps = fIntroId
      ? orgFollowUps.filter((fu) => fu.introductionId === fIntroId).map((fu) => fu.id)
      : [];

    const attributionPayload = {
      attributionDate: fCloseDate,
      contributionType: fContribType,
      attributionEvidence:
        fAttribEvidence.trim() ||
        (fIntroId ? `Linked to BridgeQ introduction ${fIntroId}.` : 'Recorded in BridgeQ Capital Ledger.'),
      linkedActivities: linkedFollowUps,
      dedupGroupKey: fDedupKey.trim() || undefined,
    };

    if (editingFundingId) {
      await updateFundingRecord(editingFundingId, {
        status: fStatus,
        roundType: fRound,
        amount: numericAmount,
        currency: fCurrency,
        fxRateToQar: parsedFx,
        conversionDate: cleanConvDate,
        closeDate: fCloseDate,
        supportingEvidence: fEvidence.trim() || 'Supporting documentation attached.',
        linkedIntroductionId: fIntroId || undefined,
        attribution: attributionPayload,
        notes: fNotes.trim() || 'Updated in Capital Mobilisation Ledger.',
      });
      setFundModalOpen(false);
      return;
    }

    const ok = await addFundingRecord({
      organisationId: activeOrgId,
      startupId: fStartupId,
      investorId: fInvestorId || undefined,
      roundType: fRound,
      status: fStatus,
      amount: numericAmount,
      currency: fCurrency,
      fxRateToQar: parsedFx,
      conversionDate: cleanConvDate,
      amountUsd,
      recordedDate: fRecordedDate,
      closeDate: fCloseDate,
      supportingEvidence: fEvidence.trim() || 'Supporting evidence pending upload.',
      linkedIntroductionId: fIntroId || undefined,
      attribution: attributionPayload,
      notes: fNotes.trim() || 'Funding opportunity logged in BridgeQ ledger.',
      recordStatus: fVerifyNow ? 'verified' : 'draft',
      verifyImmediately: fVerifyNow,
    });
    if (ok) {
      setFundModalOpen(false);
    }
  };

  const handleExportLedgerCsv = () => {
    downloadCsv(
      `bridgeq-capital-ledger-${PROVE_REFERENCE_TODAY}.csv`,
      [
        'Record ID',
        'Startup',
        'Investor',
        'Status',
        'Round',
        'Native Amount',
        'Currency',
        'FX Rate to QAR',
        'Conversion Date',
        'QAR Equivalent',
        'Verification',
        'Linked Intro',
        'Contribution Type',
        'Dedup Group Key',
        'Evidence',
      ],
      orgFundingRecords.map((r) => {
        const st = orgStartups.find((s) => s.id === r.startupId)?.name ?? r.startupId;
        const inv = orgInvestors.find((i) => i.id === r.investorId)?.name ?? 'Syndicate / Non-Dilutive';
        const conv = convertToQar(r.amount, r.currency, r.fxRateToQar, r.conversionDate);
        return [
          r.id,
          st,
          inv,
          r.status,
          r.roundType,
          r.amount,
          r.currency,
          conv.rateUsed ?? 'Undocumented',
          conv.conversionDate ?? 'Undocumented',
          conv.qarAmount ?? 'Not Converted',
          r.verificationStatus,
          r.linkedIntroductionId ?? '',
          r.attribution?.contributionType ?? '',
          r.attribution?.dedupGroupKey ?? '',
          r.supportingEvidence,
        ];
      })
    );
    pushToast('success', 'Capital Mobilisation Ledger CSV exported.');
  };

  const runwayCols: ColumnDef<RunwaySnapshot>[] = [
    {
      key: 'startup',
      header: 'Startup & Snapshot',
      sortValue: (r) => orgStartups.find((s) => s.id === r.startupId)?.name ?? r.startupId,
      render: (r) => {
        const st = orgStartups.find((s) => s.id === r.startupId);
        return (
          <div>
            <div className="font-medium text-slate-100">{st?.name ?? r.startupId}</div>
            <div className="text-[11px] text-slate-400">
              {st?.stage} · Updated {formatShortDate(r.snapshotDate)}
              {r.fundingTargetDate ? ` · Target ${formatShortDate(r.fundingTargetDate)}` : ''}
            </div>
          </div>
        );
      },
    },
    {
      key: 'cash',
      header: 'Cash Balance',
      align: 'right',
      sortValue: (r) => r.cashBalance,
      render: (r) => (
        <span className="font-mono tabular-nums text-slate-100">
          {formatCurrency(r.cashBalance, r.currency)}
        </span>
      ),
    },
    {
      key: 'opexRev',
      header: 'OpEx / Revenue',
      align: 'right',
      render: (r) => (
        <div className="text-right font-mono tabular-nums text-[11px]">
          <div className="text-slate-200">OpEx {formatCurrencyCompact(r.monthlyOperatingExpenses, r.currency)}</div>
          <div className="text-slate-400">Rev {formatCurrencyCompact(r.monthlyRevenue, r.currency)}</div>
        </div>
      ),
    },
    {
      key: 'burn',
      header: 'Monthly Net Burn',
      align: 'right',
      sortValue: (r) => r.monthlyNetBurn,
      render: (r) => (
        <span
          className={`font-mono tabular-nums ${
            r.monthlyNetBurn <= 0 ? 'text-blue-400' : 'text-slate-200'
          }`}
        >
          {r.monthlyNetBurn <= 0
            ? `+${formatCurrency(Math.abs(r.monthlyNetBurn), r.currency)} surplus`
            : formatCurrency(r.monthlyNetBurn, r.currency)}
        </span>
      ),
    },
    {
      key: 'raise',
      header: 'Existing / Expected Raise',
      align: 'right',
      render: (r) => (
        <div className="text-right text-[11px]">
          <div className="font-mono tabular-nums text-slate-200">
            Exist {formatCurrencyCompact(r.existingFunding, r.currency)} · Ask{' '}
            {formatCurrencyCompact(r.expectedFundraisingAmount, r.currency)}
          </div>
          <div className="text-slate-400 truncate max-w-[200px] ml-auto">
            {r.fundingSources.join(' · ') || 'Sources not listed'}
          </div>
        </div>
      ),
    },
    {
      key: 'runway',
      header: 'Cash Runway',
      align: 'right',
      sortValue: (r) => r.runwayMonths ?? 999,
      render: (r) => (
        <div className="text-right">
          <div className="font-mono tabular-nums font-semibold text-slate-100">
            {r.runwayMonths === null ? 'N/A (CF+)' : `${r.runwayMonths}m`}
          </div>
          {r.isCashFlowPositive && (
            <div className="text-[10px] text-blue-400">Zero/negative net burn</div>
          )}
        </div>
      ),
    },
    {
      key: 'risk',
      header: 'Risk Status',
      render: (r) => {
        const level = normaliseRiskLevel(r.cliffRiskLevel, r.runwayMonths, thresholds);
        return (
          <SemanticStatusText
            tone={
              level === 'Critical'
                ? 'critical'
                : level === 'Warning'
                  ? 'warning'
                  : 'nominal'
            }
            label={level}
          />
        );
      },
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleRunAiRiskAnalysis(r)}
            className="text-xs text-violet-400 hover:text-violet-300 font-medium inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" />
            <span>Explain Risk</span>
          </button>
          <button
            type="button"
            onClick={() => openRunwayModal(r)}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium"
          >
            Update
          </button>
        </div>
      ),
    },
  ];

  const fundingCols: ColumnDef<FundingRecord>[] = [
    {
      key: 'startup',
      header: 'Startup & Round',
      render: (r) => {
        const st = orgStartups.find((s) => s.id === r.startupId);
        return (
          <div>
            <div className="font-medium text-slate-100">{st?.name ?? r.startupId}</div>
            <div className="text-[11px] text-slate-400">
              {r.roundType} · Recorded {formatShortDate(r.recordedDate)}
            </div>
          </div>
        );
      },
    },
    {
      key: 'investor',
      header: 'Investor / Source',
      render: (r) => (
        <div>
          <div className="text-xs text-slate-200">
            {orgInvestors.find((i) => i.id === r.investorId)?.name ?? 'Syndicate / Non-Dilutive'}
          </div>
          <div className="text-[11px] text-slate-400 truncate max-w-[190px]">{r.supportingEvidence}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Ledger Status',
      render: (r) => (
        <span
          className={`text-xs font-medium ${
            r.status === 'Received'
              ? 'text-emerald-400'
              : r.status === 'Committed'
                ? 'text-blue-400'
                : r.status === 'Under Discussion'
                  ? 'text-amber-400'
                  : 'text-slate-300'
          }`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'nativeAmount',
      header: 'Native Amount',
      align: 'right',
      sortValue: (r) => r.amount,
      render: (r) => (
        <div className="text-right font-mono tabular-nums">
          <div className="font-semibold text-slate-100">{formatCurrency(r.amount, r.currency)}</div>
          <div className="text-[10px] text-slate-500">Close/Target {formatShortDate(r.closeDate)}</div>
        </div>
      ),
    },
    {
      key: 'qarAmount',
      header: 'QAR Display (FX Doc)',
      align: 'right',
      render: (r) => {
        const conv = convertToQar(r.amount, r.currency, r.fxRateToQar, r.conversionDate);
        if (!conv.documented || conv.qarAmount === null) {
          return (
            <div className="text-right">
              <span className="text-[11px] font-medium text-amber-400">Unconverted ({r.currency})</span>
              <div className="text-[10px] text-slate-500">FX rate & date needed</div>
            </div>
          );
        }
        return (
          <div className="text-right font-mono tabular-nums">
            <div className="text-slate-200">{formatCurrency(conv.qarAmount, 'QAR')}</div>
            <div className="text-[10px] text-slate-500">{conv.note}</div>
          </div>
        );
      },
    },
    {
      key: 'attribution',
      header: 'Capital Attribution',
      render: (r) => (
        <div className="text-[11px]">
          <div className="text-slate-200 inline-flex items-center gap-1">
            {r.linkedIntroductionId && <Link2 className="w-3 h-3 text-indigo-400" />}
            <span>{r.attribution?.contributionType ?? 'Direct / Unattributed'}</span>
          </div>
          {r.attribution?.dedupGroupKey && (
            <div className="font-mono text-[10px] text-slate-500">key: {r.attribution.dedupGroupKey}</div>
          )}
        </div>
      ),
    },
    {
      key: 'verif',
      header: 'KPI Eligibility',
      render: (r) => (
        <div>
          <VerificationLabel status={r.verificationStatus} />
          <div className="text-[10px] text-slate-500 mt-0.5">
            {r.verificationStatus === 'verified' && (r.status === 'Committed' || r.status === 'Received')
              ? 'Counts in confirmed KPIs'
              : r.status === 'Requested' || r.status === 'Under Discussion'
                ? 'Pipeline only (excluded)'
                : 'Awaiting verification'}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-2">
          {r.verificationStatus !== 'verified' && (r.status === 'Committed' || r.status === 'Received') && (
            <button
              type="button"
              onClick={() => verifyFundingRecord(r.id)}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verify</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditFundingModal(r)}
            className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
          >
            <Edit3 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Phase 3 · PROVE · Runway Monitoring, Multi-Currency Capital Ledger & Attribution
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">
            Funding, Cliff Watch & Capital Ledger
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCritMax(String(thresholds.criticalMaxMonths));
              setWarnMax(String(thresholds.warningMaxMonths));
              setThresholdModalOpen(true);
            }}
            className="h-9 px-3 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>
              Thresholds ({thresholds.criticalMaxMonths}m / {thresholds.warningMaxMonths}m)
            </span>
          </button>
          <button
            type="button"
            onClick={() => openRunwayModal()}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 whitespace-nowrap"
          >
            Update Financial Snapshot
          </button>
          <button
            type="button"
            onClick={openCreateFundingModal}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Capital Record</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('runway')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'runway'
              ? 'border-indigo-500 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Module A · Funding & Cliff Watch ({sortedSnapshots.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'ledger'
              ? 'border-indigo-500 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Modules B & D · Capital Mobilisation Ledger & Attribution ({orgFundingRecords.length})
        </button>
      </div>

      {activeTab === 'runway' ? (
        <div className="space-y-6">
          {/* Risk Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Critical (&le; {thresholds.criticalMaxMonths}m)</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-rose-400 mt-1">
                {riskCounts.critical}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Immediate bridge / burn cut required</div>
            </div>
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">
                Warning ({thresholds.criticalMaxMonths}–{thresholds.warningMaxMonths}m)
              </div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-amber-400 mt-1">
                {riskCounts.warning}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Active fundraising milestone window</div>
            </div>
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Healthy / Cash-Flow Positive</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-400 mt-1">
                {riskCounts.healthy + riskCounts.cashFlowPositive}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {riskCounts.healthy} &gt;{thresholds.warningMaxMonths}m · {riskCounts.cashFlowPositive} CF+ (N/A)
              </div>
            </div>
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-xs text-slate-400">Proactive Risk Alerts</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-100 mt-1">
                {proactiveAlerts.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Cliff, missed milestone &gt;30d stale checks</div>
            </div>
          </div>

          {/* Chart + Proactive Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-[#111726] border border-slate-800/90 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Cash Runway Distribution (Months Remaining)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Critical &le;{thresholds.criticalMaxMonths}m · Warning {thresholds.criticalMaxMonths}–
                    {thresholds.warningMaxMonths}m · Healthy &gt;{thresholds.warningMaxMonths}m · Blue indicates Cash-Flow Positive (N/A)
                  </p>
                </div>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 12]}
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(_val, _name, item) => [item?.payload?.displayMonths ?? '', 'Runway']}
                    />
                    <Bar dataKey="months" radius={[4, 4, 0, 0]} maxBarSize={38}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={
                            entry.riskLevel === 'Critical'
                              ? '#DC2626'
                              : entry.riskLevel === 'Warning'
                                ? '#D97706'
                                : entry.riskLevel === 'Cash-Flow Positive'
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

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col max-h-[340px]">
              <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between shrink-0">
                <span className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <span>Proactive Watch Alerts</span>
                </span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {proactiveAlerts.length} detected
                </span>
              </div>
              <div className="divide-y divide-slate-800/70 flex-1 overflow-y-auto">
                {proactiveAlerts.length === 0 && unackStoredAlerts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    All monitored startups are healthy with current financial snapshots.
                  </div>
                ) : (
                  <>
                    {proactiveAlerts.map((a) => (
                      <div key={a.id} className="p-3.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <SemanticStatusText
                            tone={a.severity === 'Critical' ? 'critical' : 'warning'}
                            label={`${a.severity} · ${a.category}`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const snap = orgRunwaySnapshots.find((s) => s.startupId === a.startupId);
                              if (snap) openRunwayModal(snap);
                            }}
                            className="text-[11px] text-blue-400 hover:text-blue-300"
                          >
                            Resolve
                          </button>
                        </div>
                        <div className="font-medium text-slate-100">{a.title}</div>
                        <p className="text-slate-400 leading-relaxed">{a.description}</p>
                        <div className="text-[10px] font-mono text-slate-500">{a.evidence}</div>
                      </div>
                    ))}
                    {unackStoredAlerts
                      .filter((sa) => !proactiveAlerts.some((pa) => pa.startupId === sa.startupId && pa.category === sa.category))
                      .map((a) => (
                        <div key={a.id} className="p-3.5 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <SemanticStatusText
                              tone={a.severity === 'Critical' ? 'critical' : 'warning'}
                              label={`${a.severity} · ${a.category}`}
                            />
                            <button
                              type="button"
                              onClick={() => acknowledgeAlert(a.id)}
                              className="text-[11px] text-slate-400 hover:text-slate-200"
                            >
                              Acknowledge
                            </button>
                          </div>
                          <div className="font-medium text-slate-100">{a.title}</div>
                          <p className="text-slate-400">{a.description}</p>
                        </div>
                      ))}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Startup Financial & Runway Table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Cohort Cash Runway, Operating Burn & Fundraising Milestones
              </h2>
              <span className="text-xs text-slate-400">
                Runway = Cash Balance / Positive Monthly Net Burn (N/A when net burn &le; 0)
              </span>
            </div>
            <DataTable rows={sortedSnapshots} columns={runwayCols} keyField={(r) => r.id} />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Multi-currency & Verification Integrity Notice */}
          <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-slate-100">
                Display Currency: QAR · Strict Verification & FX Governance
              </div>
              <p className="text-slate-400">
                Only human-verified <span className="text-slate-200 font-medium">Committed</span> and{' '}
                <span className="text-slate-200 font-medium">Received</span> records contribute to confirmed impact KPIs.
                Foreign currencies require a documented FX rate and conversion date before aggregation into QAR.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportLedgerCsv}
                className="h-8 px-3 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 whitespace-nowrap"
              >
                Export Ledger CSV
              </button>
            </div>
          </div>

          {/* Separated Ledger KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-[11px] font-medium text-emerald-400">Confirmed KPI · Verified</div>
              <div className="text-xs text-slate-400 mt-0.5">Capital Received</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-50 mt-1">
                {formatCurrencyCompact(ledgerSummary.verifiedReceivedQar, 'QAR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ledgerSummary.verifiedReceivedCount} verified close(s)
                {ledgerSummary.unconvertedVerifiedReceived.length > 0 &&
                  ` + ${ledgerSummary.unconvertedVerifiedReceived
                    .map((b) => formatCurrency(b.amount, b.currency))
                    .join(', ')} (unconverted)`}
              </div>
            </div>

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-[11px] font-medium text-blue-400">Confirmed KPI · Verified</div>
              <div className="text-xs text-slate-400 mt-0.5">Capital Committed</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-50 mt-1">
                {formatCurrencyCompact(ledgerSummary.verifiedCommittedQar, 'QAR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ledgerSummary.verifiedCommittedCount} verified commitment(s)
                {ledgerSummary.unverifiedCommitmentCount > 0 &&
                  ` · ${ledgerSummary.unverifiedCommitmentCount} unverified draft excluded`}
              </div>
            </div>

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-[11px] font-medium text-amber-400">Pipeline Only (Excluded)</div>
              <div className="text-xs text-slate-400 mt-0.5">Capital Under Discussion</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-100 mt-1">
                {formatCurrencyCompact(ledgerSummary.underDiscussionQar, 'QAR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ledgerSummary.underDiscussionCount} active diligence thread(s)
              </div>
            </div>

            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-400">Pipeline Only (Excluded)</div>
              <div className="text-xs text-slate-400 mt-0.5">Capital Requested</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-100 mt-1">
                {formatCurrencyCompact(ledgerSummary.requestedQar, 'QAR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ledgerSummary.unconvertedRequested.length > 0
                  ? `+ ${ledgerSummary.unconvertedRequested
                      .map((b) => formatCurrency(b.amount, b.currency))
                      .join(', ')} (FX needed)`
                  : `${ledgerSummary.requestedCount} request(s)`}
              </div>
            </div>

            <div className="bg-[#111726] border border-indigo-500/30 rounded-xl p-4">
              <div className="text-[11px] font-medium text-indigo-400">Module D · Deduplicated</div>
              <div className="text-xs text-slate-400 mt-0.5">Programme-Attributed Capital</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-50 mt-1">
                {formatCurrencyCompact(ledgerSummary.attributedVerifiedQar, 'QAR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ledgerSummary.attributedVerifiedCount} verified attributed close(s) ·{' '}
                {ledgerSummary.duplicateGroupsCollapsed} dup collapsed
              </div>
            </div>
          </div>

          {/* Unconverted Currency Warning Banner if applicable */}
          {(ledgerSummary.unconvertedRequested.length > 0 ||
            ledgerSummary.unconvertedUnderDiscussion.length > 0 ||
            ledgerSummary.unconvertedVerifiedCommitted.length > 0 ||
            ledgerSummary.unconvertedVerifiedReceived.length > 0) && (
            <div className="bg-amber-950/20 border border-amber-800/50 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Mixed-Currency Separation Active:</span> One or more ledger entries are
                recorded in a foreign currency without a documented QAR FX rate & conversion date (e.g.{' '}
                {[
                  ...ledgerSummary.unconvertedVerifiedReceived,
                  ...ledgerSummary.unconvertedVerifiedCommitted,
                  ...ledgerSummary.unconvertedUnderDiscussion,
                  ...ledgerSummary.unconvertedRequested,
                ]
                  .map((b) => formatCurrency(b.amount, b.currency))
                  .join(', ')}
                ). These figures are displayed separately and excluded from QAR totals until conversion metadata is
                recorded.
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', ...LEDGER_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                    statusFilter === st
                      ? 'bg-indigo-600 text-white'
                      : 'bg-[#111726] border border-slate-800 text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  {st === 'ALL' ? `All Records (${orgFundingRecords.length})` : st}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search startup, investor, evidence..."
                className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <DataTable
            rows={filteredFundingRecords}
            columns={fundingCols}
            keyField={(r) => r.id}
            emptyTitle="No matching funding records"
            emptyDescription="No funding records match the current status filter."
          />
        </div>
      )}

      {/* Configurable Risk Thresholds Modal */}
      <Modal
        open={thresholdModalOpen}
        onClose={() => setThresholdModalOpen(false)}
        title="Configure Runway Cliff Risk Thresholds"
      >
        <form onSubmit={handleSaveThresholds} className="space-y-4 text-xs">
          <p className="text-slate-400">
            Configure cohort-wide cash runway thresholds for {activeOrg?.name}. Startups with zero or negative monthly
            net burn are automatically classified as Cash-Flow Positive (N/A).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Critical Ceiling (Months &le;)</label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={critMax}
                onChange={(e) => setCritMax(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Warning Ceiling (Months &le;)</label>
              <input
                type="number"
                min={2}
                max={24}
                required
                value={warnMax}
                onChange={(e) => setWarnMax(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setThresholdModalOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Apply Thresholds
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Financial & Runway Snapshot Modal */}
      <Modal
        open={runwayModalOpen}
        onClose={() => setRunwayModalOpen(false)}
        title="Update Startup Financial & Runway Snapshot"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveRunway} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-300 mb-1">Startup</label>
              <select
                value={rStartupId}
                onChange={(e) => setRStartupId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {orgStartups.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Snapshot Date</label>
              <input
                type="date"
                required
                value={rSnapshotDate}
                onChange={(e) => setRSnapshotDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Reporting Currency</label>
              <select
                value={rCurrency}
                onChange={(e) => {
                  const cur = e.target.value as CurrencyCode;
                  setRCurrency(cur);
                  setRFxRate(String(SUGGESTED_FX_RATES_TO_QAR[cur] ?? ''));
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {rCurrency !== 'QAR' && (
              <>
                <div>
                  <label className="block text-slate-300 mb-1">Documented FX Rate to QAR</label>
                  <input
                    type="number"
                    step="0.001"
                    value={rFxRate}
                    onChange={(e) => setRFxRate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">FX Conversion Date</label>
                  <input
                    type="date"
                    value={rConversionDate}
                    onChange={(e) => setRConversionDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Current Cash Balance ({rCurrency})</label>
              <input
                type="number"
                required
                min={0}
                value={rCash}
                onChange={(e) => setRCash(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Monthly OpEx ({rCurrency})</label>
              <input
                type="number"
                required
                min={0}
                value={rOpEx}
                onChange={(e) => setROpEx(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Monthly Revenue ({rCurrency})</label>
              <input
                type="number"
                required
                min={0}
                value={rRevenue}
                onChange={(e) => setRRevenue(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0B0F19] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-slate-400">Calculated Net Burn & Cash Runway</div>
              <div className="font-mono text-slate-100 mt-0.5">{liveRunwayPreview.runwayExplanation}</div>
            </div>
            <SemanticStatusText
              tone={
                liveRunwayPreview.cliffRiskLevel === 'Critical'
                  ? 'critical'
                  : liveRunwayPreview.cliffRiskLevel === 'Warning'
                    ? 'warning'
                    : 'nominal'
              }
              label={liveRunwayPreview.cliffRiskLevel}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Existing Funding ({rCurrency})</label>
              <input
                type="number"
                min={0}
                value={rExistingFunding}
                onChange={(e) => setRExistingFunding(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Expected Fundraising ({rCurrency})</label>
              <input
                type="number"
                min={0}
                value={rExpectedRaise}
                onChange={(e) => setRExpectedRaise(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Funding Target Date</label>
              <input
                type="date"
                value={rTargetDate}
                onChange={(e) => setRTargetDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Funding Sources (comma-separated)</label>
            <input
              type="text"
              value={rSources}
              onChange={(e) => setRSources(e.target.value)}
              placeholder="e.g. Oryx Crescent Ventures, QSTP Grant, Founder Bridge"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setRunwayModalOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Save Snapshot
            </button>
          </div>
        </form>
      </Modal>

      {/* AI Risk Explanation Modal */}
      <Modal
        open={Boolean(aiRiskTarget)}
        onClose={() => setAiRiskTarget(null)}
        title={`Funding & Runway Risk Analysis · ${
          orgStartups.find((s) => s.id === aiRiskTarget?.startupId)?.name ?? ''
        }`}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          {aiRiskLoading && (
            <div className="py-8 text-center text-slate-400">
              Analysing stored financial snapshot, milestones, and ledger records...
            </div>
          )}
          {aiRiskError && (
            <div className="p-3.5 rounded-lg bg-rose-950/30 border border-rose-800/60 text-rose-200">
              {aiRiskError}
            </div>
          )}
          {aiRiskResult && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <VerificationLabel status="ai_suggested" />
                <span className="font-mono text-slate-500">
                  Generated {formatShortDate(aiRiskResult.generatedAt)}
                </span>
              </div>
              <p className="text-slate-100 text-sm leading-relaxed">{aiRiskResult.riskSummary}</p>
              <div>
                <div className="font-semibold text-slate-300 mb-1.5">Key Risk Drivers (Stored Records)</div>
                <ul className="space-y-1 text-slate-300 list-disc list-inside">
                  {aiRiskResult.keyRiskDrivers.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-indigo-300 mb-1.5">Recommended Actions</div>
                <ul className="space-y-1 text-slate-200 list-disc list-inside">
                  {aiRiskResult.recommendedActions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-400">
                <span className="font-semibold text-slate-200">Verification Note: </span>
                {aiRiskResult.verificationCaveat}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Funding & Capital Attribution Modal */}
      <Modal
        open={fundModalOpen}
        onClose={() => setFundModalOpen(false)}
        title={editingFundingId ? 'Edit Capital Ledger & Attribution' : 'Log Capital Opportunity or Outcome'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveFunding} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Startup</label>
              <select
                value={fStartupId}
                disabled={Boolean(editingFundingId)}
                onChange={(e) => setFStartupId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 disabled:opacity-60"
              >
                {orgStartups.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Investor / Capital Source</label>
              <select
                value={fInvestorId}
                disabled={Boolean(editingFundingId)}
                onChange={(e) => setFInvestorId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 disabled:opacity-60"
              >
                <option value="">Non-Dilutive / Syndicate</option>
                {orgInvestors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Ledger Status</label>
              <select
                value={fStatus}
                onChange={(e) => {
                  const st = e.target.value as FundingStageStatus;
                  setFStatus(st);
                  if (st === 'Requested' || st === 'Under Discussion') setFVerifyNow(false);
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {LEDGER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Round Type</label>
              <select
                value={fRound}
                onChange={(e) => setFRound(e.target.value as FundingRecord['roundType'])}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                <option value="Pre-Seed">Pre-Seed</option>
                <option value="Seed">Seed</option>
                <option value="Series A">Series A</option>
                <option value="Grant">Grant</option>
                <option value="Bridge">Bridge</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Currency</label>
              <select
                value={fCurrency}
                onChange={(e) => {
                  const cur = e.target.value as CurrencyCode;
                  setFCurrency(cur);
                  if (cur === 'QAR') {
                    setFFxRate('1');
                  } else {
                    setFFxRate(String(SUGGESTED_FX_RATES_TO_QAR[cur] ?? ''));
                  }
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Amount ({fCurrency})</label>
              <input
                type="number"
                required
                min={1}
                value={fAmount}
                onChange={(e) => setFAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          {fCurrency !== 'QAR' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-[#0B0F19] border border-slate-800">
              <div>
                <label className="block text-slate-300 mb-1">
                  Documented FX Rate ({fCurrency} → QAR)
                </label>
                <input
                  type="number"
                  step="0.001"
                  value={fFxRate}
                  onChange={(e) => setFFxRate(e.target.value)}
                  placeholder="Leave blank if undocumented"
                  className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">FX Conversion Date</label>
                <input
                  type="date"
                  value={fConversionDate}
                  onChange={(e) => setFConversionDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Recorded Date</label>
              <input
                type="date"
                required
                value={fRecordedDate}
                onChange={(e) => setFRecordedDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Close / Target Date</label>
              <input
                type="date"
                required
                value={fCloseDate}
                onChange={(e) => setFCloseDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Supporting Evidence</label>
            <input
              type="text"
              required
              value={fEvidence}
              onChange={(e) => setFEvidence(e.target.value)}
              placeholder="e.g. Executed Term Sheet, Wire Settlement Receipt, IC Memo..."
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>

          {/* Module D Attribution Link */}
          <div className="p-3.5 rounded-lg bg-[#0B0F19] border border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-indigo-300">
              Module D · Capital Attribution & Deduplication
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Linked Introduction</label>
                <select
                  value={fIntroId}
                  onChange={(e) => setFIntroId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100"
                >
                  <option value="">None (Direct / Unlinked)</option>
                  {orgIntroductions
                    .filter((i) => i.startupId === fStartupId)
                    .map((i) => {
                      const invName = orgInvestors.find((inv) => inv.id === i.investorId)?.name ?? i.investorId;
                      return (
                        <option key={i.id} value={i.id}>
                          {i.id} · {invName} ({i.stage})
                        </option>
                      );
                    })}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Contribution Type</label>
                <select
                  value={fContribType}
                  onChange={(e) => setFContribType(e.target.value as ContributionType)}
                  className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100"
                >
                  {CONTRIBUTION_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Dedup Group Key</label>
                <input
                  type="text"
                  value={fDedupKey}
                  onChange={(e) => setFDedupKey(e.target.value)}
                  placeholder="e.g. startup-series-a-lead"
                  className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Attribution Evidence</label>
              <input
                type="text"
                value={fAttribEvidence}
                onChange={(e) => setFAttribEvidence(e.target.value)}
                placeholder="Programme touchpoints, readiness coaching, or data room review evidence..."
                className="w-full h-9 px-3 rounded-lg bg-[#111726] border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Notes</label>
            <textarea
              rows={2}
              value={fNotes}
              onChange={(e) => setFNotes(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
            />
          </div>

          {!editingFundingId && (fStatus === 'Committed' || fStatus === 'Received') && (
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={fVerifyNow}
                onChange={(e) => setFVerifyNow(e.target.checked)}
                className="accent-emerald-500"
              />
              <span>Confirm executed term sheet / bank settlement verification (include in confirmed KPIs)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setFundModalOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              {editingFundingId ? 'Save Changes' : 'Save Ledger Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
