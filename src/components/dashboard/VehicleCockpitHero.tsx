import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import {
  Fuel,
  Gauge,
  Pencil,
  Receipt,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MaintenancePlanSummary } from '../../domain/maintenanceEngine';
import type { OdometerProjection } from '../../domain/odometerEngine';
import type { Vehicle } from '../../domain/types';
import { formatDatePtBr } from '../expenses/expenseMeta';

interface VehicleCockpitHeroProps {
  vehicle: Vehicle | null;
  odometer: OdometerProjection | null;
  summary: MaintenancePlanSummary;
  onOpenOdometer: () => void;
  onQuickFuel: () => void;
  onQuickExpense: () => void;
  onQuickMaintenance: () => void;
}

const DIAL_TICKS = Array.from({ length: 25 }, (_, index) => {
  const angleDeg = -210 + (index / 24) * 240;
  const angleRad = (angleDeg * Math.PI) / 180;
  const isMajor = index % 4 === 0;
  const outerR = 54;
  const innerR = isMajor ? 45 : 49;
  return {
    index,
    isMajor,
    x1: 64 + Math.cos(angleRad) * innerR,
    y1: 64 + Math.sin(angleRad) * innerR,
    x2: 64 + Math.cos(angleRad) * outerR,
    y2: 64 + Math.sin(angleRad) * outerR,
  };
});

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function VehicleCockpitHero({
  vehicle,
  odometer,
  summary,
  onOpenOdometer,
  onQuickFuel,
  onQuickExpense,
  onQuickMaintenance,
}: VehicleCockpitHeroProps) {
  const uid = useId().replace(/:/g, '');
  const arcGradientId = `hero-health-arc-${uid}`;

  const healthScore =
    summary.total === 0
      ? 100
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((summary.ok + summary.upcoming * 0.5) / summary.total) * 100,
            ),
          ),
        );

  const [displayScore, setDisplayScore] = useState<number>(() =>
    prefersReducedMotion() ? healthScore : 0,
  );
  const prevScoreRef = useRef<number>(prefersReducedMotion() ? healthScore : 0);
  const heroRef = useRef<HTMLElement | null>(null);

  const [odometerFlash, setOdometerFlash] = useState(false);
  const prevRealKmRef = useRef<number | null>(odometer?.realKm ?? null);

  useEffect(() => {
    const startVal = prevScoreRef.current;
    prevScoreRef.current = healthScore;

    if (prefersReducedMotion() || startVal === healthScore) {
      setDisplayScore(healthScore);
      return;
    }

    let rafId = 0;
    const delayMs = startVal === 0 ? 100 : 0;
    const durationMs = startVal === 0 ? 1020 : 520;
    const startTime = performance.now() + delayMs;

    const tick = (now: number) => {
      if (now < startTime) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplayScore(Math.round(startVal + (healthScore - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [healthScore]);

  useEffect(() => {
    const nextRealKm = odometer?.realKm ?? null;
    if (
      prevRealKmRef.current !== null &&
      nextRealKm !== null &&
      prevRealKmRef.current !== nextRealKm
    ) {
      setOdometerFlash(true);
    }
    prevRealKmRef.current = nextRealKm;
  }, [odometer?.realKm]);

  function handleHeroMouseMove(event: MouseEvent<HTMLElement>) {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  const arcRadius = 40;
  const fullCircumference = 2 * Math.PI * arcRadius;
  const visibleArcLength = fullCircumference * (240 / 360);
  const filledArcLength = visibleArcLength * (healthScore / 100);
  const arcOffset = Math.max(0, visibleArcLength - filledArcLength);
  const activeTickThreshold = Math.round((healthScore / 100) * 24);
  const isOverdue = summary.healthStatus === 'overdue';

  const tonePalette =
    summary.healthStatus === 'overdue'
      ? {
          accentHex: '#FB7185',
          ringStroke: 'rgba(251, 113, 133, 0.4)',
          glowCss:
            'radial-gradient(500px circle at 12% 18%, rgba(244, 63, 94, 0.16), transparent 58%), radial-gradient(420px circle at 88% 82%, rgba(148, 163, 184, 0.08), transparent 62%)',
          label: 'ATRASO',
          labelTextClass: 'text-rose-300',
        }
      : summary.healthStatus === 'upcoming'
        ? {
            accentHex: '#FBBF24',
            ringStroke: 'rgba(251, 191, 36, 0.35)',
            glowCss:
              'radial-gradient(500px circle at 12% 18%, rgba(245, 158, 11, 0.16), transparent 58%), radial-gradient(420px circle at 88% 82%, rgba(148, 163, 184, 0.08), transparent 62%)',
            label: 'ATENÇÃO',
            labelTextClass: 'text-amber-300',
          }
        : {
            accentHex: '#10B981',
            ringStroke: 'rgba(244, 246, 248, 0.08)',
            glowCss:
              'radial-gradient(500px circle at 12% 18%, rgba(16, 185, 129, 0.16), transparent 58%), radial-gradient(420px circle at 88% 82%, rgba(148, 163, 184, 0.08), transparent 62%)',
            label: 'SAÚDE OK',
            labelTextClass: 'text-emerald-300',
          };

  return (
    <section
      ref={heroRef}
      onMouseMove={handleHeroMouseMove}
      aria-label="Painel do veículo ativo"
      data-health-status={summary.healthStatus}
      data-health-score={healthScore}
      className="revisa-spotlight-card relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--cockpit-bg)] text-slate-100 p-5 sm:p-6 shadow-[0_24px_56px_-22px_rgba(9,11,14,0.55)] dark:shadow-[0_26px_64px_-22px_rgba(0,0,0,0.85)] revisa-enter"
    >
      {/* Textura hairline + brilho dinâmico conforme saúde do carro */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ background: tonePalette.glowCss }}
      />

      {/* Linha principal: Mostrador + Identidade do Carro + Módulo de Odômetro */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          {/* Mostrador SVG Real de Saúde Preventiva com Ignição */}
          <div className="relative flex items-center justify-center shrink-0 w-[108px] h-[108px] sm:w-[120px] sm:h-[120px]">
            <svg
              viewBox="0 0 128 128"
              className="w-full h-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={arcGradientId}
                  x1="14"
                  y1="96"
                  x2="114"
                  y2="32"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
                  <stop offset="55%" stopColor="#F8FAFC" stopOpacity="0.92" />
                  <stop offset="100%" stopColor={tonePalette.accentHex} />
                </linearGradient>
              </defs>

              {/* Trilha de fundo */}
              <circle
                cx="64"
                cy="64"
                r={arcRadius}
                fill="none"
                stroke="rgba(244,246,248,0.09)"
                strokeWidth="5"
                strokeDasharray={`${visibleArcLength} ${fullCircumference}`}
                strokeLinecap="round"
                transform="rotate(150 64 64)"
              />

              {/* Arco ativo calibrado com sweep real 0 -> healthScore */}
              <circle
                cx="64"
                cy="64"
                r={arcRadius}
                fill="none"
                stroke={`url(#${arcGradientId})`}
                strokeWidth="5"
                strokeDasharray={`${visibleArcLength} ${fullCircumference}`}
                strokeDashoffset={arcOffset}
                strokeLinecap="round"
                transform="rotate(150 64 64)"
                style={
                  {
                    '--hero-arc-full': visibleArcLength,
                    '--hero-arc-offset': arcOffset,
                  } as CSSProperties
                }
                className="revisa-hero-arc-sweep transition-[stroke-dashoffset] duration-700 ease-out"
              />

              {/* Marcações radiais com ignição em cascata */}
              {DIAL_TICKS.map((tick) => {
                const isLit = tick.index <= activeTickThreshold;
                return (
                  <line
                    key={tick.index}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke={
                      isLit
                        ? tick.index >= Math.max(0, activeTickThreshold - 3)
                          ? tonePalette.accentHex
                          : 'rgba(248,250,252,0.52)'
                        : 'rgba(148,163,184,0.2)'
                    }
                    strokeWidth={tick.isMajor ? 1.5 : 0.9}
                    strokeLinecap="round"
                    style={
                      {
                        '--tick-index': tick.index,
                        '--tick-opacity': isLit ? 1 : 0.45,
                      } as CSSProperties
                    }
                    className="revisa-tick-ignite transition-colors duration-300"
                  />
                );
              })}

              {/* Anel interno com pulso discreto quando há atraso */}
              <circle
                cx="64"
                cy="64"
                r="29"
                fill={
                  isOverdue ? 'rgba(244,63,94,0.05)' : 'rgba(255,255,255,0.02)'
                }
                stroke={tonePalette.ringStroke}
                strokeWidth={isOverdue ? 1.25 : 1}
                className={isOverdue ? 'revisa-ignition-pulse' : ''}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pt-0.5">
              <span className="font-mono-tech text-lg sm:text-xl font-semibold text-white leading-none tabular-nums">
                {displayScore}%
              </span>
              <span
                className={`font-mono-tech text-[8.5px] uppercase tracking-[0.14em] mt-1 ${tonePalette.labelTextClass}`}
              >
                {tonePalette.label}
              </span>
            </div>
          </div>

          {/* Identidade do Veículo */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-[-0.02em] text-white truncate">
                {vehicle
                  ? vehicle.nickname || `${vehicle.brand} ${vehicle.model}`
                  : 'Nenhum veículo ativo'}
              </h2>
              {vehicle ? (
                <span className="rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 font-mono-tech text-[10px] uppercase tracking-[0.1em] text-slate-200">
                  {vehicle.year} • {vehicle.fuelType.toUpperCase()}
                </span>
              ) : null}
            </div>

            <p className="text-xs sm:text-sm text-slate-300 truncate">
              {vehicle
                ? `${vehicle.brand} ${vehicle.model}${vehicle.plate ? ` • Placa ${vehicle.plate}` : ''}`
                : 'Configure seu carro pelo onboarding.'}
            </p>

            {odometer ? (
              <p className="font-mono-tech text-[11px] text-slate-400">
                Ritmo médio: ~
                {odometer.estimatedMonthlyKm.toLocaleString('pt-BR')} km/mês •
                Última leitura em {formatDatePtBr(odometer.lastReadingDate)}
              </p>
            ) : null}
          </div>
        </div>

        {/* Módulo Interativo de Odômetro em 1 Toque */}
        <button
          type="button"
          onClick={onOpenOdometer}
          onAnimationEnd={() => setOdometerFlash(false)}
          disabled={!vehicle}
          aria-label="Atualizar odômetro"
          className={`group flex items-center justify-between lg:justify-start gap-4 rounded-xl border border-white/[0.1] bg-white/[0.045] hover:bg-white/[0.08] hover:border-emerald-400/45 px-4 py-3.5 transition-all duration-200 active:scale-[0.985] cursor-pointer shrink-0 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] disabled:opacity-50 ${
            odometerFlash ? 'revisa-value-flash' : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-black/30 text-emerald-400 shrink-0 transition-transform duration-200 group-hover:scale-105">
              <Gauge className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Odômetro atual
              </div>
              <div className="font-mono-tech text-xl font-bold text-white leading-tight mt-0.5 tabular-nums">
                {odometer
                  ? `${odometer.realKm.toLocaleString('pt-BR')} km`
                  : '— km'}
              </div>
              {odometer?.isProjected ? (
                <div className="font-mono-tech text-[11px] font-medium text-emerald-400 mt-0.5 tabular-nums">
                  ~{odometer.projectedKm.toLocaleString('pt-BR')} km estimados
                </div>
              ) : null}
            </div>
          </div>

          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.06] text-slate-300 group-hover:text-emerald-300 group-hover:border-emerald-400/40 transition-all duration-200">
            <Pencil className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-12" />
          </span>
        </button>
      </div>

      {/* Barra de Atalhos Rápidos no Cockpit */}
      <div className="relative z-10 mt-5 pt-4 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={onQuickFuel}
          className="group revisa-btn-sheen inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white text-slate-950 font-semibold text-xs hover:bg-slate-100 active:scale-[0.97] transition-all duration-200 cursor-pointer shadow-xs"
        >
          <Fuel
            aria-hidden="true"
            className="h-3.5 w-3.5 text-emerald-700 transition-transform duration-200 group-hover:scale-110"
          />
          <span>+ Abastecer</span>
        </button>

        <button
          type="button"
          onClick={onQuickExpense}
          className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.05] text-slate-100 font-semibold text-xs hover:bg-white/[0.1] hover:border-white/[0.2] active:scale-[0.97] transition-all duration-200 cursor-pointer"
        >
          <Receipt
            aria-hidden="true"
            className="h-3.5 w-3.5 text-slate-300 transition-transform duration-200 group-hover:-translate-y-0.5"
          />
          <span>+ Gasto</span>
        </button>

        <button
          type="button"
          onClick={onQuickMaintenance}
          className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.05] text-slate-100 font-semibold text-xs hover:bg-white/[0.1] hover:border-white/[0.2] active:scale-[0.97] transition-all duration-200 cursor-pointer"
        >
          <Wrench
            aria-hidden="true"
            className="h-3.5 w-3.5 text-slate-300 transition-transform duration-200 group-hover:-rotate-12"
          />
          <span>+ Revisão</span>
        </button>

        <Link
          to="/copiloto"
          className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-200 font-semibold text-xs hover:bg-blue-500/25 hover:border-blue-400/50 active:scale-[0.97] transition-all duration-200"
        >
          <Sparkles
            aria-hidden="true"
            className="h-3.5 w-3.5 text-blue-300 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110"
          />
          <span>Copiloto IA</span>
        </Link>
      </div>
    </section>
  );
}
