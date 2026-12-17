import { Contact, Investor, Mentor, Partner, Relationship, Startup } from '../types/domain';

export interface DataQualityIssue {
  id: string;
  entityType: 'Startup' | 'Investor' | 'Contact' | 'Relationship' | 'Mentor' | 'Partner';
  entityId: string;
  entityLabel: string;
  issueType: 'Missing Fields' | 'Stale Record' | 'Duplicate Contact' | 'Unverified Relationship';
  severity: 'High' | 'Medium';
  details: string;
  lastVerifiedDate?: string;
  duplicateTargetId?: string;
}

const REFERENCE_TODAY = new Date('2026-11-15T00:00:00Z').getTime();
const STALE_DAYS_THRESHOLD = 30;

export function daysSince(dateStr?: string): number | null {
  if (!dateStr) return null;
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.floor((REFERENCE_TODAY - ts) / 86_400_000);
}

export function scanDataQuality(params: {
  startups: Startup[];
  investors: Investor[];
  mentors: Mentor[];
  partners: Partner[];
  contacts: Contact[];
  relationships: Relationship[];
}): DataQualityIssue[] {
  const issues: DataQualityIssue[] = [];

  // 1. Missing fields & Stale records on Startups
  params.startups.forEach((s) => {
    const missing: string[] = [];
    if (!s.website?.trim()) missing.push('website');
    if (!s.founders || s.founders.length === 0) missing.push('founders');
    if (!s.product?.trim()) missing.push('product');
    if (!s.traction?.trim()) missing.push('traction');
    if (!s.assignedProgrammeManager?.trim()) missing.push('assignedProgrammeManager');
    if (!s.cashBalanceUsd || s.cashBalanceUsd <= 0) missing.push('cashBalanceUsd');

    if (missing.length > 0) {
      issues.push({
        id: `dq-miss-${s.id}`,
        entityType: 'Startup',
        entityId: s.id,
        entityLabel: s.name,
        issueType: 'Missing Fields',
        severity: missing.length >= 2 ? 'High' : 'Medium',
        details: `Missing fields: ${missing.join(', ')}`,
        lastVerifiedDate: s.lastVerifiedDate,
      });
    }

    const age = daysSince(s.lastVerifiedDate || s.updatedAt);
    if (s.verificationStatus !== 'verified' || (age !== null && age > STALE_DAYS_THRESHOLD)) {
      issues.push({
        id: `dq-stale-${s.id}`,
        entityType: 'Startup',
        entityId: s.id,
        entityLabel: s.name,
        issueType: 'Stale Record',
        severity: age !== null && age > 45 ? 'High' : 'Medium',
        details:
          s.verificationStatus !== 'verified'
            ? `Unverified startup record (last checked ${s.lastVerifiedDate || 'never'})`
            : `Last verified ${age} days ago (${s.lastVerifiedDate})`,
        lastVerifiedDate: s.lastVerifiedDate,
      });
    }
  });

  // 2. Missing fields & Stale records on Investors
  params.investors.forEach((inv) => {
    const missing: string[] = [];
    if (!inv.investmentThesis?.trim()) missing.push('investmentThesis');
    if (!inv.contactPerson?.trim()) missing.push('contactPerson');
    if (!inv.ticketMinUsd || !inv.ticketMaxUsd) missing.push('ticketRange');
    if (!inv.preferredSectors || inv.preferredSectors.length === 0) missing.push('preferredSectors');

    if (missing.length > 0) {
      issues.push({
        id: `dq-miss-${inv.id}`,
        entityType: 'Investor',
        entityId: inv.id,
        entityLabel: inv.name,
        issueType: 'Missing Fields',
        severity: 'Medium',
        details: `Missing fields: ${missing.join(', ')}`,
        lastVerifiedDate: inv.lastVerifiedDate,
      });
    }

    const age = daysSince(inv.lastVerifiedDate || inv.updatedAt);
    if (inv.verificationStatus !== 'verified' || (age !== null && age > STALE_DAYS_THRESHOLD)) {
      issues.push({
        id: `dq-stale-${inv.id}`,
        entityType: 'Investor',
        entityId: inv.id,
        entityLabel: inv.name,
        issueType: 'Stale Record',
        severity: 'Medium',
        details:
          inv.verificationStatus !== 'verified'
            ? `Unverified investor profile (${inv.lastVerifiedDate || 'never'})`
            : `Last verified ${age} days ago (${inv.lastVerifiedDate})`,
        lastVerifiedDate: inv.lastVerifiedDate,
      });
    }
  });

  // 3. Duplicate Contacts (by normalized email or exact name)
  const seenByEmail = new Map<string, Contact>();
  params.contacts.forEach((c) => {
    const emailKey = c.email.trim().toLowerCase();
    if (!emailKey) return;
    const prev = seenByEmail.get(emailKey);
    if (prev) {
      issues.push({
        id: `dq-dup-${c.id}`,
        entityType: 'Contact',
        entityId: c.id,
        entityLabel: `${c.fullName} (${c.roleTitle})`,
        issueType: 'Duplicate Contact',
        severity: 'High',
        details: `Shares email ${c.email} with "${prev.fullName} (${prev.roleTitle})"`,
        lastVerifiedDate: c.lastVerifiedDate,
        duplicateTargetId: prev.id,
      });
    } else {
      seenByEmail.set(emailKey, c);
    }
  });

  // 4. Unverified or Stale Relationships
  params.relationships.forEach((rel) => {
    const age = daysSince(rel.lastInteractionDate || rel.updatedAt);
    if (rel.verificationStatus !== 'verified' || (age !== null && age > 45)) {
      issues.push({
        id: `dq-rel-${rel.id}`,
        entityType: 'Relationship',
        entityId: rel.id,
        entityLabel: `${rel.relationshipType} (${rel.sourceId} ↔ ${rel.targetId})`,
        issueType: 'Unverified Relationship',
        severity: rel.verificationStatus !== 'verified' ? 'High' : 'Medium',
        details:
          rel.verificationStatus !== 'verified'
            ? `Relationship unverified; owner ${rel.relationshipOwner || 'unassigned'}`
            : `No interaction logged in ${age} days (${rel.lastInteractionDate})`,
        lastVerifiedDate: rel.lastInteractionDate,
      });
    }
  });

  return issues;
}
