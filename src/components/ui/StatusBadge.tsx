export type MaintenanceStatusTone = 'ok' | 'upcoming' | 'overdue' | 'info';

interface StatusBadgeProps {
  tone: MaintenanceStatusTone;
  label?: string;
  showDot?: boolean;
  className?: string;
}

const defaultLabels: Record<MaintenanceStatusTone, string> = {
  ok: 'Em dia',
  upcoming: 'Próximo',
  overdue: 'Atrasado',
  info: 'Informativo',
};

const toneStyles: Record<MaintenanceStatusTone, string> = {
  ok: 'bg-[var(--status-ok-bg)] text-[var(--status-ok-text)] border-[var(--status-ok-border)]',
  upcoming:
    'bg-[var(--status-upcoming-bg)] text-[var(--status-upcoming-text)] border-[var(--status-upcoming-border)]',
  overdue:
    'bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)] border-[var(--status-overdue-border)]',
  info: 'bg-brand-soft text-brand-soft-text border-line',
};

const dotColors: Record<MaintenanceStatusTone, string> = {
  ok: 'bg-[var(--status-ok-dot)]',
  upcoming: 'bg-[var(--status-upcoming-dot)]',
  overdue: 'bg-[var(--status-overdue-dot)]',
  info: 'bg-brand',
};

export function StatusBadge({
  tone,
  label,
  showDot = true,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] ${toneStyles[tone]} ${className}`}
    >
      {showDot ? (
        <span
          className={`h-1.5 w-1.5 rounded-full ${dotColors[tone]}`}
          aria-hidden="true"
        />
      ) : null}
      <span>{label ?? defaultLabels[tone]}</span>
    </span>
  );
}
