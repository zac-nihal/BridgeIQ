export type RecordStatus = 'active' | 'draft' | 'archived' | 'verified';

export type VerificationStatus = 'verified' | 'unverified' | 'ai_suggested';

export type OperatingPhase = 'MAP' | 'CONNECT' | 'PROVE';

export type NavPageId =
  | 'command-centre'
  | 'ecosystem-directory'
  | 'network-graph'
  | 'startup-readiness'
  | 'investor-intelligence'
  | 'ai-matching'
  | 'introduction-pipeline'
  | 'funding-cliff-watch'
  | 'impact-intelligence'
  | 'action-plan'
  | 'settings';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  recordStatus: RecordStatus;
  isIllustrative?: boolean;
}

export interface ReadinessCriterionWeights {
  teamStrength: number; // default 15
  productTechnology: number; // default 15
  marketValidation: number; // default 20
  businessModelTraction: number; // default 15
  financialReadiness: number; // default 15
  fundraisingReadiness: number; // default 20
}

export interface ReadinessBandThresholds {
  investorReadyMin: number; // default 80
  nearlyReadyMin: number; // default 60
  needsImprovementMin: number; // default 40
}

export interface MatchingFactorWeights {
  sectorCompatibility: number; // default 20
  stageCompatibility: number; // default 15
  ticketCompatibility: number; // default 15
  geographyCompatibility: number; // default 10
  startupReadiness: number; // default 15
  investorCapacity: number; // default 10
  relationshipStrength: number; // default 10
  dataRecency: number; // default 5
}

export type CurrencyCode = 'QAR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';

export type FundingStageStatus = 'Requested' | 'Under Discussion' | 'Committed' | 'Received';

export type ContributionType =
  | 'Warm Introduction'
  | 'Readiness Coaching'
  | 'Investor Syndication'
  | 'Data Room & Diligence Support'
  | 'Direct / Unattributed';

export interface RunwayRiskThresholds {
  criticalMaxMonths: number; // default 3 (<= 3m Critical)
  warningMaxMonths: number;  // default 6 (3 < m <= 6m Warning; > 6m Healthy)
}

export interface Organisation extends BaseEntity {
  name: string;
  shortCode: string;
  type: 'Incubator' | 'Innovation Centre' | 'Venture Studio' | 'Corporate Hub';
  location: string;
  activeCohort: string;
  programmeLead: string;
  quarterCycle: string;
  defaultDisplayCurrency?: CurrencyCode;
  runwayRiskThresholds?: RunwayRiskThresholds;
  readinessWeights?: ReadinessCriterionWeights;
  readinessThresholds?: ReadinessBandThresholds;
  matchingWeights?: MatchingFactorWeights;
}

export interface ActivityLogEntry {
  id: string;
  date: string;
  actor: string;
  type: 'Verification' | 'Meeting' | 'Document' | 'Assessment' | 'Profile Update' | 'Outreach';
  summary: string;
}

export interface Startup extends BaseEntity {
  organisationId: string;
  name: string; // company name
  sector: string;
  industry: string;
  foundedYear: number;
  foundingDate: string; // YYYY-MM-DD
  location: string;
  website: string;
  founders: string[];
  teamSize: number;
  stage: 'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'; // development stage
  cohort: string;
  summary: string; // description
  product: string;
  traction: string;
  arrUsd: number; // revenue
  existingFundingUsd: number;
  fundraisingRequirement: 'Actively Raising' | 'Preparing Round' | 'Not Currently Raising';
  targetRaiseUsd: number; // target amount
  cashBalanceUsd: number;
  monthlyBurnUsd: number; // monthly net burn
  jobsCreated: number;
  patentsOrIpCount: number;
  primaryContactId: string;
  assignedProgrammeManager: string;
  lastVerifiedDate: string;
  readinessScore: number;
  verificationStatus: VerificationStatus;
  activityHistory?: ActivityLogEntry[];
}

export type InvestorCategoryType =
  | 'Angel Investor'
  | 'Venture Capital'
  | 'Corporate Investor'
  | 'Sovereign / Institutional'
  | 'Family Office';

export interface Investor extends BaseEntity {
  organisationId: string;
  name: string;
  firm: string;
  firmType: InvestorCategoryType;
  location: string; // geography
  aumUsdMillions: number;
  availableCapacityUsd: number;
  investmentStages: Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>;
  preferredSectors: string[];
  ticketMinUsd: number;
  ticketMaxUsd: number;
  investmentThesis: string;
  portfolio: string[];
  investmentActivity: string;
  contactPerson: string;
  introductionPreferences: string;
  activeMandateCount: number;
  primaryContactId: string;
  relationshipTier: 'Tier 1 Core' | 'Active Partner' | 'Emerging';
  lastVerifiedDate: string;
  verificationStatus: VerificationStatus;
  notes: string;
  activityHistory?: ActivityLogEntry[];
}

