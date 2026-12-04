import React from 'react';
import { ChevronRight } from 'lucide-react';

interface PageHeaderProps {
  section: string;
  title: string;
  description: string;
  badge?: string;
  badgeVariant?: 'emerald' | 'cyan' | 'amber' | 'indigo' | 'rose';
  actions?: React.ReactNode;
}

const BADGE_CLASSES: Record<NonNullable<PageHeaderProps['badgeVariant']>, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30',
  cyan: 'bg-cyan-500/12 text-cyan-400 border-cyan-500/30',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
  indigo: 'bg-indigo-500/12 text-indigo-400 border-indigo-500/30',
  rose: 'bg-rose-500/12 text-rose-400 border-rose-500/30',
};

export const PageHeader: React.FC<PageHeaderProps> = ({
  section,
  title,
  description,
  badge,
  badgeVariant = 'emerald',
  actions,
}) => {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[var(--qm-border)]">
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium qm-text-muted">
          <span>QuantMind AI</span>
          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          <span className="text-emerald-400 font-semibold">{section}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight qm-text leading-tight">
            {title}
          </h1>
          {badge && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide border ${BADGE_CLASSES[badgeVariant]}`}
            >
              {badge}
            </span>
          )}
        </div>
        <p className="text-sm qm-text-muted max-w-2xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: React.ReactNode;
  trend?: {
    text: string;
    positive?: boolean;
    neutral?: boolean;
  };
  highlight?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon,
  trend,
  highlight = false,
}) => {
  return (
    <div
      className={`p-5 rounded-2xl qm-surface transition-all duration-200 hover:border-[var(--qm-border-strong)] ${
        highlight ? 'ring-1 ring-emerald-500/25' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider qm-text-muted">
          {label}
        </span>
        {icon && (
          <div className="w-8 h-8 rounded-xl qm-elevated flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
      </div>

      <div className="text-2xl sm:text-[26px] font-bold qm-text font-mono tabular-nums tracking-tight">
        {value}
      </div>

      {(trend || subtext) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {trend && (
            <span
              className={`font-semibold font-mono tabular-nums px-2 py-0.5 rounded-md ${
                trend.neutral
                  ? 'bg-slate-500/15 qm-text-secondary'
                  : trend.positive
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {trend.text}
            </span>
          )}
          {subtext && <span className="qm-text-muted text-xs leading-snug">{subtext}</span>}
        </div>
      )}
    </div>
  );
};

interface SectionCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  subtitle,
  icon,
  actions,
  children,
  className = '',
}) => {
  return (
    <section className={`rounded-2xl qm-surface overflow-hidden ${className}`}>
      <div className="px-5 py-4 border-b border-[var(--qm-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          {icon && <div className="mt-0.5 sm:mt-0 shrink-0">{icon}</div>}
          <div>
            <h2 className="text-sm sm:text-base font-bold qm-text leading-snug">{title}</h2>
            {subtitle && <p className="text-xs qm-text-muted mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
};
