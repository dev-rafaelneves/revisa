import type { ReactNode } from 'react';
import type { MaintenanceStatusTone } from './StatusBadge';

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  tone?: MaintenanceStatusTone;
  icon?: ReactNode;
}

const valueColor: Record<MaintenanceStatusTone | 'default', string> = {
  default: 'text-ink',
  ok: 'text-[var(--status-ok-text)]',
  upcoming: 'text-[var(--status-upcoming-text)]',
  overdue: 'text-[var(--status-overdue-text)]',
  info: 'text-brand',
};

export function StatTile({ label, value, hint, tone, icon }: StatTileProps) {
  return (
    <div className="revisa-card rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
          {label}
        </span>
        {icon ? <span className="text-ink-muted">{icon}</span> : null}
      </div>
      <div
        className={`font-display text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${valueColor[tone ?? 'default']}`}
      >
        {value}
      </div>
      {hint ? (
        <span className="text-[11px] text-ink-secondary leading-tight">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
