import { BridgeQDataset, FundingRecord, IntroductionStage, RunwaySnapshot } from '../types/domain';
import { ILLUSTRATIVE_DEMO_DATASET } from '../data/demoData';
import {
  DEFAULT_READINESS_THRESHOLDS,
  DEFAULT_READINESS_WEIGHTS,
  bandToLegacyTier,
  buildEmptyCriteria,
  computeWeightedReadinessScore,
  getReadinessBand,
} from '../utils/readiness';
import { DEFAULT_MATCHING_WEIGHTS } from '../utils/matching';
import {
  DEFAULT_RUNWAY_THRESHOLDS,
  computeRunwayMetrics,
  normaliseRiskLevel,
} from '../utils/proveMetrics';

const STORAGE_KEY = 'bridgeq_platform_dataset_v1';

export interface DataAdapter {
  readonly mode: 'local-demo' | 'firestore';
  loadDataset(): Promise<BridgeQDataset>;
  saveDataset(dataset: BridgeQDataset): Promise<void>;
  resetToDemo(): Promise<BridgeQDataset>;
}

/**
 * Clear collection mapping for drop-in Cloud Firestore migration once
 * Firebase project credentials and Security Rules are provisioned.
 */
export const FIRESTORE_COLLECTION_MAP = {
  organisations: 'organisations/{organisationId}',
  startups: 'organisations/{organisationId}/startups/{startupId}',
  investors: 'organisations/{organisationId}/investors/{investorId}',
  mentors: 'organisations/{organisationId}/mentors/{mentorId}',
  partners: 'organisations/{organisationId}/partners/{partnerId}',
  contacts: 'organisations/{organisationId}/contacts/{contactId}',
  relationships: 'organisations/{organisationId}/relationships/{relationshipId}',
  readinessAssessments: 'organisations/{organisationId}/readinessAssessments/{assessmentId}',
  investmentMandates: 'organisations/{organisationId}/investmentMandates/{mandateId}',
  matches: 'organisations/{organisationId}/matches/{matchId}',
  introductions: 'organisations/{organisationId}/introductions/{introductionId}',
  passLedger: 'organisations/{organisationId}/passLedger/{passId}',
  followUpActivities: 'organisations/{organisationId}/followUpActivities/{activityId}',
  fundingRecords: 'organisations/{organisationId}/fundingRecords/{recordId}',
  runwaySnapshots: 'organisations/{organisationId}/runwaySnapshots/{snapshotId}',
  alerts: 'organisations/{organisationId}/alerts/{alertId}',
  milestones: 'organisations/{organisationId}/milestones/{milestoneId}',
  documents: 'organisations/{organisationId}/documents/{documentId}',
  dataCleanupTasks: 'organisations/{organisationId}/dataCleanupTasks/{taskId}',
  auditEvents: 'organisations/{organisationId}/auditEvents/{eventId}',
} as const;

const LEGACY_STAGE_MAP: Record<string, IntroductionStage> = {
  Suggested: 'Match proposed',
  'Awaiting Human Approval': 'Readiness review',
  'Approved & Sent': 'Introduction sent',
  'Meeting Scheduled': 'Investor meeting',
  'Due Diligence': 'Due diligence',
  'Outcome Recorded': 'Closed / Passed',
  Declined: 'Closed / Passed',
};

function normaliseIntroductionStage(stage: string): IntroductionStage {
  if (stage in LEGACY_STAGE_MAP) return LEGACY_STAGE_MAP[stage];
  const valid: IntroductionStage[] = [
    'Identified',
    'Match proposed',
    'Readiness review',
    'Introduction approved',
    'Introduction sent',
    'Investor meeting',
    'Due diligence',
    'Investment decision',
    'Closed / Passed',
  ];
  return valid.includes(stage as IntroductionStage) ? (stage as IntroductionStage) : 'Readiness review';
}

