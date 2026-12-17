import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building,
  Check,
  ChevronDown,
  ChevronRight,
  Menu,
  Search,
  User,
} from 'lucide-react';
import { useBridgeQ } from '../../context/BridgeQContext';
import { getNavItem } from './navigationConfig';
import { formatShortDate } from '../../utils/formatters';

interface TopBarProps {
  onOpenMobileNav: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileNav }) => {
  const {
    dataset,
    activeOrg,
    activeOrgId,
    setActiveOrgId,
    activePage,
    setActivePage,
    setSearchOpen,
    orgAlerts,
    acknowledgeAlert,
    currentUser,
  } = useBridgeQ();

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const orgRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (orgRef.current && !orgRef.current.contains(target)) setOrgMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const currentNav = getNavItem(activePage);
  const unacknowledgedAlerts = orgAlerts.filter((a) => !a.acknowledged);

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#0B0F19]/95 backdrop-blur-sm border-b border-slate-800/90 px-4 lg:px-6 flex items-center justify-between gap-4 print:hidden">
      {/* Left: Mobile menu + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
          <button
            type="button"
            onClick={() => setActivePage('command-centre')}
            className="text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap hidden sm:inline"
          >
            {activeOrg?.shortCode ?? 'BridgeQ'}
          </button>
          {currentNav.phase && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0 hidden sm:inline" />
              <span className="text-slate-400 whitespace-nowrap hidden md:inline">
                {currentNav.phase}
              </span>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0 hidden sm:inline" />
          <span className="text-slate-100 font-medium truncate whitespace-nowrap">
            {currentNav.label}
          </span>
        </nav>
      </div>

      {/* Right: Global Search, Organisation Selector, Notifications, Profile */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Global search trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 hover:border-slate-700 text-xs text-slate-400 hover:text-slate-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Search ecosystem...</span>
          <kbd className="hidden md:inline-block font-mono text-[10px] text-slate-500 bg-slate-800/80 px-1.5 py-0.5 rounded">
            ⌘K
          </kbd>
        </button>

        {/* Organisation switcher */}
        <div className="relative" ref={orgRef}>
          <button
            type="button"
            onClick={() => setOrgMenuOpen((v) => !v)}
            className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 hover:border-slate-700 text-xs text-slate-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 max-w-[200px]"
          >
            <Building className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="truncate">{activeOrg?.shortCode ?? 'Select Org'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          </button>

          {orgMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-80 bg-[#111827] border border-slate-800 rounded-xl shadow-2xl py-1.5 z-50">
              <div className="px-3 py-1.5 text-[11px] font-medium text-slate-500 border-b border-slate-800/80">
                Incubator / Innovation Centre
              </div>
              {dataset.organisations.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => {
                    setActiveOrgId(org.id);
                    setOrgMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800/70 flex items-start justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{org.name}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {org.activeCohort} · {org.location}
                    </div>
                  </div>
                  {org.id === activeOrgId && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Open notifications"
            className="h-9 w-9 rounded-lg bg-[#111726] border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-300 hover:text-slate-100 transition-colors relative"
          >
            <Bell className="w-4 h-4" />
            {unacknowledgedAlerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-[10px] font-mono font-semibold text-white flex items-center justify-center tabular-nums">
                {unacknowledgedAlerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-96 max-w-[90vw] bg-[#111827] border border-slate-800 rounded-xl shadow-2xl overflow-hidden z-50">
              <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-100">Active Governance Alerts</span>
                <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {unacknowledgedAlerts.length} pending
                </span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80">
                {unacknowledgedAlerts.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    All alerts acknowledged.
                  </div>
                ) : (
                  unacknowledgedAlerts.map((alert) => (
                    <div key={alert.id} className="p-3.5 hover:bg-slate-800/30 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[11px] font-medium ${
                            alert.severity === 'Critical'
                              ? 'text-rose-400'
                              : alert.severity === 'Warning'
                              ? 'text-amber-400'
                              : 'text-blue-400'
                          }`}
                        >
                          {alert.severity} · {alert.category}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatShortDate(alert.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-200 mt-1">{alert.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{alert.description}</p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActivePage(
                              alert.category === 'Intro Approval Pending'
                                ? 'introduction-pipeline'
                                : 'funding-cliff-watch'
                            );
                            setNotifOpen(false);
                          }}
                          className="text-[11px] font-medium text-blue-400 hover:text-blue-300"
                        >
                          Open Workflow
                        </button>
                        <span className="text-slate-700">·</span>
                        <button
                          type="button"
                          onClick={() => acknowledgeAlert(alert.id)}
                          className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
                        >
                          Acknowledge
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile menu */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="h-9 px-2.5 rounded-lg bg-[#111726] border border-slate-800 hover:border-slate-700 flex items-center gap-2 text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <div className="w-5 h-5 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <User className="w-3 h-3" />
            </div>
            <span className="hidden md:inline max-w-[120px] truncate">{currentUser.name}</span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-1.5 w-64 bg-[#111827] border border-slate-800 rounded-xl shadow-2xl p-3 z-50">
              <div className="text-xs font-semibold text-slate-100">{currentUser.name}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{currentUser.role}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">{currentUser.email}</div>
              <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('settings');
                    setProfileOpen(false);
                  }}
                  className="text-left px-2 py-1.5 rounded-md text-xs text-slate-300 hover:bg-slate-800 transition-colors"
                >
                  Account & Audit Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
