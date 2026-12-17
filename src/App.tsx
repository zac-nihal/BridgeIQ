import React, { useState } from 'react';
import { BridgeQProvider, useBridgeQ } from './context/BridgeQContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { ToastStack } from './components/layout/ToastStack';
import { CommandCentrePage } from './pages/CommandCentrePage';
import { EcosystemDirectoryPage } from './pages/EcosystemDirectoryPage';
import { NetworkGraphPage } from './pages/NetworkGraphPage';
import { StartupReadinessPage } from './pages/StartupReadinessPage';
import { InvestorIntelligencePage } from './pages/InvestorIntelligencePage';
import { AiMatchingPage } from './pages/AiMatchingPage';
import { IntroductionPipelinePage } from './pages/IntroductionPipelinePage';
import { FundingCliffWatchPage } from './pages/FundingCliffWatchPage';
import { ImpactIntelligencePage } from './pages/ImpactIntelligencePage';
import { ActionPlanPage } from './pages/ActionPlanPage';
import { SettingsPage } from './pages/SettingsPage';

const WorkspaceShell: React.FC = () => {
  const { activePage, loading, error, resetDemoData } = useBridgeQ();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const renderPage = () => {
    if (loading) {
      return (
        <div className="space-y-4">
          <div className="h-8 w-64 bg-slate-800 rounded animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 bg-[#111726] border border-slate-800 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-72 bg-[#111726] border border-slate-800 rounded-xl animate-pulse" />
        </div>
      );
    }

    if (error) {
      return (
        <div className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-6 max-w-lg mx-auto my-12 text-center space-y-3">
          <h2 className="text-sm font-semibold text-rose-200">Unable to Load Workspace Data</h2>
          <p className="text-xs text-rose-300/80">{error}</p>
          <button
            type="button"
            onClick={resetDemoData}
            className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white"
          >
            Restore Demo Workspace
          </button>
        </div>
      );
    }

    switch (activePage) {
      case 'command-centre':
        return <CommandCentrePage />;
      case 'ecosystem-directory':
        return <EcosystemDirectoryPage />;
      case 'network-graph':
        return <NetworkGraphPage />;
      case 'startup-readiness':
        return <StartupReadinessPage />;
      case 'investor-intelligence':
        return <InvestorIntelligencePage />;
      case 'ai-matching':
        return <AiMatchingPage />;
      case 'introduction-pipeline':
        return <IntroductionPipelinePage />;
      case 'funding-cliff-watch':
        return <FundingCliffWatchPage />;
      case 'impact-intelligence':
        return <ImpactIntelligencePage />;
      case 'action-plan':
        return <ActionPlanPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <CommandCentrePage />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
      <GlobalSearchModal />
      <ToastStack />
    </div>
  );
};

export default function App() {
  return (
    <BridgeQProvider>
      <WorkspaceShell />
    </BridgeQProvider>
  );
}
