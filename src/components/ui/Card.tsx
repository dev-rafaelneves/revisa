import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padded?: boolean;
  elevated?: boolean;
}

export function Card({
  children,
  padded = true,
  elevated = false,
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      className={`${elevated ? 'revisa-card-elevated' : 'revisa-card'} rounded-2xl ${padded ? 'p-4 sm:p-5' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function CardHeader({
  title,
  subtitle,
  eyebrow,
  action,
  icon,
}: CardHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {icon ? <div className="shrink-0">{icon}</div> : null}
        <div className="min-w-0">
          {eyebrow ? (
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-0.5">
              {eyebrow}
            </div>
          ) : null}
          <h3 className="font-display text-[15px] font-semibold tracking-tight text-ink truncate">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-xs text-ink-secondary mt-0.5 leading-snug">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
