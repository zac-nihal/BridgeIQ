import {
  LayoutDashboard,
  Building2,
  Share2,
  ClipboardCheck,
  Landmark,
  Sparkles,
  GitPullRequestArrow,
  Flame,
  BarChart3,
  CalendarRange,
  Settings,
  LucideIcon,
} from 'lucide-react';
import { NavPageId, OperatingPhase } from '../../types/domain';

export interface NavItemDef {
  id: NavPageId;
  label: string;
  group: 'Core' | 'Phase 1 · MAP (Days 1–30)' | 'Phase 2 · CONNECT (Days 31–60)' | 'Phase 3 · PROVE (Days 61–90)' | 'System';
  phase?: OperatingPhase;
  icon: LucideIcon;
  subtitle: string;
}

export const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'command-centre',
    label: 'Command Centre',
    group: 'Core',
    icon: LayoutDashboard,
    subtitle: 'Cohort readiness, capital mobilisation, and active approvals',
  },
  {
    id: 'ecosystem-directory',
    label: 'Ecosystem Directory',
    group: 'Phase 1 · MAP (Days 1–30)',
    phase: 'MAP',
    icon: Building2,
    subtitle: 'Startups, investors, mentors, partners, and contacts',
  },
  {
    id: 'network-graph',
    label: 'Network Graph',
    group: 'Phase 1 · MAP (Days 1–30)',
    phase: 'MAP',
    icon: Share2,
    subtitle: 'Interactive stakeholder relationships and warm intro paths',
  },
  {
    id: 'startup-readiness',
    label: 'Startup Readiness',
    group: 'Phase 1 · MAP (Days 1–30)',
    phase: 'MAP',
    icon: ClipboardCheck,
    subtitle: 'Investor readiness passports, domain scores, and data rooms',
  },
  {
    id: 'investor-intelligence',
    label: 'Investor Intelligence',
    group: 'Phase 2 · CONNECT (Days 31–60)',
    phase: 'CONNECT',
    icon: Landmark,
    subtitle: 'Investor profiles, verified investment mandates, and ticket ranges',
  },
  {
    id: 'ai-matching',
    label: 'AI Matching',
    group: 'Phase 2 · CONNECT (Days 31–60)',
    phase: 'CONNECT',
    icon: Sparkles,
    subtitle: 'Evidence-backed startup to investor mandate matching',
  },
  {
    id: 'introduction-pipeline',
    label: 'Introduction Pipeline',
    group: 'Phase 2 · CONNECT (Days 31–60)',
    phase: 'CONNECT',
    icon: GitPullRequestArrow,
    subtitle: 'Human-approved warm introductions and deal-flow tracking',
  },
  {
    id: 'funding-cliff-watch',
    label: 'Funding & Cliff Watch',
    group: 'Phase 3 · PROVE (Days 61–90)',
    phase: 'PROVE',
    icon: Flame,
    subtitle: 'Cash runway monitoring, cliff alerts, and verified funding records',
  },
  {
    id: 'impact-intelligence',
    label: 'Impact Intelligence',
    group: 'Phase 3 · PROVE (Days 61–90)',
    phase: 'PROVE',
    icon: BarChart3,
    subtitle: 'Capital mobilised, conversion analytics, and board impact reports',
  },
  {
    id: 'action-plan',
    label: '90-Day Action Plan',
    group: 'System',
    icon: CalendarRange,
    subtitle: 'Operating milestones across MAP, CONNECT, and PROVE phases',
  },
  {
    id: 'settings',
    label: 'Settings',
    group: 'System',
    icon: Settings,
    subtitle: 'Organisation profile, persistence adapter, and audit log',
  },
];

export function getNavItem(id: NavPageId): NavItemDef {
  return NAV_ITEMS.find((n) => n.id === id) ?? NAV_ITEMS[0];
}
