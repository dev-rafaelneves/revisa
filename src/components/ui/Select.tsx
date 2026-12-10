import {
  forwardRef,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  id: string;
  rightHeaderSlot?: ReactNode;
  hint?: string;
  error?: string | null;
  loading?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      label,
      id,
      rightHeaderSlot,
      hint,
      error,
      loading = false,
      className = '',
      children,
      ...props
    },
    ref,
  ) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <label
              htmlFor={id}
              className="block text-[11px] font-mono-tech font-medium uppercase tracking-[0.12em] text-ink-secondary"
            >
              {label}
            </label>
            {loading ? (
              <Loader2
                aria-hidden="true"
                className="h-3 w-3 animate-spin text-brand shrink-0"
              />
            ) : null}
          </div>
          {rightHeaderSlot ? (
            <div className="shrink-0">{rightHeaderSlot}</div>
          ) : hint ? (
            <span className="text-[11px] text-ink-muted">{hint}</span>
          ) : null}
        </div>

        <div className="relative group">
          <select
            ref={ref}
            id={id}
            aria-invalid={error ? true : undefined}
            className={`w-full h-12 appearance-none rounded-xl border bg-surface-subtle/80 pl-3.5 pr-10 text-sm text-ink transition-all duration-200 focus:outline-none focus:bg-surface focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:opacity-55 disabled:cursor-not-allowed ${
              error
                ? 'border-[var(--status-overdue-border)] focus:border-[var(--status-overdue-dot)] focus:ring-rose-500/15'
                : 'border-line hover:border-line-strong'
            } ${className}`}
            {...props}
          >
            {children}
          </select>

          {/* Feixe de foco de precisão consistente com Input */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full origin-center scale-x-0 opacity-0 transition-all duration-300 ease-out group-focus-within:scale-x-100 group-focus-within:opacity-100 ${
              error ? 'bg-[var(--status-overdue-dot)]' : 'bg-brand'
            }`}
          />

          {loading ? (
            <Loader2
              aria-hidden="true"
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-brand"
            />
          ) : (
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted transition-all duration-200 group-focus-within:text-brand group-focus-within:translate-y-[-40%]"
            />
          )}
        </div>

        {error ? (
          <p className="text-xs font-medium text-[var(--status-overdue-text)] revisa-alert-reveal">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