function hydrateDataset(rawDataset: BridgeQDataset): BridgeQDataset {
  const demo = ILLUSTRATIVE_DEMO_DATASET;

  const organisations = (rawDataset.organisations ?? demo.organisations).map((o) => ({
    ...o,
    defaultDisplayCurrency: o.defaultDisplayCurrency ?? ('QAR' as const),
    runwayRiskThresholds: o.runwayRiskThresholds ?? { ...DEFAULT_RUNWAY_THRESHOLDS },
    readinessWeights: o.readinessWeights ?? { ...DEFAULT_READINESS_WEIGHTS },
    readinessThresholds: o.readinessThresholds ?? { ...DEFAULT_READINESS_THRESHOLDS },
    matchingWeights: o.matchingWeights ?? { ...DEFAULT_MATCHING_WEIGHTS },
  }));

  const startups = (rawDataset.startups ?? []).map((s) => {
    const demoMatch = demo.startups.find((ds) => ds.id === s.id);
    return {
      ...s,
      industry: s.industry ?? demoMatch?.industry ?? s.sector,
      foundingDate: s.foundingDate ?? demoMatch?.foundingDate ?? `${s.foundedYear || 2024}-01-01`,
      website: s.website ?? demoMatch?.website ?? '',
      founders: s.founders ?? demoMatch?.founders ?? [],
      product: s.product ?? demoMatch?.product ?? s.summary,
      traction: s.traction ?? demoMatch?.traction ?? '',
      existingFundingUsd: s.existingFundingUsd ?? demoMatch?.existingFundingUsd ?? 0,
      fundraisingRequirement: s.fundraisingRequirement ?? demoMatch?.fundraisingRequirement ?? 'Actively Raising',
      cashBalanceUsd: s.cashBalanceUsd ?? demoMatch?.cashBalanceUsd ?? s.monthlyBurnUsd * 6,
      assignedProgrammeManager: s.assignedProgrammeManager ?? demoMatch?.assignedProgrammeManager ?? 'Noura Al-Thani',
      lastVerifiedDate: s.lastVerifiedDate ?? demoMatch?.lastVerifiedDate ?? s.updatedAt.slice(0, 10),
      activityHistory: s.activityHistory ?? demoMatch?.activityHistory ?? [],
    };
  });

  const investors = (rawDataset.investors ?? []).map((i) => {
    const demoMatch = demo.investors.find((di) => di.id === i.id);
    return {
      ...i,
      firm: i.firm ?? demoMatch?.firm ?? i.name,
      availableCapacityUsd: i.availableCapacityUsd ?? demoMatch?.availableCapacityUsd ?? i.aumUsdMillions * 250000,
      investmentStages: i.investmentStages ?? demoMatch?.investmentStages ?? ['Seed'],
      preferredSectors: i.preferredSectors ?? demoMatch?.preferredSectors ?? [],
      ticketMinUsd: i.ticketMinUsd ?? demoMatch?.ticketMinUsd ?? 250000,
      ticketMaxUsd: i.ticketMaxUsd ?? demoMatch?.ticketMaxUsd ?? 1500000,
      investmentThesis: i.investmentThesis ?? demoMatch?.investmentThesis ?? i.notes,
      portfolio: i.portfolio ?? demoMatch?.portfolio ?? [],
      investmentActivity: i.investmentActivity ?? demoMatch?.investmentActivity ?? '',
      contactPerson: i.contactPerson ?? demoMatch?.contactPerson ?? '',
      introductionPreferences: i.introductionPreferences ?? demoMatch?.introductionPreferences ?? 'Double opt-in warm email.',
      lastVerifiedDate: i.lastVerifiedDate ?? demoMatch?.lastVerifiedDate ?? i.updatedAt.slice(0, 10),
      activityHistory: i.activityHistory ?? demoMatch?.activityHistory ?? [],
    };
  });

  const mentors = (rawDataset.mentors ?? []).map((m) => ({
    ...m,
    lastVerifiedDate: m.lastVerifiedDate ?? m.updatedAt.slice(0, 10),
  }));

  const partners = (rawDataset.partners ?? []).map((p) => {
    const demoMatch = demo.partners.find((dp) => dp.id === p.id);
    return {
      ...p,
      ecosystemCategory:
        p.ecosystemCategory ??
        demoMatch?.ecosystemCategory ??
        (p.partnerType === 'Government Agency'
          ? 'Government Institution'
          : p.partnerType === 'Incubator / Accelerator'
            ? 'Incubator & Accelerator'
            : p.partnerType === 'Enterprise Pilot'
              ? 'Resource Provider & Pilot Host'
              : 'Strategic Partner'),
      lastVerifiedDate: p.lastVerifiedDate ?? demoMatch?.lastVerifiedDate ?? p.updatedAt.slice(0, 10),
    };
  });

  for (const dp of demo.partners) {
    if (!partners.some((p) => p.id === dp.id)) {
      partners.push(dp);
    }
  }

  const contacts = [...(rawDataset.contacts ?? [])];
  for (const dc of demo.contacts) {
    if (!contacts.some((c) => c.id === dc.id)) {
      contacts.push(dc);
    }
  }

  const relationships = (rawDataset.relationships ?? []).map((r) => {
    const demoMatch = demo.relationships.find((dr) => dr.id === r.id);
    return {
      ...r,
      introducedBy: r.introducedBy ?? demoMatch?.introducedBy ?? r.createdBy,
      relationshipOwner: r.relationshipOwner ?? demoMatch?.relationshipOwner ?? 'Noura Al-Thani',
      lastInteractionDate: r.lastInteractionDate ?? demoMatch?.lastInteractionDate ?? r.updatedAt.slice(0, 10),
      warmIntroRoute: r.warmIntroRoute ?? demoMatch?.warmIntroRoute ?? '',
      sharedConnections: r.sharedConnections ?? demoMatch?.sharedConnections ?? [],
      interactions: r.interactions ?? demoMatch?.interactions ?? [],
    };
  });
  for (const dr of demo.relationships) {
    if (!relationships.some((r) => r.id === dr.id)) {
      relationships.push(dr);
    }
  }

  const readinessAssessments = (rawDataset.readinessAssessments ?? []).map((a) => {
    const demoMatch = demo.readinessAssessments.find((da) => da.startupId === a.startupId);
    const criteria =
      a.criteria ??
      demoMatch?.criteria ??
      buildEmptyCriteria(DEFAULT_READINESS_WEIGHTS, {
        teamStrength: a.domainScores?.team ?? 65,
        productTechnology: a.domainScores?.productIp ?? 65,
        marketValidation: a.domainScores?.marketTraction ?? 60,
        businessModelTraction: a.domainScores?.marketTraction ?? 60,
        financialReadiness: a.domainScores?.unitEconomics ?? 60,
        fundraisingReadiness: a.domainScores?.governanceDataRoom ?? 60,
      });
    const weighted = computeWeightedReadinessScore(criteria, DEFAULT_READINESS_WEIGHTS);
    const bandLabel = a.bandLabel ?? getReadinessBand(weighted, DEFAULT_READINESS_THRESHOLDS);
    return {
      ...a,
      criteria,
      overallScore: a.criteria ? a.overallScore : weighted,
      bandLabel,
      tierLabel: a.tierLabel ?? bandToLegacyTier(bandLabel),
      strengths: a.strengths ?? demoMatch?.strengths ?? [],
      weaknesses: a.weaknesses ?? demoMatch?.weaknesses ?? a.keyGaps ?? [],
      recommendedActions: a.recommendedActions ?? demoMatch?.recommendedActions ?? a.keyGaps ?? [],
      missingEvidenceFlags: a.missingEvidenceFlags ?? demoMatch?.missingEvidenceFlags ?? [],
    };
  });

  const investmentMandates = [...(rawDataset.investmentMandates ?? [])];
  for (const dm of demo.investmentMandates) {
    if (!investmentMandates.some((m) => m.id === dm.id)) {
      investmentMandates.push(dm);
    }
  }

  const matches = (rawDataset.matches ?? []).map((m) => {
    const demoMatch = demo.matches.find((dm) => dm.id === m.id);
    return {
      ...m,
      factorScores: m.factorScores ?? demoMatch?.factorScores,
      matchedRequirements: m.matchedRequirements ?? demoMatch?.matchedRequirements ?? [],
      mismatches: m.mismatches ?? demoMatch?.mismatches ?? [],
      missingInformation: m.missingInformation ?? demoMatch?.missingInformation ?? [],
      aiExplanation: m.aiExplanation ?? demoMatch?.aiExplanation,
      suggestedNextActions: m.suggestedNextActions ?? demoMatch?.suggestedNextActions ?? [],
      warmIntroRoute: m.warmIntroRoute ?? demoMatch?.warmIntroRoute,
    };
  });

  const introductions = (rawDataset.introductions ?? []).map((i) => {
    const demoMatch = demo.introductions.find((di) => di.id === i.id);
    return {
      ...i,
      stage: normaliseIntroductionStage(i.stage),
      matchScore: i.matchScore ?? demoMatch?.matchScore,
      assignedOwner: i.assignedOwner ?? demoMatch?.assignedOwner ?? i.createdBy ?? 'Noura Al-Thani',
      introducedDate: i.introducedDate ?? demoMatch?.introducedDate ?? i.createdAt.slice(0, 10),
      meetingDate: i.meetingDate ?? demoMatch?.meetingDate,
      meetingNotes: i.meetingNotes ?? demoMatch?.meetingNotes,
      investorFeedback: i.investorFeedback ?? demoMatch?.investorFeedback,
      outcome: i.outcome ?? demoMatch?.outcome ?? 'Pending',
    };
  });

  const passLedger = rawDataset.passLedger && rawDataset.passLedger.length > 0
    ? rawDataset.passLedger
    : demo.passLedger;

  const dataCleanupTasks = rawDataset.dataCleanupTasks ?? demo.dataCleanupTasks;

  const fundingRecords: FundingRecord[] = (rawDataset.fundingRecords ?? demo.fundingRecords).map((f) => {
    const demoMatch = demo.fundingRecords.find((df) => df.id === f.id);
    const currency = f.currency ?? demoMatch?.currency ?? 'USD';
    const amount = f.amount ?? demoMatch?.amount ?? f.amountUsd ?? 0;
    const fxRateToQar = f.fxRateToQar ?? demoMatch?.fxRateToQar ?? (currency === 'USD' ? 3.64 : currency === 'QAR' ? 1 : undefined);
    const conversionDate = f.conversionDate ?? demoMatch?.conversionDate ?? (fxRateToQar ? f.closeDate : undefined);
    return {
      ...f,
      status: f.status ?? demoMatch?.status ?? (f.verificationStatus === 'verified' ? 'Received' : 'Committed'),
      currency,
      amount,
      fxRateToQar,
      conversionDate,
      recordedDate: f.recordedDate ?? demoMatch?.recordedDate ?? f.closeDate,
      supportingEvidence: f.supportingEvidence ?? demoMatch?.supportingEvidence ?? f.notes,
      linkedIntroductionId: f.linkedIntroductionId ?? demoMatch?.linkedIntroductionId,
      attribution: f.attribution ?? demoMatch?.attribution,
    };
  });
  for (const df of demo.fundingRecords) {
    if (!fundingRecords.some((f) => f.id === df.id)) {
      fundingRecords.push(df);
    }
  }

  const runwaySnapshots: RunwaySnapshot[] = (rawDataset.runwaySnapshots ?? demo.runwaySnapshots).map((r) => {
    const demoMatch = demo.runwaySnapshots.find((dr) => dr.id === r.id);
    const currency = r.currency ?? demoMatch?.currency ?? 'USD';
    const cashBalance = r.cashBalance ?? demoMatch?.cashBalance ?? r.cashBalanceUsd ?? 0;
    const monthlyOperatingExpenses = r.monthlyOperatingExpenses ?? demoMatch?.monthlyOperatingExpenses ?? Math.max(0, r.monthlyNetBurnUsd ?? 0);
    const monthlyRevenue = r.monthlyRevenue ?? demoMatch?.monthlyRevenue ?? 0;
    const computed = computeRunwayMetrics({
      cashBalance,
      monthlyOperatingExpenses,
      monthlyRevenue,
      currency,
    });
    return {
      ...r,
      currency,
      fxRateToQar: r.fxRateToQar ?? demoMatch?.fxRateToQar ?? (currency === 'USD' ? 3.64 : currency === 'QAR' ? 1 : undefined),
      conversionDate: r.conversionDate ?? demoMatch?.conversionDate ?? r.snapshotDate,
      cashBalance,
      monthlyOperatingExpenses,
      monthlyRevenue,
      monthlyNetBurn: r.monthlyNetBurn ?? demoMatch?.monthlyNetBurn ?? computed.monthlyNetBurn,
      existingFunding: r.existingFunding ?? demoMatch?.existingFunding ?? 0,
      expectedFundraisingAmount: r.expectedFundraisingAmount ?? demoMatch?.expectedFundraisingAmount ?? 0,
      fundingTargetDate: r.fundingTargetDate ?? demoMatch?.fundingTargetDate,
      fundingSources: r.fundingSources ?? demoMatch?.fundingSources ?? [],
      runwayMonths: r.isCashFlowPositive !== undefined ? r.runwayMonths : demoMatch ? demoMatch.runwayMonths : computed.runwayMonths,
      isCashFlowPositive: r.isCashFlowPositive ?? demoMatch?.isCashFlowPositive ?? computed.isCashFlowPositive,
      runwayExplanation: r.runwayExplanation ?? demoMatch?.runwayExplanation ?? computed.runwayExplanation,
      cliffRiskLevel: normaliseRiskLevel(r.cliffRiskLevel, r.runwayMonths ?? computed.runwayMonths),
    };
  });

  return {
    ...demo,
    ...rawDataset,
    organisations,
    startups,
    investors,
    mentors,
    partners,
    contacts,
    relationships,
    readinessAssessments,
    investmentMandates,
    matches,
    introductions,
    passLedger,
    dataCleanupTasks,
    fundingRecords,
    runwaySnapshots,
  };
}

export class LocalDemoDataAdapter implements DataAdapter {
  readonly mode = 'local-demo' as const;

  async loadDataset(): Promise<BridgeQDataset> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        await this.saveDataset(ILLUSTRATIVE_DEMO_DATASET);
        return structuredClone(ILLUSTRATIVE_DEMO_DATASET);
      }
      const parsed = JSON.parse(raw) as BridgeQDataset;
      if (!parsed.organisations || !parsed.startups) {
        await this.saveDataset(ILLUSTRATIVE_DEMO_DATASET);
        return structuredClone(ILLUSTRATIVE_DEMO_DATASET);
      }
      const hydrated = hydrateDataset(parsed);
      await this.saveDataset(hydrated);
      return hydrated;
    } catch {
      return structuredClone(ILLUSTRATIVE_DEMO_DATASET);
    }
  }

  async saveDataset(dataset: BridgeQDataset): Promise<void> {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
  }

  async resetToDemo(): Promise<BridgeQDataset> {
    const fresh = structuredClone(ILLUSTRATIVE_DEMO_DATASET);
    await this.saveDataset(fresh);
    return fresh;
  }
}

export const dataAdapter: DataAdapter = new LocalDemoDataAdapter();
