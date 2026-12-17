import { FollowUpActivity, Introduction, Investor, Startup } from '../types/domain';

export type FollowUpAlertType =
  | 'Overdue Follow-up'
  | 'Unanswered Introduction'
  | 'Upcoming Meeting'
  | 'Stale Opportunity';

export interface FollowUpAutomationAlert {
  id: string;
  introductionId: string;
  startupId: string;
  investorId: string;
  startupName: string;
  investorName: string;
  alertType: FollowUpAlertType;
  severity: 'High' | 'Medium' | 'Low';
  ownerName: string;
  dueOrLastDate: string;
  daysDelta: number;
  summary: string;
  suggestedSubject: string;
  suggestedAction: string;
}

const REFERENCE_TODAY_STR = '2026-11-15';

function diffDays(laterIsoOrDate: string, earlierIsoOrDate: string): number {
  const a = new Date(laterIsoOrDate.slice(0, 10)).getTime();
  const b = new Date(earlierIsoOrDate.slice(0, 10)).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((a - b) / 86_400_000);
}

export function scanFollowUpAlerts(params: {
  introductions: Introduction[];
  followUps: FollowUpActivity[];
  startups: Startup[];
  investors: Investor[];
  todayStr?: string;
}): FollowUpAutomationAlert[] {
  const {
    introductions,
    followUps,
    startups,
    investors,
    todayStr = REFERENCE_TODAY_STR,
  } = params;

  const alerts: FollowUpAutomationAlert[] = [];

  introductions.forEach((intro) => {
    if (intro.stage === 'Closed / Passed') return;
    const startup = startups.find((s) => s.id === intro.startupId);
    const investor = investors.find((i) => i.id === intro.investorId);
    const startupName = startup?.name ?? intro.startupId;
    const investorName = investor?.name ?? intro.investorId;
    const ownerName = intro.assignedOwner || intro.updatedBy;

    const introActivities = followUps
      .filter((f) => f.introductionId === intro.id)
      .sort((a, b) => b.activityDate.localeCompare(a.activityDate));
    const lastActivityDate = introActivities[0]?.activityDate ?? intro.sentAt?.slice(0, 10) ?? intro.updatedAt.slice(0, 10);

    // 1. Overdue Follow-up
    if (intro.nextFollowUpDate && intro.nextFollowUpDate < todayStr) {
      const overdueDays = diffDays(todayStr, intro.nextFollowUpDate);
      alerts.push({
        id: `fup-alt-over-${intro.id}`,
        introductionId: intro.id,
        startupId: intro.startupId,
        investorId: intro.investorId,
        startupName,
        investorName,
        alertType: 'Overdue Follow-up',
        severity: overdueDays >= 4 ? 'High' : 'Medium',
        ownerName,
        dueOrLastDate: intro.nextFollowUpDate,
        daysDelta: overdueDays,
        summary: `Follow-up scheduled for ${intro.nextFollowUpDate} is ${overdueDays} day(s) overdue (${intro.stage}).`,
        suggestedSubject: `Follow-up: ${startupName} <> ${investorName}`,
        suggestedAction: 'Review and send a polite check-in email or update the next follow-up date.',
      });
    }

    // 2. Unanswered Introduction (Sent > 4 days ago without logged activity after sentAt)
    if (intro.stage === 'Introduction sent' && intro.sentAt) {
      const daysSinceSent = diffDays(todayStr, intro.sentAt);
      const hasResponseAfterSent = introActivities.some(
        (a) => a.activityDate >= intro.sentAt!.slice(0, 10)
      );
      if (daysSinceSent >= 4 && !hasResponseAfterSent) {
        alerts.push({
          id: `fup-alt-unans-${intro.id}`,
          introductionId: intro.id,
          startupId: intro.startupId,
          investorId: intro.investorId,
          startupName,
          investorName,
          alertType: 'Unanswered Introduction',
          severity: daysSinceSent >= 7 ? 'High' : 'Medium',
          ownerName,
          dueOrLastDate: intro.sentAt.slice(0, 10),
          daysDelta: daysSinceSent,
          summary: `Introduction sent ${daysSinceSent} days ago (${intro.sentAt.slice(0, 10)}) with no investor reply or call logged yet.`,
          suggestedSubject: `Re: ${intro.draftSubject}`,
          suggestedAction: 'Generate a concise double-opt-in nudge email for human approval.',
        });
      }
    }

    // 3. Upcoming Meeting (Investor meeting within next 5 days)
    const meetingRef = intro.meetingDate || (intro.stage === 'Investor meeting' ? intro.nextFollowUpDate : undefined);
    if (meetingRef && meetingRef >= todayStr) {
      const daysUntil = diffDays(meetingRef, todayStr);
      if (daysUntil <= 5) {
        alerts.push({
          id: `fup-alt-mtg-${intro.id}`,
          introductionId: intro.id,
          startupId: intro.startupId,
          investorId: intro.investorId,
          startupName,
          investorName,
          alertType: 'Upcoming Meeting',
          severity: daysUntil <= 2 ? 'High' : 'Low',
          ownerName,
          dueOrLastDate: meetingRef,
          daysDelta: daysUntil,
          summary: `Investor meeting scheduled in ${daysUntil} day(s) on ${meetingRef}. Confirm pre-read deck & agenda.`,
          suggestedSubject: `Pre-read & Agenda: ${startupName} <> ${investorName} (${meetingRef})`,
          suggestedAction: 'Send pre-meeting confirmation and verified data room link after human review.',
        });
      }
    }

    // 4. Stale Opportunity (Active diligence / decision / meeting > 7 days without activity)
    if (['Investor meeting', 'Due diligence', 'Investment decision'].includes(intro.stage)) {
      const idleDays = diffDays(todayStr, lastActivityDate);
      if (idleDays >= 7) {
        alerts.push({
          id: `fup-alt-stale-${intro.id}`,
          introductionId: intro.id,
          startupId: intro.startupId,
          investorId: intro.investorId,
          startupName,
          investorName,
          alertType: 'Stale Opportunity',
          severity: idleDays >= 12 ? 'High' : 'Medium',
          ownerName,
          dueOrLastDate: lastActivityDate,
          daysDelta: idleDays,
          summary: `${intro.stage} has had no logged touchpoint for ${idleDays} days (last activity ${lastActivityDate}).`,
          suggestedSubject: `Diligence Check-in: ${startupName} (${intro.stage})`,
          suggestedAction: 'Request IC timeline update or record investor feedback / pass outcome.',
        });
      }
    }
  });

  return alerts.sort((a, b) => {
    const sevRank = { High: 0, Medium: 1, Low: 2 };
    return sevRank[a.severity] - sevRank[b.severity];
  });
}
