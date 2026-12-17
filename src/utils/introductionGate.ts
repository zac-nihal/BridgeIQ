import {
  DocumentRecord,
  GateCheckStatus,
  IntroductionGateCheck,
  IntroductionGateSnapshot,
  InvestmentMandate,
  Investor,
  Match,
  PassRecord,
  ReadinessAssessment,
  Startup,
} from '../types/domain';
import { daysSince } from './dataQuality';
import { formatUsd } from './formatters';

export interface GateEvaluationResult extends IntroductionGateSnapshot {
  passConflict?: PassRecord;
}

export function evaluateIntroductionGate(params: {
  startup: Startup;
  investor: Investor;
  mandate?: InvestmentMandate;
  match?: Match;
  assessment?: ReadinessAssessment;
  documents: DocumentRecord[];
  passRecords: PassRecord[];
}): GateEvaluationResult {
  const { startup, investor, mandate, match, assessment, documents, passRecords } = params;
  const checks: IntroductionGateCheck[] = [];

  // 1. Startup readiness
  const score = assessment?.overallScore ?? startup.readinessScore;
  const isAssVerified = (assessment?.verificationStatus ?? startup.verificationStatus) === 'verified';
  let readinessStatus: GateCheckStatus = 'PASS';
  let readinessExp = `Startup readiness score is ${score}/100 (${assessment?.bandLabel ?? 'Standard'}).`;
  if (!assessment || score < 60) {
    readinessStatus = 'BLOCKED';
    readinessExp = !assessment
      ? 'No 6-criteria Readiness Passport completed for this startup.'
      : `Readiness score (${score}/100 · ${assessment.bandLabel}) is below the 60-point minimum for investor introductions.`;
  } else if (score < 75 || !isAssVerified) {
    readinessStatus = 'WARNING';
    readinessExp = !isAssVerified
      ? `Readiness Passport (${score}/100) is not yet human-verified.`
      : `Readiness score (${score}/100 · ${assessment.bandLabel}) has minor open remediation items before Tier-1 outreach.`;
  }
  checks.push({
    key: 'readiness',
    label: '1. Startup readiness',
    status: readinessStatus,
    explanation: readinessExp,
    evidence: assessment
      ? `Passport ${assessment.overallScore}/100 (${assessment.verificationStatus}), assessed ${assessment.assessmentDate}`
      : `Profile score ${startup.readinessScore}/100 (no passport)`,
  });

  // 2. Investor-startup fit
  const fitScore = match?.fitScore ?? 0;
  const criticalMismatches = (match?.mismatches ?? []).filter((m) =>
    m.toLowerCase().includes('stage mismatch') || m.toLowerCase().includes('sector mismatch')
  );
  let fitStatus: GateCheckStatus = 'PASS';
  let fitExp = `Deterministic mandate fit score is ${fitScore}/100.`;
  if (!match) {
    fitStatus = 'WARNING';
    fitExp = 'Manual introduction without a scored Mandate Match record; confirm thesis alignment manually.';
  } else if (fitScore < 55 || criticalMismatches.length >= 2) {
    fitStatus = 'BLOCKED';
    fitExp = `Low investor-startup fit (${fitScore}/100) with critical mismatches: ${criticalMismatches.join('; ') || 'mandate criteria not met'}.`;
  } else if (fitScore < 75 || (match.mismatches?.length ?? 0) > 0) {
    fitStatus = 'WARNING';
    fitExp = `Partial fit (${fitScore}/100): ${(match.mismatches ?? []).join('; ') || 'review thesis caveats prior to send'}.`;
  }
  checks.push({
    key: 'fit',
    label: '2. Investor-startup fit',
    status: fitStatus,
    explanation: fitExp,
    evidence: match
      ? `Match ${fitScore}/100 against ${mandate?.title ?? match.mandateId}`
      : `Startup ${startup.stage} · ${startup.sector} vs ${investor.firmType}`,
  });

  // 3. Investor capacity
  const availCap = investor.availableCapacityUsd ?? 0;
  const minTicket = mandate?.ticketMinUsd ?? investor.ticketMinUsd ?? 100000;
  let capStatus: GateCheckStatus = 'PASS';
  let capExp = `Investor has ${formatUsd(availCap)} available capacity vs ${formatUsd(minTicket)} minimum ticket.`;
  if (availCap <= 0 || availCap < minTicket) {
    capStatus = 'BLOCKED';
    capExp =
      availCap <= 0
        ? 'Investor available deployment capacity is $0 or unverified.'
        : `Available capacity (${formatUsd(availCap)}) is below minimum ticket (${formatUsd(minTicket)}).`;
  } else if (availCap < minTicket * 1.5) {
    capStatus = 'WARNING';
    capExp = `Remaining capacity (${formatUsd(availCap)}) leaves tight headroom above ${formatUsd(minTicket)} minimum ticket.`;
  }
  checks.push({
    key: 'capacity',
    label: '3. Investor capacity',
    status: capStatus,
    explanation: capExp,
    evidence: `Available: ${formatUsd(availCap)} · Ticket: ${formatUsd(minTicket)}–${formatUsd(mandate?.ticketMaxUsd ?? investor.ticketMaxUsd)}`,
  });

  // 4. Data recency
  const stAge = daysSince(startup.lastVerifiedDate || startup.updatedAt);
  const invAge = daysSince(investor.lastVerifiedDate || investor.updatedAt);
  const maxAge = Math.max(stAge ?? 999, invAge ?? 999);
  let recStatus: GateCheckStatus = 'PASS';
  let recExp = `Startup verified ${stAge ?? '?'}d ago; Investor verified ${invAge ?? '?'}d ago.`;
  if (maxAge > 45 || startup.verificationStatus !== 'verified' && maxAge > 30) {
    recStatus = 'BLOCKED';
    recExp = `Stale record detected (${maxAge} days since last verification). Refresh data before sending an external introduction.`;
  } else if (maxAge > 30 || startup.verificationStatus !== 'verified' || investor.verificationStatus !== 'verified') {
    recStatus = 'WARNING';
    recExp = `Record verification is approaching staleness (${maxAge}d) or has an unverified profile status.`;
  }
  checks.push({
    key: 'recency',
    label: '4. Data recency',
    status: recStatus,
    explanation: recExp,
    evidence: `Startup verified: ${startup.lastVerifiedDate || 'Never'} · Investor verified: ${investor.lastVerifiedDate || 'Never'}`,
  });

  // 5. Freshness and completeness of startup information
  const missingFields: string[] = [];
  if (!startup.website?.trim()) missingFields.push('website');
  if (!startup.founders || startup.founders.length === 0) missingFields.push('founders');
  if (!startup.product?.trim()) missingFields.push('product');
  if (!startup.traction?.trim()) missingFields.push('traction');
  if (!startup.cashBalanceUsd || startup.cashBalanceUsd <= 0) missingFields.push('cashBalanceUsd');
  if (!startup.targetRaiseUsd || startup.targetRaiseUsd <= 0) missingFields.push('targetRaiseUsd');

  const startupDocs = documents.filter((d) => d.entityType === 'Startup' && d.entityId === startup.id);
  const verifiedDocs = startupDocs.filter((d) => d.verificationStatus === 'verified');
  const passConflict = passRecords.find(
    (p) => p.startupId === startup.id && p.investorId === investor.id && !p.reReviewCompleted
  );

  let compStatus: GateCheckStatus = 'PASS';
  let compExp = `All core startup fields populated and ${verifiedDocs.length} verified data room document(s) attached.`;

  if (passConflict) {
    compStatus = 'BLOCKED';
    compExp = `Duplicate introduction blocked by Pass Ledger: ${investor.name} declined on ${passConflict.declinedDate} (${passConflict.rejectionReason}). Complete a Pass Re-Review first.`;
  } else if (missingFields.length >= 2 || startupDocs.length === 0) {
    compStatus = 'BLOCKED';
    compExp =
      startupDocs.length === 0
        ? `No data room documents attached for ${startup.name}${missingFields.length > 0 ? `; missing ${missingFields.join(', ')}` : ''}.`
        : `Missing required startup fields: ${missingFields.join(', ')}.`;
  } else if (missingFields.length === 1 || verifiedDocs.length === 0 || (assessment?.missingEvidenceFlags.length ?? 0) > 0) {
    compStatus = 'WARNING';
    compExp = [
      missingFields.length > 0 ? `Missing field: ${missingFields.join(', ')}` : '',
      verifiedDocs.length === 0 ? 'Data room docs not yet human-verified' : '',
      assessment && assessment.missingEvidenceFlags.length > 0
        ? `Open evidence flags: ${assessment.missingEvidenceFlags[0]}`
        : '',
    ]
      .filter(Boolean)
      .join('; ');
  }

  checks.push({
    key: 'completeness',
    label: '5. Startup information completeness',
    status: compStatus,
    explanation: compExp,
    evidence: `${startupDocs.length} doc(s) (${verifiedDocs.length} verified) · Missing fields: ${missingFields.length}`,
  });

  const overallStatus: GateCheckStatus = checks.some((c) => c.status === 'BLOCKED')
    ? 'BLOCKED'
    : checks.some((c) => c.status === 'WARNING')
      ? 'WARNING'
      : 'PASS';

  return {
    evaluatedAt: new Date().toISOString(),
    overallStatus,
    checks,
    overrideUsed: false,
    passConflict,
  };
}
