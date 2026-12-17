import React from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  context: string;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({ label, value, context, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left w-full bg-[#111726] border border-slate-800/90 rounded-xl p-4 transition-colors ${
        onClick ? 'hover:border-slate-700 hover:bg-[#141B2D] cursor-pointer' : ''
      }`}
    >
      <div className="text-xs font-medium text-slate-400 truncate">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-50 font-mono tabular-nums">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-400 truncate">{context}</div>
    </Tag>
  );
};
