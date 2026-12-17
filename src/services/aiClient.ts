import {
  Contact,
  DocumentRecord,
  FollowUpActivity,
  Introduction,
  InvestmentMandate,
  Investor,
  Match,
  Organisation,
  ReadinessAssessment,
  ReadinessCriterionWeights,
  RunwaySnapshot,
  Startup,
} from '../types/domain';
import { DeterministicMatchResult } from '../utils/matching';
import { FollowUpAlertType } from '../utils/followUpAutomation';

export interface ReadinessBriefResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  executiveSummary: string;
  strengths: string[];
  criticalGaps: string[];
  recommendedNextStep: string;
}

export interface ReadinessAssessmentAiResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  criteriaResults: Array<{
    key: string;
    score: number;
    aiObservations: string;
    missingDocuments: string[];
    suggestedTask: string;
  }>;
  strengths: string[];
  weaknesses: string[];
  recommendedActions: string[];
  missingEvidenceFlags: string[];
}

export interface MatchAnalysisResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  fitScore: number;
  explanation: string;
  suggestedNextActions: string[];
  evidenceRefs: string[];
  risks: string[];
}

export interface IntroDraftResponse {
  generatedAt: string;
  origin: 'ai_suggested';
  subjectLine: string;
  bodyText: string;
}

export interface FollowUpDraftResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  subjectLine: string;
  bodyText: string;
}

export interface ImpactSummaryResponse {
  generatedAt: string;
  origin: 'ai_suggested';
  headlineSummary: string;
  keyHighlights: string[];
  strategicFocusNextQuarter: string;
}

export interface RunwayRiskResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  riskSummary: string;
  keyRiskDrivers: string[];
  recommendedActions: string[];
  verificationCaveat: string;
}

export interface ExecutiveReportAiResponse {
  generatedAt: string;
  model: string;
  origin: 'ai_suggested';
  executiveSummary: string;
  ecosystemOverview: string;
  startupReadinessAnalysis: string;
  investorEngagement: string;
  introductionPerformance: string;
  fundingOutcomes: string;
  capitalMobilised: string;
  fundingRisks: string;
  challengesAndLessons: string;
  nextQuarterRecommendations: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const aiClient = {
  async checkHealth(): Promise<{ ok: boolean; aiConfigured: boolean }> {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiConfigured: false };
    return res.json();
  },

  generateReadinessBrief(payload: {
    startup: Startup;
    assessment: ReadinessAssessment | undefined;
    runway: RunwaySnapshot | undefined;
  }): Promise<ReadinessBriefResponse> {
    return postJson<ReadinessBriefResponse>('/api/ai/readiness-brief', payload);
  },

  generateReadinessAssessment(payload: {
    startup: Startup;
    documents: DocumentRecord[];
    runway: RunwaySnapshot | undefined;
    weights: ReadinessCriterionWeights;
  }): Promise<ReadinessAssessmentAiResponse> {
    return postJson<ReadinessAssessmentAiResponse>('/api/ai/readiness-assessment', payload);
  },

  generateMatchAnalysis(payload: {
    startup: Startup;
    assessment: ReadinessAssessment | undefined;
    investor: Investor;
    mandate: InvestmentMandate;
    deterministicResult: DeterministicMatchResult;
  }): Promise<MatchAnalysisResponse> {
    return postJson<MatchAnalysisResponse>('/api/ai/match-analysis', payload);
  },

  generateIntroDraft(payload: {
    startup: Startup;
    investor: Investor;
    contact: Contact | undefined;
    match: Match | undefined;
  }): Promise<IntroDraftResponse> {
    return postJson<IntroDraftResponse>('/api/ai/intro-draft', payload);
  },

  generateFollowUpDraft(payload: {
    startup: Startup;
    investor: Investor;
    contact: Contact | undefined;
    introduction: Introduction;
    alertType: FollowUpAlertType;
    followUps: FollowUpActivity[];
  }): Promise<FollowUpDraftResponse> {
    return postJson<FollowUpDraftResponse>('/api/ai/followup-draft', payload);
  },

  generateImpactSummary(payload: {
    organisation: Organisation;
    quarterLabel: string;
    metrics: Record<string, unknown>;
  }): Promise<ImpactSummaryResponse> {
    return postJson<ImpactSummaryResponse>('/api/ai/impact-summary', payload);
  },

  generateRunwayRiskAnalysis(payload: {
    startup: Startup;
    runwaySnapshot: RunwaySnapshot;
    alerts: unknown[];
    fundingRecords: unknown[];
    thresholds: { criticalMaxMonths: number; warningMaxMonths: number };
  }): Promise<RunwayRiskResponse> {
    return postJson<RunwayRiskResponse>('/api/ai/runway-risk', payload);
  },

  generateExecutiveReport(payload: {
    organisation: Organisation;
    periodLabel: string;
    displayCurrency: string;
    calculatedMetrics: Record<string, unknown>;
    readinessSummary: Record<string, unknown>;
    riskSummary: Record<string, unknown>;
    attributionSummary: Record<string, unknown>;
    passSummary: Record<string, unknown>;
    alertsSummary: unknown[];
  }): Promise<ExecutiveReportAiResponse> {
    return postJson<ExecutiveReportAiResponse>('/api/ai/executive-report', payload);
  },
};
