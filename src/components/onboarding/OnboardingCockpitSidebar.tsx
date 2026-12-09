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
}: OnboardingCockpitSidebarProps) {
  const hasVehicleName = Boolean(brandName.trim() || modelName.trim());
  const odometerNum = Number(odometerInput);
  const monthlyNum = Number(monthlyKmInput);
  const completionPct = step === 1 ? 33 : step === 2 ? 67 : 100;
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - completionPct / 100);

  return (
    <aside
      aria-label="Resumo ao vivo da configuração do veículo"
      className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--cockpit-bg)] text-slate-100 border-r border-white/[0.08] p-8 xl:p-10 lg:sticky lg:top-0 lg:h-dvh"
    >
      {/* Grade hairline + brilho esmeralda calibrado */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
      />

      {/* Topo */}
      <div className="relative z-10 flex items-center justify-between gap-3">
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

        {/* Anel de progresso calibrado */}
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
              stroke="#10B981"
              strokeWidth="3.5"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <span className="absolute font-mono-tech text-[11px] font-semibold text-white">
            {completionPct}%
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
                className={`rounded-xl border px-3.5 py-3 flex items-start gap-3 transition-all duration-200 ${
                  current
                    ? 'border-emerald-500/40 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : done
                      ? 'border-white/[0.08] bg-white/[0.02]'
                      : 'border-transparent bg-transparent opacity-55'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tech text-[11px] font-semibold ${
                    done
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : current
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/[0.06] text-slate-400 border border-white/[0.08]'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : item.code}
                </span>
                <div className="min-w-0">
                  <div
                    className={`font-display text-xs font-semibold ${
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

        {/* Cartão de Ficha Técnica ao Vivo */}
        <div className="rounded-2xl border border-white/[0.09] bg-[var(--cockpit-surface)]/95 p-5 space-y-4 shadow-[0_22px_50px_-24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-400">
              Ficha técnica ao vivo
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {hasVehicleName ? 'Em montagem' : 'Aguardando'}
            </span>
          </div>

          <div className="space-y-1.5">
            {nickname.trim() ? (
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-400">
                {nickname.trim()}
              </div>
            ) : null}
            <div className="font-display text-lg font-semibold tracking-tight text-white leading-snug">
              {hasVehicleName
                ? `${brandName.trim()} ${modelName.trim()}`.trim()
                : 'Selecione seu veículo'}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {yearValue ? (
                <span className="rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-200">
                  {yearValue}
                </span>
              ) : null}
              <span className="rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-300">
                {FUEL_LABELS[fuelType] ?? fuelType}
              </span>
              {transmission ? (
                <span className="rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[10px] text-slate-300">
                  {TRANSMISSION_LABELS[transmission] ?? transmission}
                </span>
              ) : null}
              {plate.trim() ? (
                <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-emerald-300">
                  {plate.trim()}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.07]">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Odômetro
              </div>
              <div className="font-mono-tech text-sm font-medium text-white mt-0.5">
                {Number.isFinite(odometerNum) && odometerInput.trim() !== ''
                  ? `${odometerNum.toLocaleString('pt-BR')} km`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Ritmo mensal
              </div>
              <div className="font-mono-tech text-sm font-medium text-white mt-0.5">
                {Number.isFinite(monthlyNum) && monthlyNum > 0
                  ? `${monthlyNum.toLocaleString('pt-BR')} km/mês`
                  : '—'}
              </div>
            </div>
          </div>

          {fipeCode || step === 3 ? (
            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.07] font-mono-tech text-[10px] text-slate-400">
              <span>{fipeCode ? `FIPE ${fipeCode}` : 'Cadastro manual'}</span>
              {step === 3 ? (
                <span className="text-emerald-300">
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
