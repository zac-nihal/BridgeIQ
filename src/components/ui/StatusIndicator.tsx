import React from 'react';
import { CheckCircle2, Sparkles, AlertTriangle, Clock, XCircle } from 'lucide-react';
import { VerificationStatus } from '../../types/domain';

export const VerificationLabel: React.FC<{ status: VerificationStatus }> = ({ status }) => {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Verified</span>
      </span>
    );
  }
  if (status === 'ai_suggested') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 whitespace-nowrap">
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>AI-Suggested</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Unverified</span>
    </span>
  );
};

export const SemanticStatusText: React.FC<{
  tone: 'nominal' | 'warning' | 'critical' | 'accent' | 'neutral';
  label: string;
}> = ({ tone, label }) => {
  const styles: Record<typeof tone, { text: string; icon: React.ReactNode }> = {
    nominal: {
      text: 'text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    },
    warning: {
      text: 'text-amber-400',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
    },
    critical: {
      text: 'text-rose-400',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
    },
    accent: {
      text: 'text-blue-400',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
    neutral: {
      text: 'text-slate-400',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
  };

  const current = styles[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${current.text}`}>
      {current.icon}
      <span>{label}</span>
    </span>
  );
};
