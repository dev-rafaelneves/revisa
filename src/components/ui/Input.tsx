import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  hint?: string;
  error?: string | null;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    id,
    leftIcon,
    rightSlot,
    hint,
    error,
    className = '',
    ...props
  },
  ref,
) {
  const hasLeft = Boolean(leftIcon);
  const hasRight = Boolean(rightSlot);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-[11px] font-mono-tech font-medium uppercase tracking-[0.12em] text-ink-secondary"
        >
          {label}
        </label>
        {hint ? (
          <span className="text-[11px] text-ink-muted">{hint}</span>
        ) : null}
      </div>

      <div className="relative group">
        {leftIcon ? (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-all duration-200 group-focus-within:scale-110 ${
              error
                ? 'text-[var(--status-overdue-text)]'
                : 'text-ink-muted group-focus-within:text-brand'
            }`}
          >
            {leftIcon}
          </span>
        ) : null}

        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          className={`w-full h-12 rounded-xl border bg-surface-subtle/80 text-sm text-ink placeholder:text-ink-muted/80 transition-all duration-200 focus:outline-none focus:bg-surface focus:border-brand focus:ring-2 focus:ring-brand/15 ${
            error
              ? 'border-[var(--status-overdue-border)] focus:border-[var(--status-overdue-dot)] focus:ring-rose-500/15'
              : 'border-line hover:border-line-strong'
          } ${hasLeft ? 'pl-10' : 'pl-3.5'} ${hasRight ? 'pr-11' : 'pr-3.5'} ${className}`}
          {...props}
        />

        {/* Feixe de foco de precisão na base do campo */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full origin-center scale-x-0 opacity-0 transition-all duration-300 ease-out group-focus-within:scale-x-100 group-focus-within:opacity-100 ${
            error ? 'bg-[var(--status-overdue-dot)]' : 'bg-brand'
          }`}
        />

        {rightSlot ? (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">
            {rightSlot}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="text-xs font-medium text-[var(--status-overdue-text)] revisa-alert-reveal">
          {error}
        </p>
      ) : null}
    </div>
  );
});
