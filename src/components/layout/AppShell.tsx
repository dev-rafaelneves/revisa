import { useMemo } from 'react';
import { LogOut } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useVehicle } from '../../context/VehicleContext';
import {
  evaluateMaintenancePlan,
  projectCurrentOdometer,
} from '../../domain';
import { BrandLogo } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { NAV_TABS, getActiveTab } from './navigation';

export function AppShell() {
  const { pathname } = useLocation();
  const activeTab = getActiveTab(pathname);
  const { user, logout } = useAuth();
  const { activeVehicle, maintenanceItems, odometerReadings, settings } =
    useVehicle();

  const shellTelemetry = useMemo(() => {
    if (!activeVehicle) return null;
    const odometer = projectCurrentOdometer(activeVehicle, odometerReadings);
    const plan = evaluateMaintenancePlan(maintenanceItems, {
      projectedKm: odometer.projectedKm,
      alertLeadKm: settings.alertLeadKm,
      alertLeadDays: settings.alertLeadDays,
    });
    const attentionCount = plan.summary.overdue + plan.summary.upcoming;
    const healthTone = plan.summary.healthStatus;

    return {
      vehicleTitle:
        activeVehicle.nickname?.trim() ||
        `${activeVehicle.brand} ${activeVehicle.model}`,
      year: activeVehicle.year,
      plate: activeVehicle.plate,
      projectedKm: odometer.projectedKm,
      overdueCount: plan.summary.overdue,
      attentionCount,
      healthTone,
    };
  }, [
    activeVehicle,
    maintenanceItems,
    odometerReadings,
    settings.alertLeadDays,
    settings.alertLeadKm,
  ]);

  const statusDotClass =
    shellTelemetry?.healthTone === 'overdue'
      ? 'bg-rose-400'
      : shellTelemetry?.healthTone === 'upcoming'
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const statusShortLabel =
    shellTelemetry?.healthTone === 'overdue'
      ? 'ATRASO'
      : shellTelemetry?.healthTone === 'upcoming'
        ? 'ATENÇÃO'
        : 'EM DIA';

  const statusLabelClass =
    shellTelemetry?.healthTone === 'overdue'
      ? 'text-rose-300'
      : shellTelemetry?.healthTone === 'upcoming'
        ? 'text-amber-300'
        : 'text-emerald-300';

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col md:flex-row">
      {/* ==================================================================== */}
      {/* SIDEBAR COCKPIT OBSIDIANA — Desktop (>= 768px)                        */}
      {/* ==================================================================== */}
      <aside
        aria-label="Navegação principal"
        className="hidden md:flex md:w-68 lg:w-72 md:flex-col md:fixed md:inset-y-0 md:left-0 bg-[var(--cockpit-bg)] text-slate-100 border-r border-white/[0.08] z-30 overflow-hidden"
      >
        {/* Textura hairline + brilho esmeralda calibrado */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-65"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
        />

        {/* Marca */}
        <div className="relative z-10 flex items-center justify-between gap-3 px-5 h-16 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size={36} className="shadow-md" />
            <div className="min-w-0">
              <div className="font-display text-[17px] font-bold tracking-[-0.02em] text-white leading-none">
                Revisa
              </div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.15em] text-slate-500 mt-1 truncate">
                Garage OS // v1.0
              </div>
            </div>
          </div>
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.75)] shrink-0"
          />
        </div>

        {/* Mini-Telemetria do Veículo Ativo */}
        {shellTelemetry ? (
          <div className="relative z-10 px-3.5 pt-4">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.15em] text-slate-400">
                  Garagem ativa
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono-tech text-[9.5px] uppercase tracking-[0.12em] ${statusLabelClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`}
                  />
                  {statusShortLabel}
                </span>
              </div>

              <div className="font-display text-xs font-semibold text-white truncate">
                {shellTelemetry.vehicleTitle}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] font-mono-tech text-[10px] text-slate-400">
                <span>
                  ODO {shellTelemetry.projectedKm.toLocaleString('pt-BR')} km
                </span>
                <span>
                  {shellTelemetry.plate || shellTelemetry.year}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Links das 5 abas */}
        <nav className="relative z-10 flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-2.5 pb-1.5 font-mono-tech text-[9.5px] uppercase tracking-[0.16em] text-slate-500">
            Navegação
          </div>
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const showAlertBadge =
              tab.id === 'maintenance' &&
              (shellTelemetry?.attentionCount ?? 0) > 0;
            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                end={tab.path === '/'}
                className={({ isActive }) =>
                  `group relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${
                    isActive
                      ? 'bg-white/[0.08] text-white font-semibold border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] font-medium border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Barra lateral luminosa no item ativo */}
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full ${
                          tab.isAi ? 'bg-blue-400' : 'bg-emerald-400'
                        }`}
                      />
                    ) : null}

                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        aria-hidden="true"
                        className={`h-[18px] w-[18px] shrink-0 transition-transform duration-150 ${
                          isActive ? 'scale-105' : 'group-hover:scale-105'
                        } ${
                          isActive && tab.isAi
                            ? 'text-blue-400'
                            : isActive
                              ? 'text-emerald-400'
                              : 'text-slate-500 group-hover:text-slate-300'
                        }`}
                      />
                      <span className="truncate">{tab.label}</span>
                    </span>

                    <span className="flex items-center gap-1.5 shrink-0">
                      {showAlertBadge ? (
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 font-mono-tech text-[10px] font-semibold ${
                            (shellTelemetry?.overdueCount ?? 0) > 0
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                          }`}
                        >
                          {shellTelemetry?.attentionCount}
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`font-mono-tech text-[10px] tracking-[0.12em] ${
                            isActive ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {tab.code}
                        </span>
                      )}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Rodapé da barra lateral: Tema + Conta/Logout */}
        <div className="relative z-10 p-3.5 border-t border-white/[0.08] space-y-3 bg-black/20">
          <div className="space-y-1.5">
            <span className="px-1 font-mono-tech text-[9.5px] font-medium uppercase tracking-[0.16em] text-slate-500">
              Aparência
            </span>
            <ThemeToggle variant="segmented" surface="cockpit" />
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-100 truncate">
                  {user.email ?? 'Conta privada'}
                </div>
                <div className="font-mono-tech text-[9.5px] uppercase tracking-[0.12em] text-slate-500 mt-0.5">
                  Cofre privado
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between px-1 font-mono-tech text-[10px] text-slate-500">
              <span>PWA • SPARK</span>
              <span>v1.0.0</span>
            </div>
          )}
        </div>
      </aside>

      {/* ==================================================================== */}
      {/* CABEÇALHO SUPERIOR — Mobile (< 768px)                                 */}
      {/* ==================================================================== */}
      <header className="md:hidden sticky top-0 z-30 revisa-glass border-b border-line">
        <div className="flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={30} />
            <div className="min-w-0">
              <div className="font-display text-[15px] font-bold tracking-tight text-ink leading-tight truncate">
                {activeTab.label}
              </div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted leading-tight truncate mt-0.5">
                {shellTelemetry
                  ? shellTelemetry.vehicleTitle
                  : 'Revisa • Garage OS'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {shellTelemetry ? (
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${statusDotClass}`}
                title={statusShortLabel}
              />
            ) : null}
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* ÁREA DE CONTEÚDO PRINCIPAL                                            */}
      {/* ==================================================================== */}
      <main
        id="main-content"
        className="relative flex-1 md:pl-68 lg:pl-72 min-w-0"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 md:left-68 lg:left-72 revisa-canvas-grid opacity-30 [mask-image:radial-gradient(ellipse_at_top,black_10%,transparent_75%)]"
        />
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 pt-5 pb-28 md:py-8">
          <Outlet />
        </div>
      </main>

      {/* ==================================================================== */}
      {/* DOCK FLUTUANTE EM VIDRO/TITÂNIO — Mobile (< 768px)                    */}
      {/* ==================================================================== */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 px-3 pb-safe pointer-events-none">
        <nav
          aria-label="Navegação inferior"
          className="pointer-events-auto mb-2.5 mx-auto max-w-md rounded-2xl border border-line-strong/75 revisa-glass shadow-[0_14px_34px_-12px_rgba(13,16,21,0.28)] dark:shadow-[0_18px_44px_-12px_rgba(0,0,0,0.8)] px-1.5 py-1"
        >
          <div className="grid grid-cols-5 h-14">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const showMobileAlertDot =
                tab.id === 'maintenance' &&
                (shellTelemetry?.attentionCount ?? 0) > 0;
              return (
                <NavLink
                  key={tab.id}
                  to={tab.path}
                  end={tab.path === '/'}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-brand ${
                      isActive
                        ? tab.isAi
                          ? 'bg-ai-soft text-ai-soft-text font-semibold'
                          : 'bg-brand-soft text-brand-soft-text font-semibold'
                        : 'text-ink-muted hover:text-ink-secondary font-medium'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className={`absolute top-0.5 h-[2px] w-6 rounded-full ${
                            tab.isAi ? 'bg-ai' : 'bg-brand'
                          }`}
                        />
                      ) : null}
                      <span className="relative">
                        <Icon
                          aria-hidden="true"
                          className={`h-[19px] w-[19px] transition-transform duration-150 ${
                            isActive ? 'scale-105' : ''
                          }`}
                          strokeWidth={isActive ? 2.25 : 1.85}
                        />
                        {showMobileAlertDot ? (
                          <span
                            aria-hidden="true"
                            className={`absolute -top-0.5 -right-1 h-2 w-2 rounded-full ring-2 ring-[var(--bg-surface)] ${
                              (shellTelemetry?.overdueCount ?? 0) > 0
                                ? 'bg-rose-500'
                                : 'bg-amber-500'
                            }`}
                          />
                        ) : null}
                      </span>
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
    </div>
  );
}
