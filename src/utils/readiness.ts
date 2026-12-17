import {
  CriterionKey,
  ReadinessAssessment,
  ReadinessBandLabel,
  ReadinessBandThresholds,
  ReadinessCriterionDetail,
  ReadinessCriterionWeights,
} from '../types/domain';

export const DEFAULT_READINESS_WEIGHTS: ReadinessCriterionWeights = {
  teamStrength: 15,
  productTechnology: 15,
  marketValidation: 20,
  businessModelTraction: 15,
  financialReadiness: 15,
  fundraisingReadiness: 20,
};

export const DEFAULT_READINESS_THRESHOLDS: ReadinessBandThresholds = {
  investorReadyMin: 80,
  nearlyReadyMin: 60,
  needsImprovementMin: 40,
};

export const CRITERION_META: Array<{ key: CriterionKey; label: string }> = [
  { key: 'teamStrength', label: 'Team strength' },
  { key: 'productTechnology', label: 'Product and technology' },
  { key: 'marketValidation', label: 'Market validation' },
  { key: 'businessModelTraction', label: 'Business model and traction' },
  { key: 'financialReadiness', label: 'Financial readiness' },
  { key: 'fundraisingReadiness', label: 'Fundraising readiness' },
];

export function computeWeightedReadinessScore(
  criteria: Record<CriterionKey, ReadinessCriterionDetail>,
  weights: ReadinessCriterionWeights = DEFAULT_READINESS_WEIGHTS
): number {
  const totalWeight =
    weights.teamStrength +
    weights.productTechnology +
    weights.marketValidation +
    weights.businessModelTraction +
    weights.financialReadiness +
    weights.fundraisingReadiness;
  if (totalWeight <= 0) return 0;

  const weighted =
    (criteria.teamStrength?.score ?? 0) * weights.teamStrength +
    (criteria.productTechnology?.score ?? 0) * weights.productTechnology +
    (criteria.marketValidation?.score ?? 0) * weights.marketValidation +
    (criteria.businessModelTraction?.score ?? 0) * weights.businessModelTraction +
    (criteria.financialReadiness?.score ?? 0) * weights.financialReadiness +
    (criteria.fundraisingReadiness?.score ?? 0) * weights.fundraisingReadiness;

  return Math.round(weighted / totalWeight);
}

export function getReadinessBand(
  score: number,
  thresholds: ReadinessBandThresholds = DEFAULT_READINESS_THRESHOLDS
): ReadinessBandLabel {
  if (score >= thresholds.investorReadyMin) return 'Investor-ready';
  if (score >= thresholds.nearlyReadyMin) return 'Nearly ready';
  if (score >= thresholds.needsImprovementMin) return 'Needs improvement';
  return 'Early development';
}

export function bandToLegacyTier(band: ReadinessBandLabel): ReadinessAssessment['tierLabel'] {
  if (band === 'Investor-ready') return 'Investor Ready';
  if (band === 'Nearly ready') return 'Near Ready';
  return 'Foundation Building';
}

export function buildEmptyCriteria(
  weights: ReadinessCriterionWeights = DEFAULT_READINESS_WEIGHTS,
  initialScores?: Partial<Record<CriterionKey, number>>
): Record<CriterionKey, ReadinessCriterionDetail> {
  return {
    teamStrength: {
      key: 'teamStrength',
      label: 'Team strength',
      weightPercent: weights.teamStrength,
      score: initialScores?.teamStrength ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
    productTechnology: {
      key: 'productTechnology',
      label: 'Product and technology',
      weightPercent: weights.productTechnology,
      score: initialScores?.productTechnology ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
    marketValidation: {
      key: 'marketValidation',
      label: 'Market validation',
      weightPercent: weights.marketValidation,
      score: initialScores?.marketValidation ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
    businessModelTraction: {
      key: 'businessModelTraction',
      label: 'Business model and traction',
      weightPercent: weights.businessModelTraction,
      score: initialScores?.businessModelTraction ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
    financialReadiness: {
      key: 'financialReadiness',
      label: 'Financial readiness',
      weightPercent: weights.financialReadiness,
      score: initialScores?.financialReadiness ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
    fundraisingReadiness: {
      key: 'fundraisingReadiness',
      label: 'Fundraising readiness',
      weightPercent: weights.fundraisingReadiness,
      score: initialScores?.fundraisingReadiness ?? 0,
      reviewerNotes: '',
      supportingEvidence: [],
      missingDocuments: [],
      aiObservations: '',
      improvementTasks: [],
    },
  };
}
