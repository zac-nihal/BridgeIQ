import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityLogEntry,
  Alert,
  AuditEvent,
  BridgeQDataset,
  CapitalAttribution,
  Contact,
  CurrencyCode,
  DataCleanupTask,
  DocumentRecord,
  FollowUpActivity,
  FundingRecord,
  FundingStageStatus,
  Introduction,
  IntroductionGateSnapshot,
  IntroductionStage,
  InvestmentMandate,
  Investor,
  Match,
  MatchingFactorWeights,
  Mentor,
  Milestone,
  NavPageId,
  Organisation,
  Partner,
  PassCoachingTask,
  PassRecord,
  ReadinessAssessment,
  ReadinessBandThresholds,
  ReadinessCriterionWeights,
  Relationship,
  RelationshipInteraction,
  RunwayRiskThresholds,
  RunwaySnapshot,
  Startup,
} from '../types/domain';
import { dataAdapter } from '../services/dataAdapter';
import { createEntityId } from '../utils/formatters';
import {
  DEFAULT_READINESS_THRESHOLDS,
  DEFAULT_READINESS_WEIGHTS,
  bandToLegacyTier,
  computeWeightedReadinessScore,
  getReadinessBand,
} from '../utils/readiness';
import {
  DEFAULT_RUNWAY_THRESHOLDS,
  computeRunwayMetrics,
  convertToQar,
  formatCurrency,
  normaliseRiskLevel,
} from '../utils/proveMetrics';

