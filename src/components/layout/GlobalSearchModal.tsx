import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ArrowRight, X } from 'lucide-react';
import { useBridgeQ } from '../../context/BridgeQContext';
import { NavPageId } from '../../types/domain';

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  targetPage: NavPageId;
  startupId?: string;
  investorId?: string;
}

export const GlobalSearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    orgStartups,
    orgInvestors,
    orgContacts,
    orgMentors,
    orgPartners,
    orgIntroductions,
    setActivePage,
    setSelectedStartupId,
    setSelectedInvestorId,
  } = useBridgeQ();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchResultItem[] = [
      ...orgStartups.map((s) => ({
        id: s.id,
        category: 'Startup',
        title: s.name,
        subtitle: `${s.sector} · ${s.stage} · Readiness ${s.readinessScore}/100`,
        targetPage: 'startup-readiness' as NavPageId,
        startupId: s.id,
      })),
      ...orgInvestors.map((i) => ({
        id: i.id,
        category: 'Investor',
        title: i.name,
        subtitle: `${i.firmType} · ${i.location} · ${i.relationshipTier}`,
        targetPage: 'investor-intelligence' as NavPageId,
        investorId: i.id,
      })),
      ...orgContacts.map((c) => ({
        id: c.id,
        category: 'Contact',
        title: c.fullName,
        subtitle: `${c.roleTitle} · ${c.entityType} · ${c.email}`,
        targetPage: 'ecosystem-directory' as NavPageId,
      })),
      ...orgMentors.map((m) => ({
        id: m.id,
        category: 'Mentor',
        title: m.name,
        subtitle: `${m.affiliation} · ${m.expertise.join(', ')}`,
        targetPage: 'ecosystem-directory' as NavPageId,
      })),
      ...orgPartners.map((p) => ({
        id: p.id,
        category: 'Partner',
        title: p.name,
        subtitle: `${p.partnerType} · ${p.sectorFocus}`,
        targetPage: 'ecosystem-directory' as NavPageId,
      })),
      ...orgIntroductions.map((intro) => {
        const st = orgStartups.find((s) => s.id === intro.startupId)?.name ?? intro.startupId;
        const inv = orgInvestors.find((i) => i.id === intro.investorId)?.name ?? intro.investorId;
        return {
          id: intro.id,
          category: 'Introduction',
          title: `${st} → ${inv}`,
          subtitle: `Stage: ${intro.stage}`,
          targetPage: 'introduction-pipeline' as NavPageId,
        };
      }),
    ];

    if (!q) return list.slice(0, 10);
    return list
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [query, orgStartups, orgInvestors, orgContacts, orgMentors, orgPartners, orgIntroductions]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/70 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
    >
      <div className="w-full max-w-2xl bg-[#111827] border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search startups, investors, contacts, mentors, or introductions..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-200 rounded"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/70">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400">
              No matching records found for “{query}”.
            </div>
          ) : (
            results.map((item) => (
              <button
                key={`${item.category}-${item.id}`}
                type="button"
                onClick={() => {
                  if (item.startupId) setSelectedStartupId(item.startupId);
                  if (item.investorId) setSelectedInvestorId(item.investorId);
                  setActivePage(item.targetPage);
                  setSearchOpen(false);
                }}
                className="w-full px-4 py-3 text-left hover:bg-slate-800/60 flex items-center justify-between gap-4 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-indigo-400">{item.category}</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-medium text-slate-100 truncate">{item.title}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{item.subtitle}</div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
