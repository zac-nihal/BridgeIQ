import React, { useEffect, useState } from 'react';
import { RotateCcw, Download, Sliders } from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { FIRESTORE_COLLECTION_MAP } from '../services/dataAdapter';
import { aiClient } from '../services/aiClient';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import {
  AuditEvent,
  ReadinessBandThresholds,
  ReadinessCriterionWeights,
} from '../types/domain';
import { formatDateTime } from '../utils/formatters';
import {
  CRITERION_META,
  DEFAULT_READINESS_THRESHOLDS,
  DEFAULT_READINESS_WEIGHTS,
} from '../utils/readiness';

type SettingsTab = 'organisation' | 'readiness' | 'persistence' | 'audit';

export const SettingsPage: React.FC = () => {
  const {
    dataset,
    activeOrg,
    currentUser,
    setCurrentUser,
    updateOrganisation,
    updateReadinessSettings,
    resetDemoData,
    orgAuditEvents,
    pushToast,
  } = useBridgeQ();

  const [tab, setTab] = useState<SettingsTab>('organisation');
  const [orgName, setOrgName] = useState(activeOrg?.name ?? '');
  const [orgCohort, setOrgCohort] = useState(activeOrg?.activeCohort ?? '');
  const [orgQuarter, setOrgQuarter] = useState(activeOrg?.quarterCycle ?? '');
  const [userName, setUserName] = useState(currentUser.name);
  const [userRole, setUserRole] = useState(currentUser.role);
  const [aiStatus, setAiStatus] = useState<{ ok: boolean; aiConfigured: boolean } | null>(null);

  const [weights, setWeights] = useState<ReadinessCriterionWeights>(
    activeOrg?.readinessWeights ?? DEFAULT_READINESS_WEIGHTS
  );
  const [thresholds, setThresholds] = useState<ReadinessBandThresholds>(
    activeOrg?.readinessThresholds ?? DEFAULT_READINESS_THRESHOLDS
  );

  useEffect(() => {
    setOrgName(activeOrg?.name ?? '');
    setOrgCohort(activeOrg?.activeCohort ?? '');
    setOrgQuarter(activeOrg?.quarterCycle ?? '');
    setWeights(activeOrg?.readinessWeights ?? DEFAULT_READINESS_WEIGHTS);
    setThresholds(activeOrg?.readinessThresholds ?? DEFAULT_READINESS_THRESHOLDS);
  }, [activeOrg]);

  useEffect(() => {
    aiClient.checkHealth().then(setAiStatus).catch(() => setAiStatus({ ok: false, aiConfigured: false }));
  }, []);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    await updateOrganisation({
      id: activeOrg.id,
      name: orgName.trim(),
      activeCohort: orgCohort.trim(),
      quarterCycle: orgQuarter.trim(),
    });
    setCurrentUser((prev) => ({
      ...prev,
      name: userName.trim() || prev.name,
      role: userRole.trim() || prev.role,
    }));
  };

  const weightTotal =
    weights.teamStrength +
    weights.productTechnology +
    weights.marketValidation +
    weights.businessModelTraction +
    weights.financialReadiness +
    weights.fundraisingReadiness;

  const thresholdValid =
    thresholds.investorReadyMin > thresholds.nearlyReadyMin &&
    thresholds.nearlyReadyMin > thresholds.needsImprovementMin &&
    thresholds.needsImprovementMin > 0 &&
    thresholds.investorReadyMin <= 100;

  const handleSaveReadinessConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weightTotal !== 100) {
      pushToast('error', `Criterion weights must sum to 100% (currently ${weightTotal}%).`);
      return;
    }
    if (!thresholdValid) {
      pushToast('error', 'Band thresholds must descend cleanly (e.g., 80 > 60 > 40 > 0).');
      return;
    }
    await updateReadinessSettings(weights, thresholds);
  };

  const handleResetReadinessDefaults = () => {
    setWeights({ ...DEFAULT_READINESS_WEIGHTS });
    setThresholds({ ...DEFAULT_READINESS_THRESHOLDS });
  };

  const handleExportSnapshot = () => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bridgeq-workspace-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('success', 'Full dataset JSON snapshot exported.');
  };

  const auditCols: ColumnDef<AuditEvent>[] = [
    {
      key: 'ts',
      header: 'Timestamp',
      sortValue: (r) => r.timestamp,
      render: (r) => <span className="font-mono text-xs text-slate-400">{formatDateTime(r.timestamp)}</span>,
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (r) => (
        <div>
          <div className="text-xs font-medium text-slate-100">{r.actorName}</div>
          <div className="text-[11px] text-slate-500">{r.actorRole}</div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) => <span className="font-mono text-xs text-indigo-300">{r.action} · {r.entityType}</span>,
    },
    {
      key: 'target',
      header: 'Entity',
      render: (r) => <span className="text-xs font-medium text-slate-200">{r.entityLabel}</span>,
    },
    {
      key: 'summary',
      header: 'Summary',
      render: (r) => <span className="text-xs text-slate-400">{r.summary}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="text-xs text-slate-400">Workspace Governance, Readiness Rubric, Persistence & Audit Trail</div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">Settings</h1>
      </div>

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111726] border border-slate-800/90 rounded-lg">
        {(
          [
            ['organisation', 'Organisation & Officer'],
            ['readiness', 'Readiness Weights & Bands'],
            ['persistence', 'Data Architecture & Firestore Path'],
            ['audit', `Audit Events (${orgAuditEvents.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              tab === id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'organisation' && (
        <form onSubmit={handleSaveOrg} className="bg-[#111726] border border-slate-800/90 rounded-xl p-6 max-w-2xl space-y-4 text-xs">
          <h2 className="text-sm font-semibold text-slate-100">Active Incubator & Approving Officer</h2>
          <div>
            <label className="block text-slate-300 mb-1">Organisation Name</label>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Active Cohort</label>
              <input value={orgCohort} onChange={(e) => setOrgCohort(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Reporting Quarter</label>
              <input value={orgQuarter} onChange={(e) => setOrgQuarter(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            <div>
              <label className="block text-slate-300 mb-1">Approving Officer Name (Audit Attribution)</label>
              <input value={userName} onChange={(e) => setUserName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Officer Role</label>
              <input value={userRole} onChange={(e) => setUserRole(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>
          <div className="pt-2">
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
              Save Workspace Settings
            </button>
          </div>
        </form>
      )}

      {tab === 'readiness' && (
        <form onSubmit={handleSaveReadinessConfig} className="bg-[#111726] border border-slate-800/90 rounded-xl p-6 max-w-3xl space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-400" />
                <span>Startup Readiness Passport Rubric Configuration</span>
              </h2>
              <p className="text-slate-400 mt-0.5">
                Adjust criteria weights and readiness band thresholds for {activeOrg?.name}. Saving recalculates cohort scores automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetReadinessDefaults}
              className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 whitespace-nowrap self-start"
            >
              Reset Defaults (15/15/20/15/15/20)
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Six Assessment Criteria Weights</span>
              <span className={`font-mono font-semibold ${weightTotal === 100 ? 'text-emerald-400' : 'text-rose-400'}`}>
                Total: {weightTotal}% {weightTotal === 100 ? '· Valid' : '· Must equal 100%'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CRITERION_META.map(({ key, label }) => (
                <div key={key} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 flex items-center justify-between gap-3">
                  <label className="text-slate-200 font-medium">{label}</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({
                          ...prev,
                          [key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-16 h-8 px-2 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono text-right"
                    />
                    <span className="font-mono text-slate-400">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Readiness Band Thresholds (0–100)</span>
              <span className={`font-mono text-[11px] ${thresholdValid ? 'text-slate-400' : 'text-rose-400'}`}>
                {thresholdValid ? 'Investor-ready > Nearly ready > Needs improvement > Early development' : 'Invalid threshold order'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                <div className="text-emerald-300 font-medium">Investor-ready</div>
                <div className="text-[11px] text-slate-400 mt-0.5 mb-2">Minimum score (to 100)</div>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={thresholds.investorReadyMin}
                  onChange={(e) =>
                    setThresholds((prev) => ({ ...prev, investorReadyMin: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>

              <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                <div className="text-blue-300 font-medium">Nearly ready</div>
                <div className="text-[11px] text-slate-400 mt-0.5 mb-2">
                  Min to {thresholds.investorReadyMin - 1}
                </div>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={thresholds.nearlyReadyMin}
                  onChange={(e) =>
                    setThresholds((prev) => ({ ...prev, nearlyReadyMin: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>

              <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                <div className="text-amber-300 font-medium">Needs improvement</div>
                <div className="text-[11px] text-slate-400 mt-0.5 mb-2">
                  Min to {thresholds.nearlyReadyMin - 1}
                </div>
                <input
                  type="number"
                  min={1}
                  max={98}
                  value={thresholds.needsImprovementMin}
                  onChange={(e) =>
                    setThresholds((prev) => ({ ...prev, needsImprovementMin: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
                />
              </div>

              <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                <div className="text-rose-300 font-medium">Early development</div>
                <div className="text-[11px] text-slate-400 mt-0.5 mb-2">Automatic lower band</div>
                <div className="h-8 px-2.5 rounded bg-[#0B0F19] border border-slate-800 text-slate-400 font-mono flex items-center">
                  0 – {Math.max(0, thresholds.needsImprovementMin - 1)}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={weightTotal !== 100 || !thresholdValid}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
            >
              Save Weights & Thresholds
            </button>
          </div>
        </form>
      )}

      {tab === 'persistence' && (
        <div className="space-y-4">
          <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Storage & Server AI Runtime</h2>
                <p className="text-slate-400 mt-0.5">
                  Active Adapter: <span className="font-mono text-slate-200">LocalDemoDataAdapter (localStorage)</span> ·
                  Server Gemini Endpoint: <span className="font-mono text-slate-200">{aiStatus?.aiConfigured ? 'Configured' : 'Server Key Not Set'}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportSnapshot}
                  className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="h-9 px-3.5 rounded-lg border border-rose-800/60 hover:bg-rose-950/40 text-rose-200 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Illustrative Demo Data</span>
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">
                Cloud Firestore Migration Schema Path
              </h3>
              <p className="text-slate-400 mb-3">
                All 19 entities implement the repository contract in <span className="font-mono">DataAdapter</span> with organisation-scoped subcollections for direct drop-in Firebase Authentication + Cloud Firestore security rules:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {Object.entries(FIRESTORE_COLLECTION_MAP).map(([entity, path]) => (
                  <div key={entity} className="px-3 py-2 rounded-lg bg-[#0B0F19] border border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{entity}</span>
                    <span className="font-mono text-[11px] text-slate-400 truncate">{path}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <DataTable rows={orgAuditEvents} columns={auditCols} keyField={(r) => r.id} />
      )}
    </div>
  );
};
