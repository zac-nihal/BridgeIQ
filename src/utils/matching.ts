import {
  Investor,
  InvestmentMandate,
  MatchFactorKey,
  MatchFactorScore,
  MatchingFactorWeights,
  PassRecord,
  ReadinessAssessment,
  Relationship,
  Startup,
} from '../types/domain';
import { daysSince } from './dataQuality';
import { formatUsd } from './formatters';

export const DEFAULT_MATCHING_WEIGHTS: MatchingFactorWeights = {
  sectorCompatibility: 20,
  stageCompatibility: 15,
  ticketCompatibility: 15,
  geographyCompatibility: 10,
  startupReadiness: 15,
  investorCapacity: 10,
  relationshipStrength: 10,
  dataRecency: 5,
};

export const MATCH_FACTOR_META: Array<{ key: MatchFactorKey; label: string }> = [
  { key: 'sectorCompatibility', label: 'Sector compatibility' },
  { key: 'stageCompatibility', label: 'Investment stage compatibility' },
  { key: 'ticketCompatibility', label: 'Ticket size compatibility' },
  { key: 'geographyCompatibility', label: 'Geographic compatibility' },
  { key: 'startupReadiness', label: 'Startup readiness' },
  { key: 'investorCapacity', label: 'Investor available capacity' },
  { key: 'relationshipStrength', label: 'Relationship & intro pathway' },
  { key: 'dataRecency', label: 'Data recency' },
];

export interface DeterministicMatchResult {
  fitScore: number;
  factorScores: MatchFactorScore[];
  matchedRequirements: string[];
  mismatches: string[];
  missingInformation: string[];
  naturalLanguageExplanation: string;
  warmIntroRoute?: string;
  evidenceRefs: string[];
  risks: string[];
  priorPassConflict?: PassRecord;
}

const STAGE_ORDER: Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'> = [
  'Pre-Seed',
  'Seed',
  'Series A',
  'Growth',
];

function normaliseTokens(str: string): string[] {
  return str
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
}