export interface Mentor extends BaseEntity {
  organisationId: string;
  name: string;
  expertise: string[];
  affiliation: string;
  location: string;
  website?: string;
  assignedStartupIds: string[];
  availabilityHoursPerMonth: number;
  contactId: string;
  contactPerson?: string;
  assignedProgrammeManager?: string;
  lastVerifiedDate: string;
  verificationStatus: VerificationStatus;
  notes?: string;
  activityHistory?: ActivityLogEntry[];
}

export type PartnerEcosystemCategory =
  | 'Incubator & Accelerator'
  | 'Government Institution'
  | 'Strategic Partner'
  | 'Resource Provider & Pilot Host';

export interface Partner extends BaseEntity {
  organisationId: string;
  name: string;
  ecosystemCategory: PartnerEcosystemCategory;
  partnerType:
    | 'Enterprise Pilot'
    | 'Research Lab'
    | 'Regulatory Sandbox'
    | 'Legal & IP'
    | 'Cloud / Tech'
    | 'Incubator / Accelerator'
    | 'Government Agency';
  sectorFocus: string;
  location: string;
  website?: string;
  servicesOrMandate?: string;
  activePilotStartupIds: string[];
  contactId: string;
  contactPerson?: string;
  assignedProgrammeManager?: string;
  lastVerifiedDate: string;
  verificationStatus: VerificationStatus;
  notes?: string;
  activityHistory?: ActivityLogEntry[];
}

export interface Contact extends BaseEntity {
  organisationId: string;
  fullName: string;
  roleTitle: string;
  email: string;
  phone: string;
  entityType: 'Startup' | 'Investor' | 'Mentor' | 'Partner' | 'Organisation';
  entityId: string;
  linkedInHandle: string;
  lastVerifiedDate?: string;
  verificationStatus: VerificationStatus;
}

export type RelationshipType =
  | 'Co-investor'
  | 'Mentor-of'
  | 'Pilot Partner'
  | 'Warm Intro Path'
  | 'Advisory'
  | 'Program Support'
  | 'Government Grant / Sandbox';

export interface RelationshipInteraction {
  id: string;
  date: string;
  type: 'Meeting' | 'Call' | 'Email' | 'Intro' | 'Site Visit';
  participants: string;
  summary: string;
}

export interface Relationship extends BaseEntity {
  organisationId: string;
  sourceType: 'Startup' | 'Investor' | 'Mentor' | 'Partner' | 'Organisation' | 'Programme Manager';
  sourceId: string;
  targetType: 'Startup' | 'Investor' | 'Mentor' | 'Partner' | 'Organisation' | 'Programme Manager';
  targetId: string;
  relationshipType: RelationshipType;
  strength: 'Strong' | 'Moderate' | 'Exploratory';
  introducedBy: string;
  relationshipOwner: string;
  lastInteractionDate: string;
  warmIntroRoute: string;
  sharedConnections: string[];
  interactions: RelationshipInteraction[];
  sector?: string;
  notes: string;
  verificationStatus: VerificationStatus;
}

export type CriterionKey =
  | 'teamStrength'
  | 'productTechnology'
  | 'marketValidation'
  | 'businessModelTraction'
  | 'financialReadiness'
  | 'fundraisingReadiness';

export interface ReadinessTask {
  id: string;
  title: string;
  owner: string;
  dueDate: string;
  completed: boolean;
}

export interface ReadinessCriterionDetail {
  key: CriterionKey;
  label: string;
  weightPercent: number;
  score: number;
  reviewerNotes: string;
  supportingEvidence: string[];
  missingDocuments: string[];
  aiObservations: string;
  improvementTasks: ReadinessTask[];
}

export interface ReadinessDomainScores {
  team: number;
  productIp: number;
  marketTraction: number;
  unitEconomics: number;
  governanceDataRoom: number;
}

export type ReadinessBandLabel =
  | 'Investor-ready'
  | 'Nearly ready'
  | 'Needs improvement'
  | 'Early development';

