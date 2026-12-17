import React from 'react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useBridgeQ } from '../../context/BridgeQContext';
import { NAV_ITEMS, NavItemDef } from './navigationConfig';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUPS: NavItemDef['group'][] = [
  'Core',
  'Phase 1 · MAP (Days 1–30)',
  'Phase 2 · CONNECT (Days 31–60)',
  'Phase 3 · PROVE (Days 61–90)',
  'System',
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    activePage,
    setActivePage,
    sidebarCollapsed,
    setSidebarCollapsed,
    orgIntroductions,
    orgAlerts,
  } = useBridgeQ();

  const pendingApprovals = orgIntroductions.filter((i) =>
    ['Identified', 'Match proposed', 'Readiness review'].includes(i.stage)
  ).length;
  const activeAlerts = orgAlerts.filter((a) => !a.acknowledged && a.category === 'Runway Cliff').length;

  const getRealCount = (id: NavItemDef['id']) => {
    if (id === 'introduction-pipeline' && pendingApprovals > 0) return pendingApprovals;
    if (id === 'funding-cliff-watch' && activeAlerts > 0) return activeAlerts;
    return null;
  };

  const renderNavBody = (collapsed: boolean) => (
    <div className="flex flex-col h-full bg-[#0D1322] border-r border-slate-800/90 select-none">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800/90 shrink-0">
        {!collapsed ? (
          <button
            type="button"
            onClick={() => {
              setActivePage('command-centre');
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white font-display font-bold text-xs shrink-0">
              BQ
            </div>
            <span className="font-display font-semibold text-base tracking-tight text-slate-50 whitespace-nowrap">
              BridgeQ
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActivePage('command-centre')}
            title="BridgeQ"
            className="mx-auto w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white font-display font-bold text-xs"
          >
            BQ
          </button>
        )}

        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5" aria-label="Primary navigation">
        {GROUPS.map((groupName) => {
          const items = NAV_ITEMS.filter((item) => item.group === groupName);
          return (
            <div key={groupName}>
              {!collapsed && groupName !== 'Core' && (
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500 truncate">
                  {groupName}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  const count = getRealCount(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? item.label : undefined}
                      onClick={() => {
                        setActivePage(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-indigo-500/15 text-slate-50 border border-indigo-500/30'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-400' : 'text-slate-400'}`} />
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1 text-left whitespace-nowrap">{item.label}</span>
                          {count !== null && (
                            <span className="font-mono tabular-nums text-[11px] text-slate-300 bg-slate-800 px-1.5 py-0.5 rounded">
                              {count}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Illustrative mode reminder footer (quiet, factual) */}
      {!collapsed && (
        <div className="px-4 py-3 border-t border-slate-800/80 text-[11px] text-slate-500">
          <div>Illustrative Demo Workspace</div>
          <div className="text-slate-600 mt-0.5">Local Adapter · Firestore Ready</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={`hidden lg:block print:hidden shrink-0 transition-[width] duration-150 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavBody(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{renderNavBody(false)}</div>
        </div>
      )}
    </>
  );
};
