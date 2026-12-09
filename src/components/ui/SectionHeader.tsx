import type { ReactNode } from 'react';

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        {eyebrow ? (
          <p className="inline-flex items-center gap-2 font-mono-tech text-[10.5px] font-medium uppercase tracking-[0.16em] text-brand">
            <span aria-hidden="true" className="h-px w-4 bg-brand/70" />
            <span>{eyebrow}</span>
          </p>
        ) : null}
        <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-ink leading-tight">
          {title}
        </h1>
        {subtitle ? (
          <p className="text-sm text-ink-secondary leading-relaxed">
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