export interface ReadinessAssessment extends BaseEntity {
  organisationId: string;
  startupId: string;
  assessedBy: string;
  assessmentDate: string;
  overallScore: number;
  bandLabel: ReadinessBandLabel;
  criteria: Record<CriterionKey, ReadinessCriterionDetail>;
  // Legacy compatibility fields preserved
  domainScores: ReadinessDomainScores;
  tierLabel: 'Investor Ready' | 'Near Ready' | 'Foundation Building';
  verificationStatus: VerificationStatus;
  approvedBy?: string;
  approvedAt?: string;
  evidenceSummary: string;
  strengths: string[];
  weaknesses: string[];
  recommendedActions: string[];
  missingEvidenceFlags: string[];
  keyGaps: string[];
  aiBrief?: {
    executiveSummary: string;
    strengths: string[];
    criticalGaps: string[];
    recommendedNextStep: string;
    generatedAt: string;
  };
}

export interface InvestmentMandate extends BaseEntity {
  organisationId: string;
  investorId: string;
  title: string;
  sectors: string[];
  stages: Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>;
  geographies: string[];
  ticketMinUsd: number;
  ticketMaxUsd: number;
  leadPreference: 'Lead' | 'Co-lead' | 'Follow-on';
  thesisNotes: string;
  verificationStatus: VerificationStatus;
}

export type MatchFactorKey =
  | 'sectorCompatibility'
  | 'stageCompatibility'
  | 'ticketCompatibility'
  | 'geographyCompatibility'
  | 'startupReadiness'
  | 'investorCapacity'
  | 'relationshipStrength'
  | 'dataRecency';

export interface MatchFactorScore {
  key: MatchFactorKey;
  label: string;
  weightPercent: number;
  score: number;
  status: 'Matched' | 'Partial' | 'Mismatch' | 'Missing Data';
  detail: string;
}

export interface Match extends BaseEntity {
  organisationId: string;
  startupId: string;
  investorId: string;
  mandateId: string;
  fitScore: number;
  factorScores?: MatchFactorScore[];
  matchedRequirements?: string[];
  mismatches?: string[];
  missingInformation?: string[];
  aiExplanation?: string;
  suggestedNextActions?: string[];
  warmIntroRoute?: string;
  origin: 'ai_suggested' | 'human_curated';
  verificationStatus: VerificationStatus;
  rationale: string;
  evidenceRefs: string[];
  risks: string[];
  status: 'New' | 'Shortlisted' | 'Queued for Intro' | 'Dismissed';
}

export type GateCheckStatus = 'PASS' | 'WARNING' | 'BLOCKED';

export interface IntroductionGateCheck {
  key: 'readiness' | 'fit' | 'capacity' | 'recency' | 'completeness';
  label: string;
  status: GateCheckStatus;
  explanation: string;
  evidence: string;
}

export interface IntroductionGateSnapshot {
  evaluatedAt: string;
  overallStatus: GateCheckStatus;
  checks: IntroductionGateCheck[];
  overrideUsed: boolean;
  overrideReason?: string;
  overrideBy?: string;
  overrideAt?: string;
  warningsAcknowledged?: boolean;
}

export type IntroductionStage =
  | 'Identified'
  | 'Match proposed'
  | 'Readiness review'
  | 'Introduction approved'
  | 'Introduction sent'
  | 'Investor meeting'
  | 'Due diligence'
  | 'Investment decision'
  | 'Closed / Passed';

export interface Introduction extends BaseEntity {
  organisationId: string;
  startupId: string;
  investorId: string;
  contactId: string;
  matchId?: string;
  matchScore?: number;
  assignedOwner: string;
  introducedDate: string;
  stage: IntroductionStage;
  draftSubject: string;
  draftBody: string;
  origin: 'ai_suggested' | 'human_curated';
  gateSnapshot?: IntroductionGateSnapshot;
  approvedBy?: string;
  approvedAt?: string;
  approvalNotes?: string;
  sentAt?: string;
  meetingDate?: string;
  nextFollowUpDate?: string;
  meetingNotes?: string;
  investorFeedback?: string;
  outcome?: 'Pending' | 'Invested' | 'Passed' | 'Deferred';
}

export interface PassCoachingTask {
  id: string;
  title: string;
  owner: string;
  dueDate: string;
  completed: boolean;
}

export interface PassRecord extends BaseEntity {
  organisationId: string;
  introductionId: string;
  startupId: string;
  investorId: string;
  matchId?: string;
  rejectionReason: string;
  investorFeedback: string;
  coachingTasks: PassCoachingTask[];
  revisitDate?: string;
  declinedDate: string;
  recordedBy: string;
  reReviewCompleted: boolean;
  reReviewedBy?: string;
  reReviewedAt?: string;
  reReviewNotes?: string;
}

export interface FollowUpActivity extends BaseEntity {
  organisationId: string;
  introductionId: string;
  startupId: string;
  investorId: string;
  activityType:
    | 'Email Follow-up'
    | 'Partner Call'
    | 'Data Room Shared'
    | 'IC Review'
    | 'Outcome Update'
    | 'Coaching Review';
  summary: string;
  ownerName: string;
  activityDate: string;
}