export interface UserProfile {
  name: string;
  role: string;
  email: string;
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface BridgeQContextValue {
  dataset: BridgeQDataset;
  loading: boolean;
  error: string | null;
  activeOrgId: string;
  setActiveOrgId: (orgId: string) => void;
  activeOrg: Organisation | undefined;
  activePage: NavPageId;
  setActivePage: (page: NavPageId) => void;
  selectedStartupId: string | null;
  setSelectedStartupId: (id: string | null) => void;
  selectedInvestorId: string | null;
  setSelectedInvestorId: (id: string | null) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  searchOpen: boolean;
  setSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  currentUser: UserProfile;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile>>;
  toasts: ToastNotice[];
  pushToast: (type: ToastNotice['type'], message: string) => void;
  dismissToast: (id: string) => void;

  // Scoped collections for active organisation
  orgStartups: Startup[];
  orgInvestors: Investor[];
  orgMentors: Mentor[];
  orgPartners: Partner[];
  orgContacts: Contact[];
  orgRelationships: Relationship[];
  orgAssessments: ReadinessAssessment[];
  orgMandates: InvestmentMandate[];
  orgMatches: Match[];
  orgIntroductions: Introduction[];
  orgPassLedger: PassRecord[];
  orgFollowUps: FollowUpActivity[];
  orgFundingRecords: FundingRecord[];
  orgRunwaySnapshots: RunwaySnapshot[];
  orgAlerts: Alert[];
  orgMilestones: Milestone[];
  orgDocuments: DocumentRecord[];
  orgCleanupTasks: DataCleanupTask[];
  orgAuditEvents: AuditEvent[];

  // Actions
  resetDemoData: () => Promise<void>;
  upsertStartup: (startup: Omit<Startup, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<Startup>;
  bulkImportStartups: (rows: Array<Partial<Startup> & { name: string }>) => Promise<number>;
  bulkImportInvestors: (rows: Array<Partial<Investor> & { name: string }>) => Promise<number>;
  archiveEntity: (collection: 'startups' | 'investors' | 'mentors' | 'partners' | 'contacts', id: string, label: string) => Promise<void>;
  verifyDirectoryRecord: (
    collection: 'startups' | 'investors' | 'mentors' | 'partners' | 'contacts' | 'relationships',
    id: string,
    label: string
  ) => Promise<void>;
  appendEntityActivity: (
    collection: 'startups' | 'investors' | 'mentors' | 'partners',
    id: string,
    entry: Omit<ActivityLogEntry, 'id'>
  ) => Promise<void>;
  upsertInvestor: (investor: Omit<Investor, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<Investor>;
  upsertContact: (contact: Omit<Contact, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<Contact>;
  addMentor: (mentor: Omit<Mentor, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  addPartner: (partner: Omit<Partner, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  addRelationship: (rel: Omit<Relationship, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  addRelationshipInteraction: (relationshipId: string, interaction: Omit<RelationshipInteraction, 'id'>) => Promise<void>;
  saveReadinessAssessment: (assessment: Omit<ReadinessAssessment, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  updateReadinessSettings: (weights: ReadinessCriterionWeights, thresholds: ReadinessBandThresholds) => Promise<void>;
  addDocumentRecord: (doc: Omit<DocumentRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => Promise<void>;
  addCleanupTask: (task: Omit<DataCleanupTask, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => Promise<void>;
  updateCleanupTaskStatus: (taskId: string, status: DataCleanupTask['status']) => Promise<void>;
  mergeDuplicateContact: (keepId: string, removeId: string) => Promise<void>;
  upsertMandate: (mandate: Omit<InvestmentMandate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  updateMatchingWeights: (weights: MatchingFactorWeights) => Promise<void>;
  addOrUpdateMatch: (match: Omit<Match, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<Match>;
  updateMatchStatus: (matchId: string, status: Match['status']) => Promise<void>;
  stageIntroductionFromMatch: (match: Match, draftSubject: string, draftBody: string) => Promise<Introduction>;
  createIntroduction: (intro: Omit<Introduction, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => Promise<Introduction>;
  approveAndSendIntroduction: (introId: string, approvalNotes: string, updatedSubject: string, updatedBody: string) => Promise<void>;
  approveIntroductionWithGate: (params: {
    introId: string;
    gateSnapshot: IntroductionGateSnapshot;
    approvalNotes: string;
    updatedSubject: string;
    updatedBody: string;
    overrideReason?: string;
    markSentImmediately?: boolean;
  }) => Promise<void>;
  updateIntroductionDetails: (
    introId: string,
    patch: Partial<Pick<Introduction, 'stage' | 'meetingDate' | 'nextFollowUpDate' | 'meetingNotes' | 'investorFeedback' | 'assignedOwner' | 'outcome'>>
  ) => Promise<void>;
  recordInvestorPass: (params: {
    introductionId: string;
    rejectionReason: string;
    investorFeedback: string;
    coachingTasks: Array<Omit<PassCoachingTask, 'id'>>;
    revisitDate?: string;
  }) => Promise<void>;
  togglePassCoachingTask: (passId: string, taskId: string) => Promise<void>;
  completePassReReview: (passId: string, notes: string) => Promise<void>;
  advanceIntroductionStage: (introId: string, stage: IntroductionStage) => Promise<void>;
  addFollowUpActivity: (activity: Omit<FollowUpActivity, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => Promise<void>;
  saveRunwaySnapshot: (snapshot: {
    startupId: string;
    snapshotDate: string;
    currency: CurrencyCode;
    fxRateToQar?: number;
    conversionDate?: string;
    cashBalance: number;
    monthlyOperatingExpenses: number;
    monthlyRevenue: number;
    existingFunding: number;
    expectedFundraisingAmount: number;
    fundingTargetDate?: string;
    fundingSources: string[];
  }) => Promise<void>;
  updateRunwayRiskThresholds: (thresholds: RunwayRiskThresholds) => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  addFundingRecord: (
    record: Omit<
      FundingRecord,
      'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'verifiedBy' | 'verifiedAt' | 'verificationStatus'
    > & { verifyImmediately: boolean }
  ) => Promise<boolean>;
  updateFundingRecord: (
    recordId: string,
    patch: Partial<
      Pick<
        FundingRecord,
        | 'status'
        | 'amount'
        | 'currency'
        | 'fxRateToQar'
        | 'conversionDate'
        | 'closeDate'
        | 'supportingEvidence'
        | 'linkedIntroductionId'
        | 'attribution'
        | 'notes'
        | 'roundType'
      >
    >
  ) => Promise<void>;
  verifyFundingRecord: (recordId: string) => Promise<void>;
  upsertMilestone: (milestone: Omit<Milestone, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => Promise<void>;
  updateOrganisation: (org: Partial<Organisation> & { id: string }) => Promise<void>;
  logAiAuditEvent: (entityType: string, entityId: string, entityLabel: string, summary: string) => Promise<void>;
}

const EMPTY_DATASET: BridgeQDataset = {
  organisations: [],
  startups: [],
  investors: [],
  mentors: [],
  partners: [],
  contacts: [],
  relationships: [],
  readinessAssessments: [],
  investmentMandates: [],
  matches: [],
  introductions: [],
  passLedger: [],
  followUpActivities: [],
  fundingRecords: [],
  runwaySnapshots: [],
  alerts: [],
  milestones: [],
  documents: [],
  dataCleanupTasks: [],
  auditEvents: [],
};

const BridgeQContext = createContext<BridgeQContextValue | null>(null);

export const BridgeQProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dataset, setDataset] = useState<BridgeQDataset>(EMPTY_DATASET);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeOrgId, setActiveOrgId] = useState('org-qsti-01');
  const [activePage, setActivePage] = useState<NavPageId>('command-centre');
  const [selectedStartupId, setSelectedStartupId] = useState<string | null>(null);
  const [selectedInvestorId, setSelectedInvestorId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile>({
    name: 'Noura Al-Thani',
    role: 'Programme Director',
    email: 'noura.althani@bridgeq.example.qa',
  });

  const pushToast = useCallback((type: ToastNotice['type'], message: string) => {
    const id = createEntityId('tst');
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    dataAdapter
      .loadDataset()
      .then((loaded) => {
        if (!mounted) return;
        setDataset(loaded);
        if (loaded.organisations.length > 0) {
          setActiveOrgId((prev) =>
            loaded.organisations.some((o) => o.id === prev) ? prev : loaded.organisations[0].id
          );
        }
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Failed to load ecosystem dataset.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const persistUpdate = useCallback(
    async (updater: (prev: BridgeQDataset) => BridgeQDataset) => {
      let nextState!: BridgeQDataset;
      setDataset((prev) => {
        nextState = updater(prev);
        return nextState;
      });
      await dataAdapter.saveDataset(nextState);
    },
    []
  );

  const appendAudit = useCallback(
    (
      prev: BridgeQDataset,
      action: AuditEvent['action'],
      entityType: string,
      entityId: string,
      entityLabel: string,
      summary: string,
      organisationId = activeOrgId
    ): AuditEvent[] => {
      const event: AuditEvent = {
        id: createEntityId('aud'),
        organisationId,
        timestamp: new Date().toISOString(),
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action,
        entityType,
        entityId,
        entityLabel,
        summary,
      };
      return [event, ...prev.auditEvents];
    },
    [activeOrgId, currentUser.name, currentUser.role]
  );

  const activeOrg = useMemo(
    () => dataset.organisations.find((o) => o.id === activeOrgId) ?? dataset.organisations[0],
    [dataset.organisations, activeOrgId]
  );

  const orgStartups = useMemo(
    () => dataset.startups.filter((s) => s.organisationId === activeOrgId && s.recordStatus !== 'archived'),
    [dataset.startups, activeOrgId]
  );
  const orgInvestors = useMemo(
    () => dataset.investors.filter((i) => i.organisationId === activeOrgId && i.recordStatus !== 'archived'),
    [dataset.investors, activeOrgId]
  );
  const orgMentors = useMemo(
    () => dataset.mentors.filter((m) => m.organisationId === activeOrgId && m.recordStatus !== 'archived'),
    [dataset.mentors, activeOrgId]
  );
  const orgPartners = useMemo(
    () => dataset.partners.filter((p) => p.organisationId === activeOrgId && p.recordStatus !== 'archived'),
    [dataset.partners, activeOrgId]
  );
  const orgContacts = useMemo(
    () => dataset.contacts.filter((c) => c.organisationId === activeOrgId && c.recordStatus !== 'archived'),
    [dataset.contacts, activeOrgId]
  );
  const orgRelationships = useMemo(
    () => dataset.relationships.filter((r) => r.organisationId === activeOrgId && r.recordStatus !== 'archived'),
    [dataset.relationships, activeOrgId]
  );
  const orgAssessments = useMemo(
    () => dataset.readinessAssessments.filter((a) => a.organisationId === activeOrgId),
    [dataset.readinessAssessments, activeOrgId]
  );
  const orgMandates = useMemo(
    () => dataset.investmentMandates.filter((m) => m.organisationId === activeOrgId && m.recordStatus !== 'archived'),
    [dataset.investmentMandates, activeOrgId]
  );
  const orgMatches = useMemo(
    () => dataset.matches.filter((m) => m.organisationId === activeOrgId),
    [dataset.matches, activeOrgId]
  );
  const orgIntroductions = useMemo(
    () => dataset.introductions.filter((i) => i.organisationId === activeOrgId),
    [dataset.introductions, activeOrgId]
  );
  const orgPassLedger = useMemo(
    () => (dataset.passLedger ?? []).filter((p) => p.organisationId === activeOrgId),
    [dataset.passLedger, activeOrgId]
  );
  const orgFollowUps = useMemo(
    () => dataset.followUpActivities.filter((f) => f.organisationId === activeOrgId),
    [dataset.followUpActivities, activeOrgId]
  );
  const orgFundingRecords = useMemo(
    () => dataset.fundingRecords.filter((f) => f.organisationId === activeOrgId),
    [dataset.fundingRecords, activeOrgId]
  );
  const orgRunwaySnapshots = useMemo(
    () => dataset.runwaySnapshots.filter((r) => r.organisationId === activeOrgId),
    [dataset.runwaySnapshots, activeOrgId]
  );
  const orgAlerts = useMemo(
    () => dataset.alerts.filter((a) => a.organisationId === activeOrgId),
    [dataset.alerts, activeOrgId]
  );
  const orgMilestones = useMemo(
    () => dataset.milestones.filter((m) => m.organisationId === activeOrgId),
    [dataset.milestones, activeOrgId]
  );
  const orgDocuments = useMemo(
    () => dataset.documents.filter((d) => d.organisationId === activeOrgId && d.recordStatus !== 'archived'),
    [dataset.documents, activeOrgId]
  );
  const orgCleanupTasks = useMemo(
    () => dataset.dataCleanupTasks.filter((t) => t.organisationId === activeOrgId),
    [dataset.dataCleanupTasks, activeOrgId]
  );
  const orgAuditEvents = useMemo(
    () => dataset.auditEvents.filter((e) => e.organisationId === activeOrgId),
    [dataset.auditEvents, activeOrgId]
  );

  const resetDemoData = useCallback(async () => {
    const fresh = await dataAdapter.resetToDemo();
    setDataset(fresh);
    pushToast('info', 'Workspace restored to illustrative Qatar demo dataset.');
  }, [pushToast]);

  const upsertStartup = useCallback(
    async (input: Omit<Startup, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      let saved!: Startup;
      await persistUpdate((prev) => {
        const existing = input.id ? prev.startups.find((s) => s.id === input.id) : undefined;
        if (existing) {
          saved = {
            ...existing,
            ...input,
            id: existing.id,
            updatedAt: now,
            updatedBy: currentUser.name,
            activityHistory: [
              {
                id: createEntityId('act'),
                date: now.slice(0, 10),
                actor: currentUser.name,
                type: 'Profile Update',
                summary: `Updated startup record (${input.stage}, target ${input.targetRaiseUsd.toLocaleString()} USD).`,
              },
              ...(existing.activityHistory ?? []),
            ],
          };
          return {
            ...prev,
            startups: prev.startups.map((s) => (s.id === existing.id ? saved : s)),
            auditEvents: appendAudit(prev, 'UPDATE', 'Startup', saved.id, saved.name, `Updated startup profile (${saved.stage}, ${saved.sector}).`),
          };
        }
        saved = {
          ...input,
          id: createEntityId('stp'),
          activityHistory: [
            {
              id: createEntityId('act'),
              date: now.slice(0, 10),
              actor: currentUser.name,
              type: 'Profile Update',
              summary: `Registered startup in ${input.cohort}.`,
            },
          ],
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
        };
        return {
          ...prev,
          startups: [saved, ...prev.startups],
          auditEvents: appendAudit(prev, 'CREATE', 'Startup', saved.id, saved.name, `Registered startup in ${saved.cohort}.`),
        };
      });
      pushToast('success', `${saved.name} saved.`);
      return saved;
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const bulkImportStartups = useCallback(
    async (rows: Array<Partial<Startup> & { name: string }>) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const created: Startup[] = rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          id: createEntityId('stp'),
          organisationId: activeOrgId,
          name: r.name.trim(),
          sector: r.sector || 'Technology',
          industry: r.industry || r.sector || 'Software',
          foundedYear: r.foundedYear || 2025,
          foundingDate: r.foundingDate || `${r.foundedYear || 2025}-01-01`,
          location: r.location || 'Doha, Qatar',
          website: r.website || '',
          founders: r.founders ?? [],
          teamSize: r.teamSize || 1,
          stage: r.stage || 'Pre-Seed',
          cohort: r.cohort || activeOrg?.activeCohort || 'Cohort 08 · Autumn 2026',
          summary: r.summary || 'Imported via CSV Ecosystem Directory loader.',
          product: r.product || '',
          traction: r.traction || '',
          arrUsd: r.arrUsd || 0,
          existingFundingUsd: r.existingFundingUsd || 0,
          fundraisingRequirement: r.fundraisingRequirement || 'Preparing Round',
          targetRaiseUsd: r.targetRaiseUsd || 0,
          cashBalanceUsd: r.cashBalanceUsd || 0,
          monthlyBurnUsd: r.monthlyBurnUsd || 0,
          jobsCreated: r.jobsCreated || r.teamSize || 1,
          patentsOrIpCount: r.patentsOrIpCount || 0,
          primaryContactId: '',
          assignedProgrammeManager: r.assignedProgrammeManager || currentUser.name,
          lastVerifiedDate: today,
          readinessScore: r.readinessScore || 40,
          verificationStatus: 'unverified',
          activityHistory: [
            { id: createEntityId('act'), date: today, actor: currentUser.name, type: 'Profile Update', summary: 'Imported from CSV.' },
          ],
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'active',
        }));

      if (created.length === 0) return 0;
      await persistUpdate((prev) => ({
        ...prev,
        startups: [...created, ...prev.startups],
        auditEvents: appendAudit(prev, 'CREATE', 'Startup', 'csv-import', `${created.length} Startups`, `Bulk CSV import of ${created.length} startup records.`),
      }));
      pushToast('success', `Imported ${created.length} startup record(s).`);
      return created.length;
    },
    [activeOrg?.activeCohort, activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const bulkImportInvestors = useCallback(
    async (rows: Array<Partial<Investor> & { name: string }>) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const created: Investor[] = rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          id: createEntityId('inv'),
          organisationId: activeOrgId,
          name: r.name.trim(),
          firm: r.firm || r.name.trim(),
          firmType: r.firmType || 'Venture Capital',
          location: r.location || 'Doha, Qatar',
          aumUsdMillions: r.aumUsdMillions || 0,
          availableCapacityUsd: r.availableCapacityUsd || 0,
          investmentStages: r.investmentStages ?? ['Seed'],
          preferredSectors: r.preferredSectors ?? [],
          ticketMinUsd: r.ticketMinUsd || 100000,
          ticketMaxUsd: r.ticketMaxUsd || 1000000,
          investmentThesis: r.investmentThesis || '',
          portfolio: r.portfolio ?? [],
          investmentActivity: r.investmentActivity || '',
          contactPerson: r.contactPerson || '',
          introductionPreferences: r.introductionPreferences || 'Warm intro via programme manager.',
          activeMandateCount: 0,
          primaryContactId: '',
          relationshipTier: r.relationshipTier || 'Emerging',
          lastVerifiedDate: today,
          verificationStatus: 'unverified',
          notes: r.notes || 'Imported via CSV.',
          activityHistory: [
            { id: createEntityId('act'), date: today, actor: currentUser.name, type: 'Profile Update', summary: 'Imported from CSV.' },
          ],
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'active',
        }));

      if (created.length === 0) return 0;
      await persistUpdate((prev) => ({
        ...prev,
        investors: [...created, ...prev.investors],
        auditEvents: appendAudit(prev, 'CREATE', 'Investor', 'csv-import', `${created.length} Investors`, `Bulk CSV import of ${created.length} investor records.`),
      }));
      pushToast('success', `Imported ${created.length} investor record(s).`);
      return created.length;
    },
    [activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const archiveEntity = useCallback(
    async (collection: 'startups' | 'investors' | 'mentors' | 'partners' | 'contacts', id: string, label: string) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        [collection]: prev[collection].map((item) =>
          item.id === id ? { ...item, recordStatus: 'archived', updatedAt: now, updatedBy: currentUser.name } : item
        ),
        auditEvents: appendAudit(prev, 'ARCHIVE', collection, id, label, `Archived ${label} from active directory.`),
      }));
      pushToast('info', `${label} archived.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const verifyDirectoryRecord = useCallback(
    async (
      collection: 'startups' | 'investors' | 'mentors' | 'partners' | 'contacts' | 'relationships',
      id: string,
      label: string
    ) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      await persistUpdate((prev) => ({
        ...prev,
        [collection]: prev[collection].map((item) =>
          item.id === id
            ? {
                ...item,
                verificationStatus: 'verified',
                lastVerifiedDate: today,
                recordStatus: item.recordStatus === 'draft' ? 'verified' : item.recordStatus,
                updatedAt: now,
                updatedBy: currentUser.name,
              }
            : item
        ),
        auditEvents: appendAudit(prev, 'VERIFY', collection, id, label, `Human-verified record on ${today}.`),
      }));
      pushToast('success', `${label} marked verified.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const appendEntityActivity = useCallback(
    async (
      collection: 'startups' | 'investors' | 'mentors' | 'partners',
      id: string,
      entry: Omit<ActivityLogEntry, 'id'>
    ) => {
      const now = new Date().toISOString();
      const fullEntry: ActivityLogEntry = { ...entry, id: createEntityId('act') };
      await persistUpdate((prev) => ({
        ...prev,
        [collection]: prev[collection].map((item) =>
          item.id === id
            ? {
                ...item,
                activityHistory: [fullEntry, ...(item.activityHistory ?? [])],
                updatedAt: now,
                updatedBy: currentUser.name,
              }
            : item
        ),
        auditEvents: appendAudit(prev, 'UPDATE', collection, id, entry.type, entry.summary),
      }));
      pushToast('success', 'Activity logged.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const upsertInvestor = useCallback(
    async (input: Omit<Investor, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      let saved!: Investor;
      await persistUpdate((prev) => {
        const existing = input.id ? prev.investors.find((i) => i.id === input.id) : undefined;
        if (existing) {
          saved = {
            ...existing,
            ...input,
            id: existing.id,
            updatedAt: now,
            updatedBy: currentUser.name,
            activityHistory: [
              {
                id: createEntityId('act'),
                date: now.slice(0, 10),
                actor: currentUser.name,
                type: 'Profile Update',
                summary: `Updated investor details (${input.firmType}).`,
              },
              ...(existing.activityHistory ?? []),
            ],
          };
          return {
            ...prev,
            investors: prev.investors.map((i) => (i.id === existing.id ? saved : i)),
            auditEvents: appendAudit(prev, 'UPDATE', 'Investor', saved.id, saved.name, `Updated investor record (${saved.firmType}).`),
          };
        }
        saved = {
          ...input,
          id: createEntityId('inv'),
          activityHistory: [
            {
              id: createEntityId('act'),
              date: now.slice(0, 10),
              actor: currentUser.name,
              type: 'Profile Update',
              summary: `Registered ${input.firmType} in directory.`,
            },
          ],
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
        };
        return {
          ...prev,
          investors: [saved, ...prev.investors],
          auditEvents: appendAudit(prev, 'CREATE', 'Investor', saved.id, saved.name, `Added investor ${saved.name}.`),
        };
      });
      pushToast('success', `${saved.name} saved.`);
      return saved;
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const upsertContact = useCallback(
    async (input: Omit<Contact, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      let saved!: Contact;
      await persistUpdate((prev) => {
        const existing = input.id ? prev.contacts.find((c) => c.id === input.id) : undefined;
        if (existing) {
          saved = { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name };
          return {
            ...prev,
            contacts: prev.contacts.map((c) => (c.id === existing.id ? saved : c)),
            auditEvents: appendAudit(prev, 'UPDATE', 'Contact', saved.id, saved.fullName, `Updated contact details for ${saved.fullName}.`),
          };
        }
        saved = {
          ...input,
          id: createEntityId('cnt'),
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
        };
        return {
          ...prev,
          contacts: [saved, ...prev.contacts],
          auditEvents: appendAudit(prev, 'CREATE', 'Contact', saved.id, saved.fullName, `Added stakeholder contact ${saved.fullName}.`),
        };
      });
      pushToast('success', `Contact ${saved.fullName} saved.`);
      return saved;
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addMentor = useCallback(
    async (input: Omit<Mentor, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id ? prev.mentors.find((m) => m.id === input.id) : undefined;
        const mentor: Mentor = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('mnt'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        return {
          ...prev,
          mentors: existing ? prev.mentors.map((m) => (m.id === existing.id ? mentor : m)) : [mentor, ...prev.mentors],
          auditEvents: appendAudit(prev, existing ? 'UPDATE' : 'CREATE', 'Mentor', mentor.id, mentor.name, `${existing ? 'Updated' : 'Added'} mentor ${mentor.name}.`),
        };
      });
      pushToast('success', `Mentor ${input.name} saved.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addPartner = useCallback(
    async (input: Omit<Partner, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id ? prev.partners.find((p) => p.id === input.id) : undefined;
        const partner: Partner = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('prt'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        return {
          ...prev,
          partners: existing ? prev.partners.map((p) => (p.id === existing.id ? partner : p)) : [partner, ...prev.partners],
          auditEvents: appendAudit(prev, existing ? 'UPDATE' : 'CREATE', 'Partner', partner.id, partner.name, `${existing ? 'Updated' : 'Added'} ${partner.ecosystemCategory} ${partner.name}.`),
        };
      });
      pushToast('success', `${input.name} saved.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addRelationship = useCallback(
    async (input: Omit<Relationship, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id ? prev.relationships.find((r) => r.id === input.id) : undefined;
        const rel: Relationship = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('rel'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        return {
          ...prev,
          relationships: existing ? prev.relationships.map((r) => (r.id === existing.id ? rel : r)) : [rel, ...prev.relationships],
          auditEvents: appendAudit(prev, existing ? 'UPDATE' : 'CREATE', 'Relationship', rel.id, rel.relationshipType, `${existing ? 'Updated' : 'Mapped'} ${rel.relationshipType} link (${rel.strength}).`),
        };
      });
      pushToast('success', 'Ecosystem relationship saved.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addRelationshipInteraction = useCallback(
    async (relationshipId: string, interaction: Omit<RelationshipInteraction, 'id'>) => {
      const now = new Date().toISOString();
      const full: RelationshipInteraction = { ...interaction, id: createEntityId('rin') };
      await persistUpdate((prev) => ({
        ...prev,
        relationships: prev.relationships.map((r) =>
          r.id === relationshipId
            ? {
                ...r,
                interactions: [full, ...(r.interactions ?? [])],
                lastInteractionDate: interaction.date,
                updatedAt: now,
                updatedBy: currentUser.name,
              }
            : r
        ),
        auditEvents: appendAudit(prev, 'UPDATE', 'Relationship', relationshipId, interaction.type, `Logged interaction: ${interaction.summary}`),
      }));
      pushToast('success', 'Relationship interaction logged.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const saveReadinessAssessment = useCallback(
    async (input: Omit<ReadinessAssessment, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id
          ? prev.readinessAssessments.find((a) => a.id === input.id)
          : prev.readinessAssessments.find((a) => a.startupId === input.startupId);
        const saved: ReadinessAssessment = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('rda'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };

        const startup = prev.startups.find((s) => s.id === saved.startupId);
        return {
          ...prev,
          readinessAssessments: existing
            ? prev.readinessAssessments.map((a) => (a.id === existing.id ? saved : a))
            : [saved, ...prev.readinessAssessments],
          startups: prev.startups.map((s) =>
            s.id === saved.startupId
              ? {
                  ...s,
                  readinessScore: saved.overallScore,
                  verificationStatus: saved.verificationStatus,
                  lastVerifiedDate: saved.verificationStatus === 'verified' ? now.slice(0, 10) : s.lastVerifiedDate,
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : s
          ),
          auditEvents: appendAudit(
            prev,
            saved.verificationStatus === 'verified' ? 'VERIFY' : 'UPDATE',
            'ReadinessAssessment',
            saved.id,
            `${startup?.name ?? saved.startupId} (${saved.overallScore}/100)`,
            `Saved 6-criteria readiness passport (${saved.bandLabel}, ${saved.verificationStatus}).`
          ),
        };
      });
      pushToast('success', 'Startup Readiness Passport updated.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const updateReadinessSettings = useCallback(
    async (weights: ReadinessCriterionWeights, thresholds: ReadinessBandThresholds) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const updatedOrgs = prev.organisations.map((o) =>
          o.id === activeOrgId
            ? { ...o, readinessWeights: weights, readinessThresholds: thresholds, updatedAt: now, updatedBy: currentUser.name }
            : o
        );

        const updatedAssessments = prev.readinessAssessments.map((a) => {
          if (a.organisationId !== activeOrgId || !a.criteria) return a;
          const criteriaWithWeights = {
            ...a.criteria,
            teamStrength: { ...a.criteria.teamStrength, weightPercent: weights.teamStrength },
            productTechnology: { ...a.criteria.productTechnology, weightPercent: weights.productTechnology },
            marketValidation: { ...a.criteria.marketValidation, weightPercent: weights.marketValidation },
            businessModelTraction: { ...a.criteria.businessModelTraction, weightPercent: weights.businessModelTraction },
            financialReadiness: { ...a.criteria.financialReadiness, weightPercent: weights.financialReadiness },
            fundraisingReadiness: { ...a.criteria.fundraisingReadiness, weightPercent: weights.fundraisingReadiness },
          };
          const score = computeWeightedReadinessScore(criteriaWithWeights, weights);
          const bandLabel = getReadinessBand(score, thresholds);
          return {
            ...a,
            criteria: criteriaWithWeights,
            overallScore: score,
            bandLabel,
            tierLabel: bandToLegacyTier(bandLabel),
            updatedAt: now,
            updatedBy: currentUser.name,
          };
        });

        const updatedStartups = prev.startups.map((s) => {
          const matchAss = updatedAssessments.find((a) => a.startupId === s.id);
          return matchAss ? { ...s, readinessScore: matchAss.overallScore } : s;
        });

        return {
          ...prev,
          organisations: updatedOrgs,
          readinessAssessments: updatedAssessments,
          startups: updatedStartups,
          auditEvents: appendAudit(
            prev,
            'UPDATE',
            'Organisation',
            activeOrgId,
            'Readiness Rubric Config',
            `Updated readiness weights and band thresholds (${thresholds.investorReadyMin}/${thresholds.nearlyReadyMin}/${thresholds.needsImprovementMin}).`
          ),
        };
      });
      pushToast('success', 'Readiness weights and band thresholds saved across cohort.');
    },
    [activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addDocumentRecord = useCallback(
    async (input: Omit<DocumentRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => {
      const now = new Date().toISOString();
      const doc: DocumentRecord = {
        ...input,
        id: createEntityId('doc'),
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
        updatedBy: currentUser.name,
      };
      await persistUpdate((prev) => ({
        ...prev,
        documents: [doc, ...prev.documents],
        auditEvents: appendAudit(prev, 'CREATE', 'DocumentRecord', doc.id, doc.title, `Uploaded ${doc.docCategory} (${doc.verificationStatus}).`),
      }));
      pushToast('success', `Document "${doc.title}" attached.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addCleanupTask = useCallback(
    async (input: Omit<DataCleanupTask, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => {
      const now = new Date().toISOString();
      const task: DataCleanupTask = {
        ...input,
        id: createEntityId('cln'),
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
        updatedBy: currentUser.name,
      };
      await persistUpdate((prev) => ({
        ...prev,
        dataCleanupTasks: [task, ...prev.dataCleanupTasks],
        auditEvents: appendAudit(prev, 'CREATE', 'DataCleanupTask', task.id, task.entityLabel, `Assigned ${task.issueType} task to ${task.assignedTo}.`),
      }));
      pushToast('success', `Cleanup task assigned to ${task.assignedTo}.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const updateCleanupTaskStatus = useCallback(
    async (taskId: string, status: DataCleanupTask['status']) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const t = prev.dataCleanupTasks.find((x) => x.id === taskId);
        return {
          ...prev,
          dataCleanupTasks: prev.dataCleanupTasks.map((x) =>
            x.id === taskId ? { ...x, status, updatedAt: now, updatedBy: currentUser.name } : x
          ),
          auditEvents: appendAudit(prev, 'UPDATE', 'DataCleanupTask', taskId, t?.entityLabel ?? taskId, `Marked cleanup task ${status}.`),
        };
      });
      pushToast('info', `Cleanup task marked ${status}.`);
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const mergeDuplicateContact = useCallback(
    async (keepId: string, removeId: string) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const kept = prev.contacts.find((c) => c.id === keepId);
        const removed = prev.contacts.find((c) => c.id === removeId);
        return {
          ...prev,
          contacts: prev.contacts.map((c) =>
            c.id === removeId ? { ...c, recordStatus: 'archived', updatedAt: now, updatedBy: currentUser.name } : c
          ),
          dataCleanupTasks: prev.dataCleanupTasks.map((t) =>
            t.entityId === removeId ? { ...t, status: 'Resolved', updatedAt: now, updatedBy: currentUser.name } : t
          ),
          auditEvents: appendAudit(
            prev,
            'ARCHIVE',
            'Contact',
            removeId,
            removed?.fullName ?? removeId,
            `Merged duplicate contact into ${kept?.fullName ?? keepId}.`
          ),
        };
      });
      pushToast('success', 'Duplicate contact merged and archived.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const upsertMandate = useCallback(
    async (input: Omit<InvestmentMandate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id ? prev.investmentMandates.find((m) => m.id === input.id) : undefined;
        const saved: InvestmentMandate = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('mnd'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        return {
          ...prev,
          investmentMandates: existing
            ? prev.investmentMandates.map((m) => (m.id === existing.id ? saved : m))
            : [saved, ...prev.investmentMandates],
          auditEvents: appendAudit(prev, existing ? 'UPDATE' : 'CREATE', 'InvestmentMandate', saved.id, saved.title, `Saved mandate ${saved.title}.`),
        };
      });
      pushToast('success', 'Investment mandate saved.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addOrUpdateMatch = useCallback(
    async (input: Omit<Match, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      let saved!: Match;
      await persistUpdate((prev) => {
        const existing = input.id
          ? prev.matches.find((m) => m.id === input.id)
          : prev.matches.find((m) => m.startupId === input.startupId && m.investorId === input.investorId);
        saved = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('mtc'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        const st = prev.startups.find((s) => s.id === saved.startupId)?.name ?? saved.startupId;
        const inv = prev.investors.find((i) => i.id === saved.investorId)?.name ?? saved.investorId;
        return {
          ...prev,
          matches: existing ? prev.matches.map((m) => (m.id === existing.id ? saved : m)) : [saved, ...prev.matches],
          auditEvents: appendAudit(
            prev,
            saved.origin === 'ai_suggested' ? 'AI_GENERATE' : 'CREATE',
            'Match',
            saved.id,
            `${st} ↔ ${inv}`,
            `Generated match (${saved.fitScore}/100, origin: ${saved.origin}).`
          ),
        };
      });
      return saved;
    },
    [appendAudit, currentUser.name, persistUpdate]
  );

  const updateMatchStatus = useCallback(
    async (matchId: string, status: Match['status']) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => (m.id === matchId ? { ...m, status, updatedAt: now, updatedBy: currentUser.name } : m)),
      }));
    },
    [currentUser.name, persistUpdate]
  );

  const updateMatchingWeights = useCallback(
    async (weights: MatchingFactorWeights) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        organisations: prev.organisations.map((o) =>
          o.id === activeOrgId
            ? { ...o, matchingWeights: weights, updatedAt: now, updatedBy: currentUser.name }
            : o
        ),
        auditEvents: appendAudit(
          prev,
          'UPDATE',
          'Organisation',
          activeOrgId,
          'AI Matching Factor Weights',
          'Updated deterministic 8-factor investor-startup matching weights.'
        ),
      }));
      pushToast('success', 'Matching factor weights saved.');
    },
    [activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const stageIntroductionFromMatch = useCallback(
    async (match: Match, draftSubject: string, draftBody: string) => {
      const now = new Date().toISOString();
      let created!: Introduction;
      let blockedPass: PassRecord | undefined;
      await persistUpdate((prev) => {
        blockedPass = (prev.passLedger ?? []).find(
          (p) => p.startupId === match.startupId && p.investorId === match.investorId && !p.reReviewCompleted
        );
        const investor = prev.investors.find((i) => i.id === match.investorId);
        const startup = prev.startups.find((s) => s.id === match.startupId);
        created = {
          id: createEntityId('int'),
          organisationId: match.organisationId,
          startupId: match.startupId,
          investorId: match.investorId,
          contactId: investor?.primaryContactId ?? '',
          matchId: match.id,
          matchScore: match.fitScore,
          assignedOwner: startup?.assignedProgrammeManager || currentUser.name,
          introducedDate: now.slice(0, 10),
          stage: 'Readiness review',
          draftSubject,
          draftBody,
          origin: match.origin,
          nextFollowUpDate: new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
          outcome: 'Pending',
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'active',
        };
        return {
          ...prev,
          matches: prev.matches.map((m) =>
            m.id === match.id ? { ...m, status: 'Queued for Intro', updatedAt: now, updatedBy: currentUser.name } : m
          ),
          introductions: [created, ...prev.introductions],
          auditEvents: appendAudit(
            prev,
            'CREATE',
            'Introduction',
            created.id,
            `${startup?.name ?? match.startupId} → ${investor?.name ?? match.investorId}`,
            'Staged introduction into Readiness review for 5-check Introduction Gate.'
          ),
        };
      });
      if (blockedPass) {
        pushToast('info', `Staged in Readiness review — Pass Ledger re-review flagged (declined ${blockedPass.declinedDate}).`);
      } else {
        pushToast('success', 'Introduction staged for 5-check Introduction Gate.');
      }
      return created;
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const createIntroduction = useCallback(
    async (input: Omit<Introduction, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => {
      const now = new Date().toISOString();
      const created: Introduction = {
        ...input,
        id: createEntityId('int'),
        stage: input.stage || 'Readiness review',
        assignedOwner: input.assignedOwner || currentUser.name,
        introducedDate: input.introducedDate || now.slice(0, 10),
        outcome: input.outcome || 'Pending',
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
        updatedBy: currentUser.name,
      };
      await persistUpdate((prev) => {
        const st = prev.startups.find((s) => s.id === created.startupId)?.name ?? created.startupId;
        const inv = prev.investors.find((i) => i.id === created.investorId)?.name ?? created.investorId;
        return {
          ...prev,
          introductions: [created, ...prev.introductions],
          auditEvents: appendAudit(prev, 'CREATE', 'Introduction', created.id, `${st} → ${inv}`, `Staged introduction draft in ${created.stage}.`),
        };
      });
      pushToast('success', 'Introduction staged for Introduction Gate review.');
      return created;
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const approveIntroductionWithGate = useCallback(
    async ({
      introId,
      gateSnapshot,
      approvalNotes,
      updatedSubject,
      updatedBody,
      overrideReason,
      markSentImmediately = true,
    }: {
      introId: string;
      gateSnapshot: IntroductionGateSnapshot;
      approvalNotes: string;
      updatedSubject: string;
      updatedBody: string;
      overrideReason?: string;
      markSentImmediately?: boolean;
    }) => {
      const isBlocked = gateSnapshot.overallStatus === 'BLOCKED';
      if (isBlocked && !overrideReason?.trim()) {
        pushToast('error', 'A BLOCKED introduction requires a human override reason before approval.');
        return;
      }

      const now = new Date().toISOString();
      const finalSnapshot: IntroductionGateSnapshot = {
        ...gateSnapshot,
        overrideUsed: isBlocked,
        overrideReason: isBlocked ? overrideReason?.trim() : undefined,
        overrideBy: isBlocked ? currentUser.name : undefined,
        overrideAt: isBlocked ? now : undefined,
      };

      const targetStage: IntroductionStage = markSentImmediately ? 'Introduction sent' : 'Introduction approved';

      await persistUpdate((prev) => {
        const intro = prev.introductions.find((i) => i.id === introId);
        const st = prev.startups.find((s) => s.id === intro?.startupId)?.name ?? '';
        const inv = prev.investors.find((i) => i.id === intro?.investorId)?.name ?? '';

        let nextAudit = appendAudit(
          prev,
          'APPROVE',
          'Introduction',
          introId,
          `${st} → ${inv}`,
          `Approved by ${currentUser.name} (${finalSnapshot.overallStatus}) → ${targetStage}.`
        );
        if (isBlocked && overrideReason?.trim()) {
          nextAudit = [
            {
              id: createEntityId('aud'),
              organisationId: activeOrgId,
              timestamp: now,
              actorName: currentUser.name,
              actorRole: currentUser.role,
              action: 'OVERRIDE',
              entityType: 'IntroductionGate',
              entityId: introId,
              entityLabel: `${st} → ${inv}`,
              summary: `Human override recorded on BLOCKED gate: ${overrideReason.trim()}`,
            },
            ...nextAudit,
          ];
        }

        return {
          ...prev,
          introductions: prev.introductions.map((i) =>
            i.id === introId
              ? {
                  ...i,
                  stage: targetStage,
                  draftSubject: updatedSubject,
                  draftBody: updatedBody,
                  gateSnapshot: finalSnapshot,
                  approvedBy: currentUser.name,
                  approvedAt: now,
                  approvalNotes,
                  sentAt: markSentImmediately ? now : i.sentAt,
                  recordStatus: 'verified',
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : i
          ),
          alerts: prev.alerts.map((a) =>
            a.category === 'Intro Approval Pending' && a.startupId === intro?.startupId
              ? { ...a, acknowledged: true, acknowledgedBy: currentUser.name, acknowledgedAt: now }
              : a
          ),
          auditEvents: nextAudit,
        };
      });
      pushToast(
        'success',
        isBlocked
          ? `Gate override logged and introduction marked ${targetStage}.`
          : `Introduction approved and marked ${targetStage}.`
      );
    },
    [activeOrgId, appendAudit, currentUser.name, currentUser.role, persistUpdate, pushToast]
  );

  const approveAndSendIntroduction = useCallback(
    async (introId: string, approvalNotes: string, updatedSubject: string, updatedBody: string) => {
      await approveIntroductionWithGate({
        introId,
        gateSnapshot: {
          evaluatedAt: new Date().toISOString(),
          overallStatus: 'PASS',
          checks: [],
          overrideUsed: false,
          warningsAcknowledged: true,
        },
        approvalNotes,
        updatedSubject,
        updatedBody,
        markSentImmediately: true,
      });
    },
    [approveIntroductionWithGate]
  );

  const updateIntroductionDetails = useCallback(
    async (
      introId: string,
      patch: Partial<
        Pick<
          Introduction,
          'stage' | 'meetingDate' | 'nextFollowUpDate' | 'meetingNotes' | 'investorFeedback' | 'assignedOwner' | 'outcome'
        >
      >
    ) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const intro = prev.introductions.find((i) => i.id === introId);
        const st = prev.startups.find((s) => s.id === intro?.startupId)?.name ?? '';
        const inv = prev.investors.find((i) => i.id === intro?.investorId)?.name ?? '';
        return {
          ...prev,
          introductions: prev.introductions.map((i) =>
            i.id === introId ? { ...i, ...patch, updatedAt: now, updatedBy: currentUser.name } : i
          ),
          auditEvents: appendAudit(
            prev,
            'UPDATE',
            'Introduction',
            introId,
            `${st} → ${inv}`,
            `Updated introduction record${patch.stage ? ` (stage: ${patch.stage})` : ''}.`
          ),
        };
      });
      pushToast('success', 'Introduction record updated.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const recordInvestorPass = useCallback(
    async ({
      introductionId,
      rejectionReason,
      investorFeedback,
      coachingTasks,
      revisitDate,
    }: {
      introductionId: string;
      rejectionReason: string;
      investorFeedback: string;
      coachingTasks: Array<Omit<PassCoachingTask, 'id'>>;
      revisitDate?: string;
    }) => {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      await persistUpdate((prev) => {
        const intro = prev.introductions.find((i) => i.id === introductionId);
        if (!intro) return prev;
        const st = prev.startups.find((s) => s.id === intro.startupId)?.name ?? intro.startupId;
        const inv = prev.investors.find((i) => i.id === intro.investorId)?.name ?? intro.investorId;

        const passEntry: PassRecord = {
          id: createEntityId('pas'),
          organisationId: activeOrgId,
          introductionId,
          startupId: intro.startupId,
          investorId: intro.investorId,
          matchId: intro.matchId,
          rejectionReason,
          investorFeedback,
          coachingTasks: coachingTasks.map((t) => ({ ...t, id: createEntityId('ctsk') })),
          revisitDate: revisitDate || undefined,
          declinedDate: today,
          recordedBy: currentUser.name,
          reReviewCompleted: false,
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'verified',
        };

        const activity: FollowUpActivity = {
          id: createEntityId('fup'),
          organisationId: activeOrgId,
          introductionId,
          startupId: intro.startupId,
          investorId: intro.investorId,
          activityType: 'Outcome Update',
          summary: `Investor passed (${rejectionReason}). Assigned ${passEntry.coachingTasks.length} coaching task(s).`,
          ownerName: currentUser.name,
          activityDate: today,
          createdAt: now,
          updatedAt: now,
          createdBy: currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'verified',
        };

        return {
          ...prev,
          passLedger: [passEntry, ...(prev.passLedger ?? [])],
          followUpActivities: [activity, ...prev.followUpActivities],
          introductions: prev.introductions.map((i) =>
            i.id === introductionId
              ? {
                  ...i,
                  stage: 'Closed / Passed',
                  outcome: 'Passed',
                  investorFeedback,
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : i
          ),
          auditEvents: appendAudit(
            prev,
            'CREATE',
            'PassRecord',
            passEntry.id,
            `${st} ↔ ${inv}`,
            `Recorded investor pass in Pass Ledger: ${rejectionReason}.`
          ),
        };
      });
      pushToast('info', 'Pass recorded in Pass Ledger with coaching tasks.');
    },
    [activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const togglePassCoachingTask = useCallback(
    async (passId: string, taskId: string) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        passLedger: (prev.passLedger ?? []).map((p) =>
          p.id === passId
            ? {
                ...p,
                coachingTasks: p.coachingTasks.map((t) =>
                  t.id === taskId ? { ...t, completed: !t.completed } : t
                ),
                updatedAt: now,
                updatedBy: currentUser.name,
              }
            : p
        ),
      }));
    },
    [currentUser.name, persistUpdate]
  );

  const completePassReReview = useCallback(
    async (passId: string, notes: string) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const rec = (prev.passLedger ?? []).find((p) => p.id === passId);
        const st = prev.startups.find((s) => s.id === rec?.startupId)?.name ?? '';
        const inv = prev.investors.find((i) => i.id === rec?.investorId)?.name ?? '';
        return {
          ...prev,
          passLedger: (prev.passLedger ?? []).map((p) =>
            p.id === passId
              ? {
                  ...p,
                  reReviewCompleted: true,
                  reReviewedBy: currentUser.name,
                  reReviewedAt: now,
                  reReviewNotes: notes.trim(),
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : p
          ),
          auditEvents: appendAudit(
            prev,
            'VERIFY',
            'PassRecord',
            passId,
            `${st} ↔ ${inv}`,
            `Completed Pass Ledger re-review (${notes.trim()}); duplicate introduction guard cleared.`
          ),
        };
      });
      pushToast('success', 'Pass Ledger re-review completed.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const advanceIntroductionStage = useCallback(
    async (introId: string, stage: IntroductionStage) => {
      const now = new Date().toISOString();
      let blockedMsg: string | null = null;
      await persistUpdate((prev) => {
        const intro = prev.introductions.find((i) => i.id === introId);
        if (
          intro &&
          ['Identified', 'Match proposed', 'Readiness review'].includes(intro.stage) &&
          ['Introduction approved', 'Introduction sent', 'Investor meeting', 'Due diligence', 'Investment decision'].includes(stage) &&
          !intro.approvedBy
        ) {
          blockedMsg = 'Run the 5-check Introduction Gate and obtain human sign-off before approving or sending.';
          return prev;
        }
        const st = prev.startups.find((s) => s.id === intro?.startupId)?.name ?? '';
        const inv = prev.investors.find((i) => i.id === intro?.investorId)?.name ?? '';
        return {
          ...prev,
          introductions: prev.introductions.map((i) =>
            i.id === introId ? { ...i, stage, updatedAt: now, updatedBy: currentUser.name } : i
          ),
          auditEvents: appendAudit(prev, 'UPDATE', 'Introduction', introId, `${st} → ${inv}`, `Moved pipeline stage to ${stage}.`),
        };
      });
      if (blockedMsg) {
        pushToast('error', blockedMsg);
      } else {
        pushToast('success', `Pipeline updated to ${stage}.`);
      }
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addFollowUpActivity = useCallback(
    async (input: Omit<FollowUpActivity, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => {
      const now = new Date().toISOString();
      const activity: FollowUpActivity = {
        ...input,
        id: createEntityId('fup'),
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
        updatedBy: currentUser.name,
      };
      await persistUpdate((prev) => ({
        ...prev,
        followUpActivities: [activity, ...prev.followUpActivities],
        auditEvents: appendAudit(prev, 'CREATE', 'FollowUpActivity', activity.id, activity.activityType, activity.summary),
      }));
      pushToast('success', 'Follow-up activity logged.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const saveRunwaySnapshot = useCallback(
    async (input: {
      startupId: string;
      snapshotDate: string;
      currency: CurrencyCode;
      fxRateToQar?: number;
      conversionDate?: string;
      cashBalance: number;
      monthlyOperatingExpenses: number;
      monthlyRevenue: number;
      existingFunding: number;
      expectedFundraisingAmount: number;
      fundingTargetDate?: string;
      fundingSources: string[];
    }) => {
      const now = new Date().toISOString();
      const thresholds = activeOrg?.runwayRiskThresholds ?? DEFAULT_RUNWAY_THRESHOLDS;
      const computed = computeRunwayMetrics({
        cashBalance: input.cashBalance,
        monthlyOperatingExpenses: input.monthlyOperatingExpenses,
        monthlyRevenue: input.monthlyRevenue,
        thresholds,
        currency: input.currency,
      });

      const convCash = convertToQar(input.cashBalance, input.currency, input.fxRateToQar, input.conversionDate);
      const convBurn = convertToQar(
        Math.max(0, computed.monthlyNetBurn),
        input.currency,
        input.fxRateToQar,
        input.conversionDate
      );
      const cashBalanceUsd =
        input.currency === 'USD'
          ? Math.round(input.cashBalance)
          : convCash.qarAmount !== null
            ? Math.round(convCash.qarAmount / 3.64)
            : Math.round(input.cashBalance);
      const monthlyNetBurnUsd =
        computed.monthlyNetBurn <= 0
          ? 0
          : input.currency === 'USD'
            ? Math.round(computed.monthlyNetBurn)
            : convBurn.qarAmount !== null
              ? Math.round(convBurn.qarAmount / 3.64)
              : Math.round(computed.monthlyNetBurn);

      await persistUpdate((prev) => {
        const startup = prev.startups.find((s) => s.id === input.startupId);
        const existing = prev.runwaySnapshots.find((r) => r.startupId === input.startupId);
        const snap: RunwaySnapshot = {
          id: existing?.id ?? createEntityId('rnw'),
          organisationId: activeOrgId,
          startupId: input.startupId,
          snapshotDate: input.snapshotDate,
          currency: input.currency,
          fxRateToQar: input.currency === 'QAR' ? 1 : input.fxRateToQar,
          conversionDate: input.currency === 'QAR' ? input.snapshotDate : input.conversionDate,
          cashBalance: input.cashBalance,
          monthlyOperatingExpenses: input.monthlyOperatingExpenses,
          monthlyRevenue: input.monthlyRevenue,
          monthlyNetBurn: computed.monthlyNetBurn,
          existingFunding: input.existingFunding,
          expectedFundraisingAmount: input.expectedFundraisingAmount,
          fundingTargetDate: input.fundingTargetDate || undefined,
          fundingSources: input.fundingSources,
          cashBalanceUsd,
          monthlyNetBurnUsd,
          runwayMonths: computed.runwayMonths,
          isCashFlowPositive: computed.isCashFlowPositive,
          runwayExplanation: computed.runwayExplanation,
          cliffRiskLevel: computed.cliffRiskLevel,
          verificationStatus: 'verified',
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          createdBy: existing?.createdBy ?? currentUser.name,
          updatedBy: currentUser.name,
          recordStatus: 'verified',
        };

        let nextAlerts = prev.alerts.filter(
          (a) => !(a.startupId === input.startupId && a.category === 'Runway Cliff' && !a.acknowledged)
        );
        if (
          computed.runwayMonths !== null &&
          (computed.cliffRiskLevel === 'Critical' || computed.cliffRiskLevel === 'Warning')
        ) {
          const severity = computed.cliffRiskLevel === 'Critical' ? 'Critical' : 'Warning';
          const newAlert: Alert = {
            id: createEntityId('alt'),
            organisationId: activeOrgId,
            startupId: input.startupId,
            severity,
            category: 'Runway Cliff',
            title: `${startup?.name ?? 'Startup'} at ${computed.runwayMonths}m cash runway (${computed.cliffRiskLevel})`,
            description: `${computed.runwayExplanation}. Target close: ${input.fundingTargetDate || 'Not set'}.`,
            acknowledged: false,
            createdAt: now,
            updatedAt: now,
            createdBy: 'BridgeQ Cliff Watch',
            updatedBy: 'BridgeQ Cliff Watch',
            recordStatus: 'active',
          };
          nextAlerts = [newAlert, ...nextAlerts];
        }

        return {
          ...prev,
          runwaySnapshots: existing
            ? prev.runwaySnapshots.map((r) => (r.id === existing.id ? snap : r))
            : [snap, ...prev.runwaySnapshots],
          startups: prev.startups.map((s) =>
            s.id === input.startupId
              ? {
                  ...s,
                  cashBalanceUsd,
                  monthlyBurnUsd: monthlyNetBurnUsd,
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : s
          ),
          alerts: nextAlerts,
          auditEvents: appendAudit(
            prev,
            'UPDATE',
            'RunwaySnapshot',
            snap.id,
            `${startup?.name ?? input.startupId} (${computed.runwayMonths === null ? 'CF+' : `${computed.runwayMonths}m`})`,
            `Updated financial snapshot: ${formatCurrency(input.cashBalance, input.currency)} cash, ${formatCurrency(input.monthlyOperatingExpenses, input.currency)} OpEx, ${formatCurrency(input.monthlyRevenue, input.currency)} rev (${computed.cliffRiskLevel}).`
          ),
        };
      });
      pushToast('success', 'Startup financial & runway snapshot saved.');
    },
    [activeOrg?.runwayRiskThresholds, activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const updateRunwayRiskThresholds = useCallback(
    async (thresholds: RunwayRiskThresholds) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        organisations: prev.organisations.map((o) =>
          o.id === activeOrgId
            ? { ...o, runwayRiskThresholds: thresholds, updatedAt: now, updatedBy: currentUser.name }
            : o
        ),
        runwaySnapshots: prev.runwaySnapshots.map((r) =>
          r.organisationId === activeOrgId
            ? {
                ...r,
                cliffRiskLevel: normaliseRiskLevel(r.cliffRiskLevel, r.runwayMonths, thresholds),
                updatedAt: now,
                updatedBy: currentUser.name,
              }
            : r
        ),
        auditEvents: appendAudit(
          prev,
          'UPDATE',
          'Organisation',
          activeOrgId,
          'Runway Risk Thresholds',
          `Configured cliff thresholds: Critical ≤ ${thresholds.criticalMaxMonths}m, Warning ≤ ${thresholds.warningMaxMonths}m.`
        ),
      }));
      pushToast('success', 'Runway cliff risk thresholds updated across cohort.');
    },
    [activeOrgId, appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId
            ? { ...a, acknowledged: true, acknowledgedBy: currentUser.name, acknowledgedAt: now, updatedAt: now, updatedBy: currentUser.name }
            : a
        ),
        auditEvents: appendAudit(prev, 'UPDATE', 'Alert', alertId, 'Alert Acknowledged', `Acknowledged by ${currentUser.name}.`),
      }));
      pushToast('info', 'Alert acknowledged.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const addFundingRecord = useCallback(
    async (
      input: Omit<
        FundingRecord,
        'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'verifiedBy' | 'verifiedAt' | 'verificationStatus'
      > & { verifyImmediately: boolean }
    ) => {
      const now = new Date().toISOString();
      const { verifyImmediately, ...rest } = input;

      // Attribution & ledger deduplication guard
      const dedupKey = rest.attribution?.dedupGroupKey?.trim();
      const duplicateInOrg = dataset.fundingRecords.find(
        (existing) =>
          existing.organisationId === rest.organisationId &&
          ((dedupKey && existing.attribution?.dedupGroupKey?.trim() === dedupKey) ||
            (existing.linkedIntroductionId &&
              rest.linkedIntroductionId &&
              existing.linkedIntroductionId === rest.linkedIntroductionId &&
              existing.status === rest.status &&
              existing.amount === rest.amount &&
              existing.currency === rest.currency))
      );

      if (duplicateInOrg) {
        pushToast(
          'error',
          `Duplicate attribution guard: an active ${duplicateInOrg.status} record already exists for this introduction or dedup group (${dedupKey || duplicateInOrg.id}). Update the existing record instead.`
        );
        return false;
      }

      // Enforce human verification only for Committed / Received
      const canVerify = verifyImmediately && (rest.status === 'Committed' || rest.status === 'Received');
      const record: FundingRecord = {
        ...rest,
        id: createEntityId('fnd'),
        verificationStatus: canVerify ? 'verified' : 'unverified',
        verifiedBy: canVerify ? currentUser.name : undefined,
        verifiedAt: canVerify ? now : undefined,
        recordStatus: canVerify ? 'verified' : 'draft',
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
        updatedBy: currentUser.name,
      };
      await persistUpdate((prev) => {
        const startup = prev.startups.find((s) => s.id === record.startupId);
        return {
          ...prev,
          fundingRecords: [record, ...prev.fundingRecords],
          auditEvents: appendAudit(
            prev,
            canVerify ? 'VERIFY' : 'CREATE',
            'FundingRecord',
            record.id,
            `${startup?.name ?? record.startupId} (${formatCurrency(record.amount, record.currency)})`,
            `Logged ${record.status} ${record.roundType} record (${record.verificationStatus}).`
          ),
        };
      });
      pushToast(
        'success',
        canVerify
          ? `Verified ${record.status} capital recorded.`
          : `${record.status} ledger entry saved (excluded from verified impact KPIs).`
      );
      return true;
    },
    [appendAudit, currentUser.name, dataset.fundingRecords, persistUpdate, pushToast]
  );

  const updateFundingRecord = useCallback(
    async (
      recordId: string,
      patch: Partial<
        Pick<
          FundingRecord,
          | 'status'
          | 'amount'
          | 'currency'
          | 'fxRateToQar'
          | 'conversionDate'
          | 'closeDate'
          | 'supportingEvidence'
          | 'linkedIntroductionId'
          | 'attribution'
          | 'notes'
          | 'roundType'
        >
      >
    ) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = prev.fundingRecords.find((r) => r.id === recordId);
        const st = prev.startups.find((s) => s.id === existing?.startupId)?.name ?? '';
        return {
          ...prev,
          fundingRecords: prev.fundingRecords.map((r) => {
            if (r.id !== recordId) return r;
            const nextStatus = patch.status ?? r.status;
            const keepVerified =
              r.verificationStatus === 'verified' && (nextStatus === 'Committed' || nextStatus === 'Received');
            return {
              ...r,
              ...patch,
              verificationStatus: keepVerified ? 'verified' : 'unverified',
              verifiedBy: keepVerified ? r.verifiedBy : undefined,
              verifiedAt: keepVerified ? r.verifiedAt : undefined,
              updatedAt: now,
              updatedBy: currentUser.name,
            };
          }),
          auditEvents: appendAudit(
            prev,
            'UPDATE',
            'FundingRecord',
            recordId,
            st || recordId,
            `Updated ledger record (${patch.status ?? existing?.status ?? ''}).`
          ),
        };
      });
      pushToast('success', 'Funding ledger entry updated.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const verifyFundingRecord = useCallback(
    async (recordId: string) => {
      const now = new Date().toISOString();
      let blockedReason: string | null = null;
      await persistUpdate((prev) => {
        const rec = prev.fundingRecords.find((r) => r.id === recordId);
        if (!rec) return prev;
        if (rec.status !== 'Committed' && rec.status !== 'Received') {
          blockedReason = 'Only Committed or Received funding records can be verified for confirmed impact KPIs.';
          return prev;
        }
        const st = prev.startups.find((s) => s.id === rec.startupId)?.name ?? '';
        return {
          ...prev,
          fundingRecords: prev.fundingRecords.map((r) =>
            r.id === recordId
              ? {
                  ...r,
                  verificationStatus: 'verified',
                  verifiedBy: currentUser.name,
                  verifiedAt: now,
                  recordStatus: 'verified',
                  updatedAt: now,
                  updatedBy: currentUser.name,
                }
              : r
          ),
          auditEvents: appendAudit(
            prev,
            'VERIFY',
            'FundingRecord',
            recordId,
            st,
            `Verified ${rec.status} outcome (${formatCurrency(rec.amount, rec.currency)}).`
          ),
        };
      });
      if (blockedReason) {
        pushToast('error', blockedReason);
      } else {
        pushToast('success', 'Funding outcome verified by human reviewer.');
      }
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const upsertMilestone = useCallback(
    async (input: Omit<Milestone, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & { id?: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => {
        const existing = input.id ? prev.milestones.find((m) => m.id === input.id) : undefined;
        const saved: Milestone = existing
          ? { ...existing, ...input, id: existing.id, updatedAt: now, updatedBy: currentUser.name }
          : { ...input, id: createEntityId('mls'), createdAt: now, updatedAt: now, createdBy: currentUser.name, updatedBy: currentUser.name };
        return {
          ...prev,
          milestones: existing ? prev.milestones.map((m) => (m.id === existing.id ? saved : m)) : [...prev.milestones, saved],
          auditEvents: appendAudit(prev, existing ? 'UPDATE' : 'CREATE', 'Milestone', saved.id, saved.title, `Milestone status: ${saved.status}.`),
        };
      });
      pushToast('success', 'Action plan milestone saved.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const updateOrganisation = useCallback(
    async (orgPatch: Partial<Organisation> & { id: string }) => {
      const now = new Date().toISOString();
      await persistUpdate((prev) => ({
        ...prev,
        organisations: prev.organisations.map((o) =>
          o.id === orgPatch.id ? { ...o, ...orgPatch, updatedAt: now, updatedBy: currentUser.name } : o
        ),
        auditEvents: appendAudit(prev, 'UPDATE', 'Organisation', orgPatch.id, orgPatch.name ?? 'Organisation', 'Updated organisation profile settings.', orgPatch.id),
      }));
      pushToast('success', 'Organisation settings updated.');
    },
    [appendAudit, currentUser.name, persistUpdate, pushToast]
  );

  const logAiAuditEvent = useCallback(
    async (entityType: string, entityId: string, entityLabel: string, summary: string) => {
      await persistUpdate((prev) => ({
        ...prev,
        auditEvents: appendAudit(prev, 'AI_GENERATE', entityType, entityId, entityLabel, summary),
      }));
    },
    [appendAudit, persistUpdate]
  );

  const value: BridgeQContextValue = {
    dataset,
    loading,
    error,
    activeOrgId,
    setActiveOrgId,
    activeOrg,
    activePage,
    setActivePage,
    selectedStartupId,
    setSelectedStartupId,
    selectedInvestorId,
    setSelectedInvestorId,
    sidebarCollapsed,
    setSidebarCollapsed,
    searchOpen,
    setSearchOpen,
    currentUser,
    setCurrentUser,
    toasts,
    pushToast,
    dismissToast,
    orgStartups,
    orgInvestors,
    orgMentors,
    orgPartners,
    orgContacts,
    orgRelationships,
    orgAssessments,
    orgMandates,
    orgMatches,
    orgIntroductions,
    orgPassLedger,
    orgFollowUps,
    orgFundingRecords,
    orgRunwaySnapshots,
    orgAlerts,
    orgMilestones,
    orgDocuments,
    orgCleanupTasks,
    orgAuditEvents,
    resetDemoData,
    upsertStartup,
    bulkImportStartups,
    bulkImportInvestors,
    archiveEntity,
    verifyDirectoryRecord,
    appendEntityActivity,
    upsertInvestor,
    upsertContact,
    addMentor,
    addPartner,
    addRelationship,
    addRelationshipInteraction,
    saveReadinessAssessment,
    updateReadinessSettings,
    addDocumentRecord,
    addCleanupTask,
    updateCleanupTaskStatus,
    mergeDuplicateContact,
    upsertMandate,
    updateMatchingWeights,
    addOrUpdateMatch,
    updateMatchStatus,
    stageIntroductionFromMatch,
    createIntroduction,
    approveAndSendIntroduction,
    approveIntroductionWithGate,
    updateIntroductionDetails,
    recordInvestorPass,
    togglePassCoachingTask,
    completePassReReview,
    advanceIntroductionStage,
    addFollowUpActivity,
    saveRunwaySnapshot,
    updateRunwayRiskThresholds,
    acknowledgeAlert,
    addFundingRecord,
    updateFundingRecord,
    verifyFundingRecord,
    upsertMilestone,
    updateOrganisation,
    logAiAuditEvent,
  };

  return <BridgeQContext.Provider value={value}>{children}</BridgeQContext.Provider>;
};

export function useBridgeQ(): BridgeQContextValue {
  const ctx = useContext(BridgeQContext);
  if (!ctx) throw new Error('useBridgeQ must be used inside BridgeQProvider');
  return ctx;
}
