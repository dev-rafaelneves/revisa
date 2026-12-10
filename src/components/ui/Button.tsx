import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant =
  | 'primary'
  | 'emerald'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'ai';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'revisa-btn-sheen bg-action text-action-ink border border-line-strong/40 hover:bg-action-hover active:scale-[0.98] shadow-xs',
  emerald:
    'revisa-btn-sheen bg-brand text-white border border-emerald-400/20 hover:bg-brand-hover active:scale-[0.98] shadow-xs',
  secondary:
    'bg-surface-subtle text-ink border border-line hover:border-line-strong hover:bg-surface-elevated active:scale-[0.98]',
  ghost:
    'bg-transparent text-ink-secondary hover:text-ink hover:bg-surface-subtle active:scale-[0.98]',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98] shadow-xs',
  ai: 'revisa-btn-sheen bg-ai text-white hover:opacity-95 active:scale-[0.98] shadow-xs',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-xl gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-5 text-[15px] rounded-xl gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`group inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition-all duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${variantStyles[variant]} ${sizeStyles[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {leftIcon ? <span className="shrink-0">{leftIcon}</span> : null}
      <span>{children}</span>
      {rightIcon ? (
        <span className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
          {rightIcon}
        </span>
      ) : null}
    </button>
  );
}