export interface CapitalAttribution {
  attributionDate: string;
  contributionType: ContributionType;
  attributionEvidence: string;
  linkedActivities: string[];
  dedupGroupKey?: string;
}

export interface FundingRecord extends BaseEntity {
  organisationId: string;
  startupId: string;
  investorId?: string;
  roundType: 'Pre-Seed' | 'Seed' | 'Series A' | 'Grant' | 'Bridge';
  status: FundingStageStatus;
  amount: number;
  currency: CurrencyCode;
  fxRateToQar?: number;
  conversionDate?: string;
  amountUsd: number; // preserved compatibility reference
  recordedDate: string;
  closeDate: string;
  supportingEvidence: string;
  linkedIntroductionId?: string;
  attribution?: CapitalAttribution;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationStatus: VerificationStatus;
  notes: string;
}

export type CliffRiskLevel = 'Critical' | 'Warning' | 'Healthy' | 'Cash-Flow Positive';

export interface RunwaySnapshot extends BaseEntity {
  organisationId: string;
  startupId: string;
  snapshotDate: string;
  currency: CurrencyCode;
  fxRateToQar?: number;
  conversionDate?: string;
  cashBalance: number;
  monthlyOperatingExpenses: number;
  monthlyRevenue: number;
  monthlyNetBurn: number;
  existingFunding: number;
  expectedFundraisingAmount: number;
  fundingTargetDate?: string;
  fundingSources: string[];
  cashBalanceUsd: number; // compatibility mirror
  monthlyNetBurnUsd: number; // compatibility mirror
  runwayMonths: number | null;
  isCashFlowPositive: boolean;
  runwayExplanation: string;
  cliffRiskLevel: CliffRiskLevel;
  verificationStatus: VerificationStatus;
}

export interface Alert extends BaseEntity {
  organisationId: string;
  startupId: string;
  severity: 'Critical' | 'Warning' | 'Info';
  category:
    | 'Runway Cliff'
    | 'Missed Funding Milestone'
    | 'Stale Financial Data'
    | 'Intro Approval Pending'
    | 'Data Room Incomplete';
  title: string;
  description: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface Milestone extends BaseEntity {
  organisationId: string;
  phase: OperatingPhase;
  dayWindow: string;
  title: string;
  description: string;
  owner: string;
  dueDate: string;
  status: 'Not Started' | 'In Progress' | 'Completed' | 'At Risk';
  linkedEntityCountLabel?: string;
}

export interface DocumentRecord extends BaseEntity {
  organisationId: string;
  entityType: 'Startup' | 'Investor' | 'Organisation';
  entityId: string;
  title: string;
  docCategory: 'Pitch Deck' | 'Financial Model' | 'Cap Table' | 'IP Filing' | 'Mandate Brief' | 'Impact Report';
  verificationStatus: VerificationStatus;
  lastReviewedBy: string;
  fileSizeLabel: string;
}

export interface DataCleanupTask extends BaseEntity {
  organisationId: string;
  entityType: 'Startup' | 'Investor' | 'Contact' | 'Relationship' | 'Mentor' | 'Partner';
  entityId: string;
  entityLabel: string;
  issueType: 'Missing Fields' | 'Stale Record' | 'Duplicate Contact' | 'Unverified Relationship';
  description: string;
  assignedTo: string;
  dueDate: string;
  status: 'Open' | 'In Review' | 'Resolved';
}

export interface AuditEvent {
  id: string;
  organisationId: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: 'CREATE' | 'UPDATE' | 'APPROVE' | 'VERIFY' | 'ARCHIVE' | 'AI_GENERATE' | 'OVERRIDE';
  entityType: string;
  entityId: string;
  entityLabel: string;
  summary: string;
}

export interface BridgeQDataset {
  organisations: Organisation[];
  startups: Startup[];
  investors: Investor[];
  mentors: Mentor[];
  partners: Partner[];
  contacts: Contact[];
  relationships: Relationship[];
  readinessAssessments: ReadinessAssessment[];
  investmentMandates: InvestmentMandate[];
  matches: Match[];
  introductions: Introduction[];
  passLedger: PassRecord[];
  followUpActivities: FollowUpActivity[];
  fundingRecords: FundingRecord[];
  runwaySnapshots: RunwaySnapshot[];
  alerts: Alert[];
  milestones: Milestone[];
  documents: DocumentRecord[];
  dataCleanupTasks: DataCleanupTask[];
  auditEvents: AuditEvent[];
}
