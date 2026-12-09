import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { ThemePreference } from '../../context/theme';

interface ThemeToggleProps {
  variant?: 'icon' | 'segmented';
  className?: string;
}

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { value: 'system', label: 'Sistema', icon: Monitor },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
];

export function ThemeToggle({
  variant = 'icon',
  className = '',
}: ThemeToggleProps) {
  const { preference, resolvedTheme, setPreference, toggleLightDark } =
    useTheme();

  if (variant === 'icon') {
    const isDark = resolvedTheme === 'dark';
    return (
      <button
        type="button"
        onClick={toggleLightDark}
        aria-label={
          isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'
        }
        title={isDark ? 'Mudar para Claro' : 'Mudar para Escuro'}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${className}`}
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-emerald-400" />
        ) : (
          <Moon className="h-4 w-4 text-ink-secondary" />
        )}
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Preferência de tema"
      className={`grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-subtle p-1 ${className}`}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setPreference(value)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${
              active
                ? 'bg-surface text-ink shadow-xs border border-line'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
