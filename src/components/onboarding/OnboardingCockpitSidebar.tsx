import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

interface OnboardingStepMeta {
  step: 1 | 2 | 3;
  code: string;
  title: string;
  subtitle: string;
}

const SIDEBAR_STEPS: OnboardingStepMeta[] = [
  {
    step: 1,
    code: '01',
    title: 'Identificação do veículo',
    subtitle: 'Tabela FIPE ou entrada manual',
  },
  {
    step: 2,
    code: '02',
    title: 'Odômetro e documentos',
    subtitle: 'Uso mensal, Seguro, IPVA e CNH',
  },
  {
    step: 3,
    code: '03',
    title: 'Plano de manutenção',
    subtitle: 'Gemini IA, PDF do manual ou curado',
  },
];

const FUEL_LABELS: Record<string, string> = {
  flex: 'Flex',
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  hibrido: 'Híbrido',
  eletrico: 'Elétrico',
};

const TRANSMISSION_LABELS: Record<string, string> = {
  manual: 'Manual',
  automatico: 'Automático',
  cvt: 'CVT',
  automatizado: 'Automatizado',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface OnboardingCockpitSidebarProps {
  step: 1 | 2 | 3;
  brandName: string;
  modelName: string;
  yearValue: string;
  fuelType: string;
  transmission: string;
  plate: string;
  nickname: string;
  fipeCode?: string;
  odometerInput: string;
  monthlyKmInput: string;
  selectedPlanCount: number;
  planOrigin: 'ai_pdf' | 'ai_fipe' | 'template' | null;
  isGeneratingPlan?: boolean;
  isSaving?: boolean;
  hasError?: boolean;
}

export function OnboardingCockpitSidebar({
  step,
  brandName,
  modelName,
  yearValue,
  fuelType,
  transmission,
  plate,
  nickname,
  fipeCode,
  odometerInput,
  monthlyKmInput,
  selectedPlanCount,
  planOrigin,
  isGeneratingPlan = false,
  isSaving = false,
  hasError = false,
}: OnboardingCockpitSidebarProps) {
  const hasVehicleName = Boolean(brandName.trim() || modelName.trim());
  const odometerNum = Number(odometerInput);
  const monthlyNum = Number(monthlyKmInput);
  const targetPct = step === 1 ? 33 : step === 2 ? 67 : 100;
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - targetPct / 100);

  const [displayPct, setDisplayPct] = useState<number>(targetPct);
  const prevPctRef = useRef<number>(targetPct);
  const specCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const startVal = prevPctRef.current;
    prevPctRef.current = targetPct;

    if (prefersReducedMotion() || startVal === targetPct) {
      setDisplayPct(targetPct);
      return;
    }

    let rafId = 0;
    const durationMs = 460;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPct(Math.round(startVal + (targetPct - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetPct]);

  function handleSpecMouseMove(event: MouseEvent<HTMLDivElement>) {
    const el = specCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  const sidebarState = isSaving
    ? 'saving'
    : isGeneratingPlan
      ? 'ai_generating'
      : hasError
        ? 'error'
        : hasVehicleName
          ? 'ready'
          : 'idle';

  const statusText = isSaving
    ? 'Salvando...'
    : isGeneratingPlan
      ? 'Gerando IA'
      : hasError
        ? 'Revisar'
        : hasVehicleName
          ? 'Em montagem'
          : 'Aguardando';

  const statusToneClass = hasError
    ? 'text-rose-400'
    : isGeneratingPlan
      ? 'text-blue-400'
      : 'text-emerald-400';

  const dotClass = hasError
    ? 'bg-rose-400'
    : isGeneratingPlan
      ? 'bg-blue-400'
      : 'bg-emerald-400';

  return (
    <aside
      aria-label="Resumo ao vivo da configuração do veículo"
      data-onboarding-state={sidebarState}
      className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--cockpit-bg)] text-slate-100 border-r border-white/[0.08] p-8 xl:p-10 lg:sticky lg:top-0 lg:h-dvh"
    >
      {/* Grade hairline + brilho esmeralda calibrado */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-75"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 revisa-cockpit-glow transition-opacity duration-500 ${
          hasError ? 'opacity-45' : isGeneratingPlan || isSaving ? 'opacity-100' : 'opacity-85'
        }`}
      />

      {/* Topo */}
      <div className="relative z-10 flex items-center justify-between gap-3 revisa-enter">
        <div className="flex items-center gap-3">
          <BrandLogo size={36} className="shadow-lg" />
          <div>
            <div className="font-display text-base font-bold tracking-tight text-white leading-none">
              Revisa
            </div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-500 mt-1">
              Configurador // 01—03
            </div>
          </div>
        </div>

        {/* Anel de progresso calibrado com contagem suave */}
        <div className="relative flex items-center justify-center w-14 h-14">
          <svg
            viewBox="0 0 64 64"
            className="w-14 h-14 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="rgba(244,246,248,0.09)"
              strokeWidth="3.5"
            />
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke={hasError ? '#FB7185' : isGeneratingPlan ? '#60A5FA' : '#10B981'}
              strokeWidth="3.5"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <span className="absolute font-mono-tech text-[11px] font-semibold text-white tabular-nums">
            {displayPct}%
          </span>
        </div>
      </div>

      {/* Stepper vertical + Ficha Técnica ao Vivo */}
      <div className="relative z-10 my-auto py-6 space-y-6">
        <ol className="space-y-2.5">
          {SIDEBAR_STEPS.map((item) => {
            const done = step > item.step;
            const current = step === item.step;
            return (
              <li
                key={item.step}
                className={`rounded-xl border px-3.5 py-3 flex items-start gap-3 transition-all duration-300 ${
                  current
                    ? 'border-emerald-500/40 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] translate-x-0.5'
                    : done
                      ? 'border-white/[0.08] bg-white/[0.02]'
                      : 'border-transparent bg-transparent opacity-55'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tech text-[11px] font-semibold transition-colors duration-300 ${
                    done
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : current
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400 border border-white/[0.08]'
                  }`}
                >
                  {done ? (
                    <span className="inline-flex items-center justify-center revisa-icon-swap">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    item.code
                  )}
                </span>
                <div className="min-w-0">
                  <div
                    className={`font-display text-xs font-semibold transition-colors duration-200 ${
                      current || done ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {item.subtitle}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Cartão de Ficha Técnica ao Vivo com Spotlight & Varredura */}
        <div
          ref={specCardRef}
          onMouseMove={handleSpecMouseMove}
          className={`revisa-spotlight-card rounded-2xl border bg-[var(--cockpit-surface)]/95 p-5 space-y-4 shadow-[0_22px_50px_-24px_rgba(0,0,0,0.85)] transition-colors duration-300 ${
            hasError
              ? 'border-rose-500/35'
              : isGeneratingPlan
                ? 'border-blue-400/35'
                : isSaving
                  ? 'border-emerald-400/35'
                  : 'border-white/[0.09]'
          }`}
        >
          {isGeneratingPlan || isSaving ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-white/[0.06]"
            >
              <div
                className={`h-full w-1/2 revisa-scan-shimmer ${
                  isGeneratingPlan
                    ? 'bg-gradient-to-r from-transparent via-blue-400 to-transparent'
                    : 'bg-gradient-to-r from-transparent via-emerald-400 to-transparent'
                }`}
              />
            </div>
          ) : null}

          <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-400">
              Ficha técnica ao vivo
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.12em] transition-colors duration-300 ${statusToneClass}`}
            >
              <span className="relative flex h-1.5 w-1.5">
                {isGeneratingPlan || isSaving ? (
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-70 animate-ping ${dotClass}`}
                  />
                ) : null}
                <span
                  className={`relative inline-flex h-1.5 w-1.5 rounded-full transition-colors duration-300 ${dotClass}`}
                />
              </span>
              {statusText}
            </span>
          </div>

          <div className="relative z-10 space-y-1.5">
            {nickname.trim() ? (
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-400 revisa-pill-pop">
                {nickname.trim()}
              </div>
            ) : null}
            <div className="font-display text-lg font-semibold tracking-tight text-white leading-snug transition-opacity duration-200">
              {hasVehicleName
                ? `${brandName.trim()} ${modelName.trim()}`.trim()
                : 'Selecione seu veículo'}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {yearValue ? (
                <span
                  key={`year-${yearValue}`}
                  className="revisa-pill-pop rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-200"
                >
                  {yearValue}
                </span>
              ) : null}
              <span
                key={`fuel-${fuelType}`}
                className="revisa-pill-pop rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-300"
              >
                {FUEL_LABELS[fuelType] ?? fuelType}
              </span>
              {transmission ? (
                <span
                  key={`trans-${transmission}`}
                  className="revisa-pill-pop rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-300"
                >
                  {TRANSMISSION_LABELS[transmission] ?? transmission}
                </span>
              ) : null}
              {plate.trim() ? (
                <span className="revisa-pill-pop rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-emerald-300">
                  {plate.trim()}
                </span>
              ) : null}
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.07]">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Odômetro
              </div>
              <div className="font-mono-tech text-sm font-medium text-white mt-0.5 tabular-nums transition-colors duration-200">
                {Number.isFinite(odometerNum) && odometerInput.trim() !== ''
                  ? `${odometerNum.toLocaleString('pt-BR')} km`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Ritmo mensal
              </div>
              <div className="font-mono-tech text-sm font-medium text-white mt-0.5 tabular-nums transition-colors duration-200">
                {Number.isFinite(monthlyNum) && monthlyNum > 0
                  ? `${monthlyNum.toLocaleString('pt-BR')} km/mês`
                  : '—'}
              </div>
            </div>
          </div>

          {fipeCode || step === 3 ? (
            <div className="relative z-10 flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.07] font-mono-tech text-[10px] text-slate-400 revisa-alert-reveal">
              <span>{fipeCode ? `FIPE ${fipeCode}` : 'Cadastro manual'}</span>
              {step === 3 ? (
                <span
                  key={`plan-${selectedPlanCount}-${planOrigin ?? 'none'}`}
                  className="revisa-pill-pop text-emerald-300 tabular-nums"
                >
                  {selectedPlanCount} itens •{' '}
                  {planOrigin === 'ai_pdf'
                    ? 'IA + PDF'
                    : planOrigin === 'ai_fipe'
                      ? 'IA FIPE'
                      : 'Curado'}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Rodapé de privacidade */}
      <div className="relative z-10 flex items-center gap-2 border-t border-white/[0.08] pt-4 text-[11px] text-slate-400">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>Dados salvos apenas na sua garagem privada no Firestore.</span>
      </div>
    </aside>
  );
}
