import { LogOut } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { NAV_TABS, getActiveTab } from './navigation';

export function AppShell() {
  const { pathname } = useLocation();
  const activeTab = getActiveTab(pathname);
  const { user, logout } = useAuth();

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col md:flex-row">
      {/* Navegação lateral compacta — Desktop (>= 768px) */}
      <aside
        aria-label="Navegação principal"
        className="hidden md:flex md:w-64 lg:w-68 md:flex-col md:fixed md:inset-y-0 md:left-0 border-r border-line bg-surface z-30"
      >
        {/* Marca */}
        <div className="flex items-center gap-3 px-5 h-16 border-b border-line">
          <BrandLogo size={36} />
          <div className="min-w-0">
            <div className="text-[17px] font-bold tracking-tight text-ink leading-none">
              Revisa
            </div>
            <div className="text-[11px] font-medium text-ink-secondary mt-1 truncate">
              Mecânico de Bolso
            </div>
          </div>
        </div>

        {/* Links das 5 abas */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                end={tab.path === '/'}
                className={({ isActive }) => {
                  const activeClasses = tab.isAi
                    ? 'bg-ai-soft text-ai-soft-text font-semibold'
                    : 'bg-brand-soft text-brand-soft-text font-semibold';
                  const inactiveClasses =
                    'text-ink-secondary hover:text-ink hover:bg-surface-subtle font-medium';
                  return `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${
                    isActive ? activeClasses : inactiveClasses
                  }`;
                }}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-[19px] w-[19px] shrink-0 transition-transform duration-150 ${
                        isActive ? 'scale-105' : 'group-hover:scale-105'
                      } ${
                        isActive && tab.isAi
                          ? 'text-ai'
                          : isActive
                            ? 'text-brand'
                            : 'text-ink-muted group-hover:text-ink-secondary'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Rodapé da barra lateral: Tema + Conta/Logout */}
        <div className="p-3.5 border-t border-line space-y-3">
          <div className="space-y-1.5">
            <span className="px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Aparência
            </span>
            <ThemeToggle variant="segmented" />
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-2.5 py-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-ink truncate">
                  {user.email ?? 'Conta privada'}
                </div>
                <div className="text-[10px] text-ink-muted">
                  Acesso privado • v1.0.0
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:text-[var(--status-overdue-text)] hover:bg-[var(--status-overdue-bg)] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between px-1 text-[11px] text-ink-muted">
              <span>PWA • Spark</span>
              <span className="tabular-nums font-medium">v1.0.0</span>
            </div>
          )}
        </div>
      </aside>

      {/* Cabeçalho superior — Mobile (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 revisa-glass border-b border-line">
        <div className="flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={30} />
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight text-ink leading-tight truncate">
                {activeTab.label}
              </div>
              <div className="text-[11px] text-ink-secondary leading-tight truncate">
                Revisa • Mecânico de Bolso
              </div>
            </div>
          </div>
          <ThemeToggle variant="icon" />
        </div>
      </header>

      {/* Área de conteúdo principal */}
      <main id="main-content" className="flex-1 md:pl-64 lg:pl-68 min-w-0">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:py-8">
          <Outlet />
        </div>
      </main>

      {/* Barra de 5 abas inferiores — Mobile (< 768px) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 revisa-glass border-t border-line pb-safe"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                end={tab.path === '/'}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10.5px] transition-colors focus-visible:outline-2 focus-visible:outline-brand ${
                    isActive
                      ? tab.isAi
                        ? 'text-ai font-semibold'
                        : 'text-brand font-semibold'
                      : 'text-ink-muted hover:text-ink-secondary font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className={`absolute top-0.5 h-0.5 w-7 rounded-full ${
                          tab.isAi ? 'bg-ai' : 'bg-brand'
                        }`}
                      />
                    ) : null}
                    <Icon
                      className={`h-5 w-5 transition-transform duration-150 ${
                        isActive ? 'scale-105' : ''
                      }`}
                      strokeWidth={isActive ? 2.25 : 1.85}
                    />
                    <span className="truncate max-w-full leading-none">
                      {tab.shortLabel}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
