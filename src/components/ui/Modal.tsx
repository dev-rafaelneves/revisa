import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const dialogNode = (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[3px] revisa-backdrop-in"
      />

      {/* Dialog panel */}
      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-line-strong/80 bg-surface shadow-[0_28px_72px_-20px_rgba(0,0,0,0.65)] overflow-hidden revisa-modal-panel`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-line shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-base sm:text-lg font-bold tracking-[-0.02em] text-ink"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="font-mono-tech text-[11px] text-ink-secondary mt-0.5 leading-snug">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle/70 text-ink-muted hover:text-ink hover:border-line-strong active:scale-90 transition-all duration-150 cursor-pointer"
          >
            <X className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-line bg-surface-subtle/50 shrink-0">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(dialogNode, document.body);
  }

  return dialogNode;
}