export function computeDeterministicMatch(params: {
  startup: Startup;
  investor: Investor;
  mandate: InvestmentMandate;
  assessment?: ReadinessAssessment;
  relationships: Relationship[];
  weights?: MatchingFactorWeights;
  passRecords?: PassRecord[];
}): DeterministicMatchResult {
  const {
    startup,
    investor,
    mandate,
    assessment,
    relationships,
    weights = DEFAULT_MATCHING_WEIGHTS,
    passRecords = [],
  } = params;

  const matchedRequirements: string[] = [];
  const mismatches: string[] = [];
  const missingInformation: string[] = [];
  const evidenceRefs: string[] = [];
  const risks: string[] = [];

  // 1. Sector compatibility
  const targetSectors = mandate.sectors.length > 0 ? mandate.sectors : investor.preferredSectors;
  let sectorScore = 0;
  let sectorStatus: MatchFactorScore['status'] = 'Mismatch';
  let sectorDetail = '';
  if (targetSectors.length === 0) {
    sectorScore = 40;
    sectorStatus = 'Missing Data';
    sectorDetail = 'Investor mandate has no preferred sectors specified.';
    missingInformation.push('Investor mandate sector preferences missing');
  } else {
    const startupSecTokens = new Set([
      ...normaliseTokens(startup.sector),
      ...normaliseTokens(startup.industry),
    ]);
    const exactMatch = targetSectors.some(
      (s) => s.toLowerCase() === startup.sector.toLowerCase()
    );
    const tokenOverlap = targetSectors.some((s) =>
      normaliseTokens(s).some((tok) => startupSecTokens.has(tok))
    );
    if (exactMatch) {
      sectorScore = 100;
      sectorStatus = 'Matched';
      sectorDetail = `Exact sector match on ${startup.sector}.`;
      matchedRequirements.push(`Sector: ${startup.sector} matches mandate`);
      evidenceRefs.push(`Sector fit: ${startup.sector} ∈ ${mandate.title}`);
    } else if (tokenOverlap) {
      sectorScore = 72;
      sectorStatus = 'Partial';
      sectorDetail = `Adjacent thematic overlap between ${startup.sector} and ${targetSectors.join(', ')}.`;
      matchedRequirements.push(`Adjacent sector overlap (${startup.sector})`);
    } else {
      sectorScore = 20;
      sectorStatus = 'Mismatch';
      sectorDetail = `${startup.sector} is outside mandate focus (${targetSectors.join(', ')}).`;
      mismatches.push(`Sector mismatch: ${startup.sector} vs mandate (${targetSectors.join(', ')})`);
    }
  }

  // 2. Stage compatibility
  const targetStages = mandate.stages.length > 0 ? mandate.stages : investor.investmentStages;
  let stageScore = 0;
  let stageStatus: MatchFactorScore['status'] = 'Mismatch';
  let stageDetail = '';
  if (targetStages.length === 0) {
    stageScore = 40;
    stageStatus = 'Missing Data';
    stageDetail = 'No investment stages defined on mandate.';
    missingInformation.push('Mandate investment stages not specified');
  } else if (targetStages.includes(startup.stage)) {
    stageScore = 100;
    stageStatus = 'Matched';
    stageDetail = `Startup stage (${startup.stage}) matches mandate stages (${targetStages.join(', ')}).`;
    matchedRequirements.push(`Stage: ${startup.stage} within target mandate`);
    evidenceRefs.push(`Stage fit: ${startup.stage} in [${targetStages.join(', ')}]`);
  } else {
    const sIdx = STAGE_ORDER.indexOf(startup.stage);
    const minDist = Math.min(...targetStages.map((ts) => Math.abs(STAGE_ORDER.indexOf(ts) - sIdx)));
    if (minDist === 1) {
      stageScore = 50;
      stageStatus = 'Partial';
      stageDetail = `Adjacent stage: startup is ${startup.stage}; mandate targets ${targetStages.join(', ')}.`;
      mismatches.push(`Adjacent stage gap: ${startup.stage} vs ${targetStages.join('/')}`);
    } else {
      stageScore = 10;
      stageStatus = 'Mismatch';
      stageDetail = `Stage mismatch: ${startup.stage} vs ${targetStages.join(', ')}.`;
      mismatches.push(`Stage mismatch: ${startup.stage} outside ${targetStages.join(', ')}`);
    }
  }

  // 3. Ticket compatibility
  let ticketScore = 0;
  let ticketStatus: MatchFactorScore['status'] = 'Mismatch';
  let ticketDetail = '';
  const minT = mandate.ticketMinUsd || investor.ticketMinUsd;
  const maxT = mandate.ticketMaxUsd || investor.ticketMaxUsd;
  if (!startup.targetRaiseUsd || startup.targetRaiseUsd <= 0) {
    ticketScore = 30;
    ticketStatus = 'Missing Data';
    ticketDetail = 'Startup target raise amount is missing or zero.';
    missingInformation.push('Startup fundraising target amount not recorded');
  } else if (!minT || !maxT) {
    ticketScore = 35;
    ticketStatus = 'Missing Data';
    ticketDetail = 'Investor ticket range is incomplete.';
    missingInformation.push('Investor min/max ticket range incomplete');
  } else if (startup.targetRaiseUsd >= minT && startup.targetRaiseUsd <= maxT * 2.2) {
    // Lead/Co-lead cheque covers a meaningful slice (or full round) of target raise
    ticketScore = 100;
    ticketStatus = 'Matched';
    ticketDetail = `Target raise ${formatUsd(startup.targetRaiseUsd)} aligns cleanly with ${formatUsd(minT)}–${formatUsd(maxT)} ${mandate.leadPreference} ticket.`;
    matchedRequirements.push(`Ticket: ${formatUsd(minT)}–${formatUsd(maxT)} aligns with ${formatUsd(startup.targetRaiseUsd)} raise`);
    evidenceRefs.push(`Ticket check: ${formatUsd(startup.targetRaiseUsd)} target vs ${formatUsd(minT)}–${formatUsd(maxT)}`);
  } else if (startup.targetRaiseUsd < minT && startup.targetRaiseUsd >= minT * 0.55) {
    ticketScore = 62;
    ticketStatus = 'Partial';
    ticketDetail = `Round size (${formatUsd(startup.targetRaiseUsd)}) is slightly below mandate minimum (${formatUsd(minT)}).`;
    mismatches.push(`Round size (${formatUsd(startup.targetRaiseUsd)}) below typical ticket floor (${formatUsd(minT)})`);
  } else if (startup.targetRaiseUsd > maxT * 2.2 && maxT >= startup.targetRaiseUsd * 0.15) {
    ticketScore = 68;
    ticketStatus = 'Partial';
    ticketDetail = `Investor max ticket (${formatUsd(maxT)}) fits as syndicate/co-investor in ${formatUsd(startup.targetRaiseUsd)} round.`;
    matchedRequirements.push(`Co-investor ticket capacity (${formatUsd(maxT)} max)`);
  } else {
    ticketScore = 20;
    ticketStatus = 'Mismatch';
    ticketDetail = `Ticket mismatch: ${formatUsd(startup.targetRaiseUsd)} raise vs ${formatUsd(minT)}–${formatUsd(maxT)} cheque.`;
    mismatches.push(`Ticket size mismatch (${formatUsd(startup.targetRaiseUsd)} vs ${formatUsd(minT)}–${formatUsd(maxT)})`);
  }

  // 4. Geographic compatibility
  let geoScore = 0;
  let geoStatus: MatchFactorScore['status'] = 'Mismatch';
  let geoDetail = '';
  const geos = mandate.geographies.map((g) => g.toLowerCase());
  const stLoc = startup.location.toLowerCase();
  if (geos.length === 0 || !stLoc) {
    geoScore = 45;
    geoStatus = 'Missing Data';
    geoDetail = 'Geography preference or startup location missing.';
    missingInformation.push('Geography coverage incomplete');
  } else {
    const isQatarStartup = stLoc.includes('qatar') || stLoc.includes('doha') || stLoc.includes('lusail') || stLoc.includes('al khor') || stLoc.includes('wakrah');
    const directMatch =
      geos.some((g) => stLoc.includes(g)) ||
      (isQatarStartup && geos.some((g) => ['qatar', 'gcc', 'mena', 'global'].includes(g)));
    if (directMatch) {
      geoScore = 100;
      geoStatus = 'Matched';
      geoDetail = `${startup.location} falls inside mandate geography (${mandate.geographies.join(', ')}).`;
      matchedRequirements.push(`Geography: ${startup.location} covered by mandate`);
    } else {
      geoScore = 25;
      geoStatus = 'Mismatch';
      geoDetail = `${startup.location} is outside mandate geographies (${mandate.geographies.join(', ')}).`;
      mismatches.push(`Geography mismatch: ${startup.location} vs ${mandate.geographies.join(', ')}`);
    }
  }

  // 5. Startup readiness
  const readinessVal = assessment?.overallScore ?? startup.readinessScore ?? 0;
  const readinessVerified = (assessment?.verificationStatus ?? startup.verificationStatus) === 'verified';
  let readinessScore = readinessVal;
  let readinessStatus: MatchFactorScore['status'] = 'Matched';
  let readinessDetail = '';
  if (!assessment) {
    readinessScore = Math.min(readinessVal, 55);
    readinessStatus = 'Missing Data';
    readinessDetail = `No formal 6-criteria Readiness Passport saved (profile score ${readinessVal}/100).`;
    missingInformation.push('Formal 6-criteria Readiness Passport missing');
    risks.push('Complete and verify 6-criteria Readiness Passport before investor outreach');
  } else if (readinessVal >= 80 && readinessVerified) {
    readinessScore = readinessVal;
    readinessStatus = 'Matched';
    readinessDetail = `Verified Investor-ready passport (${readinessVal}/100).`;
    matchedRequirements.push(`Readiness: ${readinessVal}/100 (${assessment.bandLabel}, verified)`);
    evidenceRefs.push(`Readiness Passport: ${readinessVal}/100 verified by ${assessment.approvedBy ?? assessment.assessedBy}`);
  } else if (readinessVal >= 60) {
    readinessScore = readinessVerified ? readinessVal : Math.round(readinessVal * 0.85);
    readinessStatus = 'Partial';
    readinessDetail = `${assessment.bandLabel} (${readinessVal}/100${readinessVerified ? ', verified' : ', pending verification'}).`;
    if (!readinessVerified) missingInformation.push('Readiness Passport awaiting human verifier approval');
    if (assessment.missingEvidenceFlags.length > 0) {
      risks.push(`Missing readiness evidence: ${assessment.missingEvidenceFlags[0]}`);
    }
  } else {
    readinessScore = readinessVal;
    readinessStatus = 'Mismatch';
    readinessDetail = `Readiness score ${readinessVal}/100 (${assessment.bandLabel}) is below investor-ready threshold.`;
    mismatches.push(`Startup readiness ${readinessVal}/100 (${assessment.bandLabel}) needs remediation`);
    risks.push(`Low readiness (${readinessVal}/100): complete improvement tasks prior to intro`);
  }

  // 6. Investor available capacity
  let capScore = 0;
  let capStatus: MatchFactorScore['status'] = 'Matched';
  let capDetail = '';
  const avail = investor.availableCapacityUsd ?? 0;
  if (!avail || avail <= 0) {
    capScore = 20;
    capStatus = 'Missing Data';
    capDetail = 'Investor available deployment capacity is zero or unverified.';
    missingInformation.push('Investor available deployment capacity missing or $0');
    risks.push('Confirm current dry powder / available capacity with investor contact');
  } else if (avail >= (minT || 100000) * 2) {
    capScore = 100;
    capStatus = 'Matched';
    capDetail = `${formatUsd(avail)} dry powder comfortably covers ${formatUsd(minT)}–${formatUsd(maxT)} ticket.`;
    matchedRequirements.push(`Capacity: ${formatUsd(avail)} available capital`);
  } else if (avail >= (minT || 100000)) {
    capScore = 70;
    capStatus = 'Partial';
    capDetail = `${formatUsd(avail)} remaining capacity fits minimum ticket (${formatUsd(minT)}), monitor allocation limits.`;
    risks.push(`Investor remaining capacity (${formatUsd(avail)}) is close to minimum ticket size`);
  } else {
    capScore = 15;
    capStatus = 'Mismatch';
    capDetail = `Available capacity (${formatUsd(avail)}) is below mandate minimum ticket (${formatUsd(minT)}).`;
    mismatches.push(`Insufficient investor capacity (${formatUsd(avail)} < ${formatUsd(minT)})`);
  }

  // 7. Relationship strength & introduction pathway
  const directLinks = relationships.filter(
    (r) =>
      (r.sourceId === startup.id && r.targetId === investor.id) ||
      (r.targetId === startup.id && r.sourceId === investor.id)
  );
  const invLinks = relationships.filter(
    (r) => r.sourceId === investor.id || r.targetId === investor.id
  );
  let relScore = 40;
  let relStatus: MatchFactorScore['status'] = 'Partial';
  let relDetail = '';
  let warmIntroRoute: string | undefined;

  if (directLinks.length > 0) {
    const best = directLinks[0];
    relScore = best.strength === 'Strong' ? 100 : best.strength === 'Moderate' ? 82 : 62;
    relStatus = 'Matched';
    warmIntroRoute = best.warmIntroRoute || `${best.relationshipOwner} → ${investor.name}`;
    relDetail = `Direct ${best.strength} relationship (${best.relationshipType}) owned by ${best.relationshipOwner}.`;
    matchedRequirements.push(`Direct ${best.strength} relationship via ${best.relationshipOwner}`);
    evidenceRefs.push(`Relationship: ${warmIntroRoute}`);
  } else if (invLinks.length > 0) {
    // Check 2-hop warm route via shared mentor/partner/investor
    const bestInvLink = invLinks.find((l) => l.strength === 'Strong') ?? invLinks[0];
    relScore = bestInvLink.strength === 'Strong' ? 78 : 65;
    relStatus = 'Partial';
    warmIntroRoute =
      bestInvLink.warmIntroRoute ||
      `${startup.assignedProgrammeManager} → ${bestInvLink.relationshipOwner} → ${investor.name}`;
    relDetail = `Warm intro pathway via ${bestInvLink.relationshipOwner} (${bestInvLink.relationshipType}).`;
    matchedRequirements.push(`Warm intro path available via ${bestInvLink.relationshipOwner}`);
  } else {
    relScore = investor.relationshipTier === 'Tier 1 Core' ? 58 : 35;
    relStatus = 'Missing Data';
    relDetail = `No mapped warm relationship edge to ${investor.name}; outreach relies on ${investor.relationshipTier} channel.`;
    missingInformation.push('No mapped warm introduction route in Network Graph');
  }

  // 8. Data recency
  const stAge = daysSince(startup.lastVerifiedDate || startup.updatedAt);
  const invAge = daysSince(investor.lastVerifiedDate || investor.updatedAt);
  const maxAge = Math.max(stAge ?? 999, invAge ?? 999);
  let recencyScore = 50;
  let recencyStatus: MatchFactorScore['status'] = 'Matched';
  let recencyDetail = '';
  if (stAge === null || invAge === null) {
    recencyScore = 30;
    recencyStatus = 'Missing Data';
    recencyDetail = 'Missing verification date on startup or investor record.';
    missingInformation.push('Missing lastVerifiedDate on startup or investor');
  } else if (maxAge <= 30 && startup.verificationStatus === 'verified' && investor.verificationStatus === 'verified') {
    recencyScore = 100;
    recencyStatus = 'Matched';
    recencyDetail = `Both records verified within 30 days (startup ${stAge}d, investor ${invAge}d ago).`;
  } else if (maxAge <= 45) {
    recencyScore = 65;
    recencyStatus = 'Partial';
    recencyDetail = `Record age ${maxAge} days (${startup.verificationStatus} / ${investor.verificationStatus}).`;
    if (startup.verificationStatus !== 'verified') missingInformation.push('Startup profile unverified');
    if (investor.verificationStatus !== 'verified') missingInformation.push('Investor profile unverified');
  } else {
    recencyScore = 25;
    recencyStatus = 'Mismatch';
    recencyDetail = `Stale verification (${maxAge} days old); data refresh required.`;
    mismatches.push(`Stale profile data (${maxAge} days since last verification)`);
  }

  const factorScores: MatchFactorScore[] = [
    { key: 'sectorCompatibility', label: 'Sector compatibility', weightPercent: weights.sectorCompatibility, score: sectorScore, status: sectorStatus, detail: sectorDetail },
    { key: 'stageCompatibility', label: 'Investment stage compatibility', weightPercent: weights.stageCompatibility, score: stageScore, status: stageStatus, detail: stageDetail },
    { key: 'ticketCompatibility', label: 'Ticket size compatibility', weightPercent: weights.ticketCompatibility, score: ticketScore, status: ticketStatus, detail: ticketDetail },
    { key: 'geographyCompatibility', label: 'Geographic compatibility', weightPercent: weights.geographyCompatibility, score: geoScore, status: geoStatus, detail: geoDetail },
    { key: 'startupReadiness', label: 'Startup readiness', weightPercent: weights.startupReadiness, score: readinessScore, status: readinessStatus, detail: readinessDetail },
    { key: 'investorCapacity', label: 'Investor available capacity', weightPercent: weights.investorCapacity, score: capScore, status: capStatus, detail: capDetail },
    { key: 'relationshipStrength', label: 'Relationship & intro pathway', weightPercent: weights.relationshipStrength, score: relScore, status: relStatus, detail: relDetail },
    { key: 'dataRecency', label: 'Data recency', weightPercent: weights.dataRecency, score: recencyScore, status: recencyStatus, detail: recencyDetail },
  ];

  const totalWeight = factorScores.reduce((acc, f) => acc + f.weightPercent, 0) || 100;
  const fitScore = Math.round(
    factorScores.reduce((acc, f) => acc + f.score * f.weightPercent, 0) / totalWeight
  );

  // Check prior Pass Ledger conflicts
  const priorPassConflict = passRecords.find(
    (p) => p.startupId === startup.id && p.investorId === investor.id && !p.reReviewCompleted
  );
  if (priorPassConflict) {
    risks.unshift(`Prior Investor Pass on ${priorPassConflict.declinedDate}: "${priorPassConflict.rejectionReason}" (re-review required).`);
  }

  const naturalLanguageExplanation = [
    `${startup.name} (${startup.stage}, ${startup.sector}, seeking ${formatUsd(startup.targetRaiseUsd)}) scores ${fitScore}/100 against ${investor.name} — ${mandate.title}.`,
    matchedRequirements.length > 0 ? `Strengths: ${matchedRequirements.slice(0, 3).join('; ')}.` : '',
    mismatches.length > 0 ? `Mismatches: ${mismatches.join('; ')}.` : '',
    missingInformation.length > 0 ? `Missing data: ${missingInformation.join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    fitScore,
    factorScores,
    matchedRequirements,
    mismatches,
    missingInformation,
    naturalLanguageExplanation,
    warmIntroRoute,
    evidenceRefs: evidenceRefs.slice(0, 4),
    risks: risks.slice(0, 4),
    priorPassConflict,
  };
}
