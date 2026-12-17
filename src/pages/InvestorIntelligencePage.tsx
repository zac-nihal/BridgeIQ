import React, { useMemo, useState } from 'react';
import { Plus, Edit3, Search, ArrowRight, Ban } from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Modal } from '../components/ui/Modal';
import { SemanticStatusText, VerificationLabel } from '../components/ui/StatusIndicator';
import { InvestmentMandate, Investor, InvestorCategoryType } from '../types/domain';
import { formatShortDate, formatUsd } from '../utils/formatters';

export const InvestorIntelligencePage: React.FC = () => {
  const {
    activeOrgId,
    orgInvestors,
    orgMandates,
    orgContacts,
    orgIntroductions,
    orgPassLedger,
    orgStartups,
    selectedInvestorId,
    setSelectedInvestorId,
    upsertInvestor,
    upsertMandate,
    setActivePage,
  } = useBridgeQ();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | InvestorCategoryType>('ALL');
  const [stageFilter, setStageFilter] = useState<'ALL' | 'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>('ALL');

  const filteredInvestors = useMemo(
    () =>
      orgInvestors.filter((inv) => {
        if (typeFilter !== 'ALL' && inv.firmType !== typeFilter) return false;
        if (stageFilter !== 'ALL' && !inv.investmentStages.includes(stageFilter)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            inv.name.toLowerCase().includes(q) ||
            inv.firm.toLowerCase().includes(q) ||
            inv.preferredSectors.some((s) => s.toLowerCase().includes(q)) ||
            inv.location.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [orgInvestors, typeFilter, stageFilter, searchQuery]
  );

  const activeInvestor = useMemo(
    () =>
      filteredInvestors.find((i) => i.id === selectedInvestorId) ??
      orgInvestors.find((i) => i.id === selectedInvestorId) ??
      filteredInvestors[0] ??
      orgInvestors[0] ??
      null,
    [filteredInvestors, orgInvestors, selectedInvestorId]
  );

  const investorMandates = useMemo(
    () => (activeInvestor ? orgMandates.filter((m) => m.investorId === activeInvestor.id) : []),
    [orgMandates, activeInvestor]
  );

  const investorIntros = useMemo(
    () => (activeInvestor ? orgIntroductions.filter((i) => i.investorId === activeInvestor.id) : []),
    [orgIntroductions, activeInvestor]
  );

  const investorPasses = useMemo(
    () => (activeInvestor ? orgPassLedger.filter((p) => p.investorId === activeInvestor.id) : []),
    [orgPassLedger, activeInvestor]
  );

  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<Investor | null>(null);
  const [iName, setIName] = useState('');
  const [iFirm, setIFirm] = useState('');
  const [iType, setIType] = useState<InvestorCategoryType>('Venture Capital');
  const [iLocation, setILocation] = useState('Doha, Qatar');
  const [iAum, setIAum] = useState('60');
  const [iCapacity, setICapacity] = useState('15000000');
  const [iTicketMin, setITicketMin] = useState('250000');
  const [iTicketMax, setITicketMax] = useState('1500000');
  const [iSectors, setISectors] = useState('HealthTech & Diagnostics, CleanTech & Grid Software');
  const [iStages, setIStages] = useState<Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>>(['Seed']);
  const [iThesis, setIThesis] = useState('');
  const [iPortfolio, setIPortfolio] = useState('');
  const [iActivity, setIActivity] = useState('');
  const [iContactPerson, setIContactPerson] = useState('');
  const [iIntroPrefs, setIIntroPrefs] = useState('Warm intro via programme manager.');
  const [iTier, setITier] = useState<Investor['relationshipTier']>('Active Partner');
  const [iVerified, setIVerified] = useState(true);
  const [iNotes, setINotes] = useState('');

  const [mndModalOpen, setMndModalOpen] = useState(false);
  const [editingMnd, setEditingMnd] = useState<InvestmentMandate | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mSectors, setMSectors] = useState('HealthTech & Diagnostics, AgriTech & Water');
  const [mStages, setMStages] = useState<Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>>(['Seed']);
  const [mGeos, setMGeos] = useState('Qatar, GCC');
  const [mMin, setMMin] = useState('500000');
  const [mMax, setMMax] = useState('2000000');
  const [mLead, setMLead] = useState<InvestmentMandate['leadPreference']>('Lead');
  const [mThesis, setMThesis] = useState('');

  const openInvestorModal = (inv?: Investor) => {
    setEditingInv(inv ?? null);
    setIName(inv?.name ?? '');
    setIFirm(inv?.firm ?? '');
    setIType(inv?.firmType ?? 'Venture Capital');
    setILocation(inv?.location ?? 'Doha, Qatar');
    setIAum(String(inv?.aumUsdMillions ?? 50));
    setICapacity(String(inv?.availableCapacityUsd ?? 10000000));
    setITicketMin(String(inv?.ticketMinUsd ?? 250000));
    setITicketMax(String(inv?.ticketMaxUsd ?? 1500000));
    setISectors((inv?.preferredSectors ?? []).join(', '));
    setIStages(inv?.investmentStages ?? ['Seed']);
    setIThesis(inv?.investmentThesis ?? '');
    setIPortfolio((inv?.portfolio ?? []).join(', '));
    setIActivity(inv?.investmentActivity ?? '');
    setIContactPerson(inv?.contactPerson ?? '');
    setIIntroPrefs(inv?.introductionPreferences ?? 'Warm intro via programme manager.');
    setITier(inv?.relationshipTier ?? 'Active Partner');
    setIVerified(inv ? inv.verificationStatus === 'verified' : false);
    setINotes(inv?.notes ?? '');
    setInvModalOpen(true);
  };

  const openMandateModal = (mnd?: InvestmentMandate) => {
    setEditingMnd(mnd ?? null);
    setMTitle(mnd?.title ?? '');
    setMSectors(mnd?.sectors.join(', ') ?? 'HealthTech & Diagnostics');
    setMStages(mnd?.stages ?? ['Seed']);
    setMGeos(mnd?.geographies.join(', ') ?? 'Qatar, GCC');
    setMMin(String(mnd?.ticketMinUsd ?? 500000));
    setMMax(String(mnd?.ticketMaxUsd ?? 2000000));
    setMLead(mnd?.leadPreference ?? 'Lead');
    setMThesis(mnd?.thesisNotes ?? '');
    setMndModalOpen(true);
  };

  const handleSaveInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iName.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const saved = await upsertInvestor({
      id: editingInv?.id,
      organisationId: activeOrgId,
      name: iName.trim(),
      firm: iFirm.trim() || iName.trim(),
      firmType: iType,
      location: iLocation.trim(),
      aumUsdMillions: Number(iAum) || 0,
      availableCapacityUsd: Number(iCapacity) || 0,
      investmentStages: iStages.length > 0 ? iStages : ['Seed'],
      preferredSectors: iSectors.split(',').map((s) => s.trim()).filter(Boolean),
      ticketMinUsd: Number(iTicketMin) || 0,
      ticketMaxUsd: Number(iTicketMax) || 0,
      investmentThesis: iThesis.trim(),
      portfolio: iPortfolio.split(',').map((s) => s.trim()).filter(Boolean),
      investmentActivity: iActivity.trim(),
      contactPerson: iContactPerson.trim(),
      introductionPreferences: iIntroPrefs.trim(),
      activeMandateCount: editingInv?.activeMandateCount ?? investorMandates.length,
      primaryContactId: editingInv?.primaryContactId ?? '',
      relationshipTier: iTier,
      lastVerifiedDate: iVerified ? today : editingInv?.lastVerifiedDate ?? today,
      verificationStatus: iVerified ? 'verified' : 'unverified',
      notes: iNotes.trim(),
      recordStatus: iVerified ? 'verified' : 'active',
    });
    setSelectedInvestorId(saved.id);
    setInvModalOpen(false);
  };

  const handleSaveMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvestor || !mTitle.trim()) return;
    await upsertMandate({
      id: editingMnd?.id,
      organisationId: activeOrgId,
      investorId: activeInvestor.id,
      title: mTitle.trim(),
      sectors: mSectors.split(',').map((s) => s.trim()).filter(Boolean),
      stages: mStages.length > 0 ? mStages : ['Seed'],
      geographies: mGeos.split(',').map((g) => g.trim()).filter(Boolean),
      ticketMinUsd: Number(mMin) || 100000,
      ticketMaxUsd: Number(mMax) || 1000000,
      leadPreference: mLead,
      thesisNotes: mThesis.trim(),
      verificationStatus: 'verified',
      recordStatus: 'verified',
    });
    setMndModalOpen(false);
  };

  const handleArchiveMandate = async (mnd: InvestmentMandate) => {
    await upsertMandate({
      ...mnd,
      recordStatus: 'archived',
    });
  };

  const toggleMandateStage = (st: 'Pre-Seed' | 'Seed' | 'Series A' | 'Growth') => {
    setMStages((prev) => (prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]));
  };

  const toggleInvestorStage = (st: 'Pre-Seed' | 'Seed' | 'Series A' | 'Growth') => {
    setIStages((prev) => (prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">Phase 2 · CONNECT · Capital Partners, Capacity & Multi-Mandates</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">Investor Intelligence</h1>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openInvestorModal()}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Investor</span>
          </button>
          {activeInvestor && (
            <button
              type="button"
              onClick={() => openMandateModal()}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Mandate</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-3.5 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search investor name, sector, or geography..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | InvestorCategoryType)}
          aria-label="Filter by investor type"
          className="h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-200"
        >
          <option value="ALL">All Investor Types</option>
          <option value="Venture Capital">Venture Capital</option>
          <option value="Angel Investor">Angel Investor</option>
          <option value="Corporate Investor">Corporate Investor</option>
          <option value="Sovereign / Institutional">Sovereign / Institutional</option>
          <option value="Family Office">Family Office</option>
        </select>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as typeof stageFilter)}
          aria-label="Filter by investment stage"
          className="h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-200"
        >
          <option value="ALL">All Stages</option>
          <option value="Pre-Seed">Pre-Seed</option>
          <option value="Seed">Seed</option>
          <option value="Series A">Series A</option>
          <option value="Growth">Growth</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Investor List */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200 flex items-center justify-between">
            <span>Capital Partners ({filteredInvestors.length})</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {orgMandates.length} mandates
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {filteredInvestors.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No investors match the active filters.</div>
            ) : (
              filteredInvestors.map((inv) => {
                const selected = activeInvestor?.id === inv.id;
                const mandateCount = orgMandates.filter((m) => m.investorId === inv.id).length;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedInvestorId(inv.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                      selected ? 'bg-indigo-500/12' : 'hover:bg-slate-800/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">{inv.name}</div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {inv.firmType} · {inv.location}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {inv.investmentStages.join(' / ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs text-slate-200 tabular-nums">
                        {formatUsd(inv.availableCapacityUsd)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {mandateCount} mandate{mandateCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Investor Detail + Multi-Mandates + Portfolio/Activity/Pass History */}
        <div className="lg:col-span-2 space-y-4">
          {activeInvestor ? (
            <>
              <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800/80">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <VerificationLabel status={activeInvestor.verificationStatus} />
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-300">{activeInvestor.relationshipTier}</span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-slate-400">
                        Verified {formatShortDate(activeInvestor.lastVerifiedDate)}
                      </span>
                    </div>
                    <h2 className="text-xl font-semibold text-slate-50 mt-1.5">{activeInvestor.name}</h2>
                    <p className="text-xs text-slate-400 mt-1">
                      {activeInvestor.firm} · {activeInvestor.firmType} · {activeInvestor.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openInvestorModal(activeInvestor)}
                    className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-800/80 text-xs">
                  <div>
                    <div className="text-slate-400">Ticket Range</div>
                    <div className="font-mono text-slate-100 font-semibold mt-0.5 tabular-nums">
                      {formatUsd(activeInvestor.ticketMinUsd)}–{formatUsd(activeInvestor.ticketMaxUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Available Capacity</div>
                    <div className="font-mono text-slate-100 font-semibold mt-0.5 tabular-nums">
                      {formatUsd(activeInvestor.availableCapacityUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Target Stages</div>
                    <div className="text-slate-100 mt-0.5">{activeInvestor.investmentStages.join(', ')}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Fund AUM</div>
                    <div className="font-mono text-slate-100 font-semibold mt-0.5 tabular-nums">
                      ${activeInvestor.aumUsdMillions}M
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-4 text-xs">
                  <div>
                    <div className="text-slate-400 mb-1">Preferred Sectors</div>
                    <div className="text-slate-100">{activeInvestor.preferredSectors.join(' · ') || '—'}</div>
                  </div>
                  {activeInvestor.investmentThesis && (
                    <div>
                      <div className="text-slate-400 mb-1">Investment Thesis</div>
                      <p className="text-slate-200 leading-relaxed">{activeInvestor.investmentThesis}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                      <div className="text-slate-400 mb-1">Portfolio Companies</div>
                      <div className="text-slate-200">
                        {activeInvestor.portfolio.length > 0 ? activeInvestor.portfolio.join(' · ') : 'None recorded'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                      <div className="text-slate-400 mb-1">Recent Investment Activity</div>
                      <div className="text-slate-200">{activeInvestor.investmentActivity || 'No recent activity logged'}</div>
                    </div>
                  </div>
                  <div className="text-slate-400">
                    <span className="text-slate-500">Introduction Preferences: </span>
                    {activeInvestor.introductionPreferences}
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-800/80">
                  <div className="text-xs font-semibold text-slate-200 mb-2">Primary Decision Contacts</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {orgContacts
                      .filter((c) => c.entityId === activeInvestor.id)
                      .map((c) => (
                        <div key={c.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 text-xs">
                          <div className="font-medium text-slate-100">{c.fullName}</div>
                          <div className="text-slate-400">{c.roleTitle}</div>
                          <div className="font-mono text-[11px] text-slate-400 mt-1">{c.email}</div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Multiple Investment Mandates */}
              <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Investment Mandates ({investorMandates.length})
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Each investor may maintain multiple active fund sleeves or co-investment mandates
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openMandateModal()}
                      className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Mandate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePage('ai-matching')}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
                    >
                      <span>Run Matching</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {investorMandates.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No active mandates recorded for this investor. Click “New Mandate” to define thesis and ticket parameters.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/70">
                    {investorMandates.map((m) => (
                      <div key={m.id} className="p-5 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-100">{m.title}</div>
                            <div className="text-slate-400 mt-0.5">
                              {m.stages.join(' / ')} · {m.leadPreference} · {m.geographies.join(', ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                              {formatUsd(m.ticketMinUsd)}–{formatUsd(m.ticketMaxUsd)}
                            </span>
                            <button
                              type="button"
                              onClick={() => openMandateModal(m)}
                              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
                              aria-label="Edit mandate"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {investorMandates.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleArchiveMandate(m)}
                                className="p-1.5 rounded hover:bg-slate-800 text-slate-500 hover:text-rose-400"
                                aria-label="Archive mandate"
                                title="Archive mandate"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-slate-300">Sectors: {m.sectors.join(' · ')}</div>
                        <p className="text-slate-400 leading-relaxed">{m.thesisNotes}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pipeline & Pass History for Investor */}
              <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Deal-Flow & Pass History ({investorIntros.length} intros · {investorPasses.length} passes)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActivePage('introduction-pipeline')}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Open Pipeline →
                  </button>
                </div>
                <div className="divide-y divide-slate-800/70 text-xs">
                  {investorIntros.length === 0 ? (
                    <div className="p-5 text-slate-400">No introductions logged with this investor yet.</div>
                  ) : (
                    investorIntros.map((intro) => {
                      const st = orgStartups.find((s) => s.id === intro.startupId);
                      return (
                        <div key={intro.id} className="px-5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 truncate">{st?.name ?? intro.startupId}</div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              Owner: {intro.assignedOwner} · Introduced {formatShortDate(intro.introducedDate)}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <SemanticStatusText
                              tone={
                                intro.stage === 'Closed / Passed'
                                  ? intro.outcome === 'Invested'
                                    ? 'nominal'
                                    : 'warning'
                                  : 'accent'
                              }
                              label={intro.stage}
                            />
                            {intro.matchScore !== undefined && (
                              <span className="font-mono text-slate-300 tabular-nums">{intro.matchScore}/100</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-8 text-center text-xs text-slate-400">
              No investors registered for this organisation.
            </div>
          )}
        </div>
      </div>

      {/* Investor Modal */}
      <Modal
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        title={editingInv ? 'Edit Investor' : 'Add Investor'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveInvestor} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Investor Name *</label>
              <input required value={iName} onChange={(e) => setIName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Firm / Syndicate Name</label>
              <input value={iFirm} onChange={(e) => setIFirm(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Investor Type</label>
              <select value={iType} onChange={(e) => setIType(e.target.value as InvestorCategoryType)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                <option value="Venture Capital">Venture Capital</option>
                <option value="Angel Investor">Angel Investor</option>
                <option value="Corporate Investor">Corporate Investor</option>
                <option value="Sovereign / Institutional">Sovereign / Institutional</option>
                <option value="Family Office">Family Office</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Geography</label>
              <input value={iLocation} onChange={(e) => setILocation(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Relationship Tier</label>
              <select value={iTier} onChange={(e) => setITier(e.target.value as Investor['relationshipTier'])} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                <option value="Tier 1 Core">Tier 1 Core</option>
                <option value="Active Partner">Active Partner</option>
                <option value="Emerging">Emerging</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">AUM ($M)</label>
              <input type="number" value={iAum} onChange={(e) => setIAum(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Available Capacity ($)</label>
              <input type="number" value={iCapacity} onChange={(e) => setICapacity(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Min Ticket ($)</label>
              <input type="number" value={iTicketMin} onChange={(e) => setITicketMin(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Max Ticket ($)</label>
              <input type="number" value={iTicketMax} onChange={(e) => setITicketMax(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1.5">Investment Stages</label>
            <div className="flex flex-wrap gap-2">
              {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleInvestorStage(st)}
                  className={`px-3 py-1 rounded-lg border text-xs ${
                    iStages.includes(st)
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                      : 'bg-[#0B0F19] border-slate-700 text-slate-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Preferred Sectors (comma separated)</label>
              <input value={iSectors} onChange={(e) => setISectors(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Contact Person</label>
              <input value={iContactPerson} onChange={(e) => setIContactPerson(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Investment Thesis</label>
            <textarea rows={2} value={iThesis} onChange={(e) => setIThesis(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Portfolio Companies (comma separated)</label>
              <input value={iPortfolio} onChange={(e) => setIPortfolio(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Recent Investment Activity</label>
              <input value={iActivity} onChange={(e) => setIActivity(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Introduction Preferences</label>
            <input value={iIntroPrefs} onChange={(e) => setIIntroPrefs(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Notes</label>
            <textarea rows={2} value={iNotes} onChange={(e) => setINotes(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>

          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input type="checkbox" checked={iVerified} onChange={(e) => setIVerified(e.target.checked)} className="accent-emerald-500" />
            <span>Investor profile verified with primary contact</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setInvModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Save Investor</button>
          </div>
        </form>
      </Modal>

      {/* Mandate Modal */}
      <Modal open={mndModalOpen} onClose={() => setMndModalOpen(false)} title={editingMnd ? 'Edit Investment Mandate' : 'Add Investment Mandate'}>
        <form onSubmit={handleSaveMandate} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 mb-1">Mandate Title *</label>
            <input required value={mTitle} onChange={(e) => setMTitle(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Target Sectors (comma separated)</label>
            <input value={mSectors} onChange={(e) => setMSectors(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1.5">Stages</label>
            <div className="flex flex-wrap gap-2">
              {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleMandateStage(st)}
                  className={`px-3 py-1.5 rounded-lg border text-xs ${
                    mStages.includes(st)
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                      : 'bg-[#0B0F19] border-slate-700 text-slate-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Min Ticket (USD)</label>
              <input type="number" value={mMin} onChange={(e) => setMMin(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Max Ticket (USD)</label>
              <input type="number" value={mMax} onChange={(e) => setMMax(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Lead Preference</label>
              <select value={mLead} onChange={(e) => setMLead(e.target.value as InvestmentMandate['leadPreference'])} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                <option value="Lead">Lead</option>
                <option value="Co-lead">Co-lead</option>
                <option value="Follow-on">Follow-on</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Geographies</label>
            <input value={mGeos} onChange={(e) => setMGeos(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Thesis Criteria & Notes</label>
            <textarea rows={2} value={mThesis} onChange={(e) => setMThesis(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setMndModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Save Mandate</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
