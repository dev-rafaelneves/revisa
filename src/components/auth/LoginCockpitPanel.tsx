import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { BrandLogo } from '../ui/BrandLogo';

export type LoginCockpitState =
  | 'idle'
  | 'email'
  | 'password'
  | 'submitting'
  | 'error';

interface LoginCockpitPanelProps {
  state?: LoginCockpitState;
}

const TARGET_HEALTH_PERCENT = 98;

const DIAL_TICKS = Array.from({ length: 25 }, (_, index) => {
  // Arco de -210° até +30° (240° total) estilo cluster automotivo
  const angleDeg = -210 + (index / 24) * 240;
  const angleRad = (angleDeg * Math.PI) / 180;
  const isMajor = index % 4 === 0;
  const outerR = 76;
  const innerR = isMajor ? 65 : 70;
  return {
    index,
    isMajor,
    isActive: index <= 23,
    isEmeraldZone: index >= 18,
    x1: 96 + Math.cos(angleRad) * innerR,
    y1: 96 + Math.sin(angleRad) * innerR,
    x2: 96 + Math.cos(angleRad) * outerR,
    y2: 96 + Math.sin(angleRad) * outerR,
  };
});

const CAPABILITIES = [
  {
    code: '01',
    title: 'Plano preventivo',
    detail: 'Km ou data, o que vier primeiro',
  },
  {
    code: '02',
    title: 'Consumo & gastos',
    detail: 'Médias reais, km/L e R$/km',
  },
  {
    code: '03',
    title: 'Copiloto com IA',
    detail: 'Diagnóstico por texto ou foto',
  },
];

const STATE_TELEMETRY: Record<
  LoginCockpitState,
  {
    pillLabel: string;
    clusterTag: string;
    dialSublabel: string;
    tone: 'emerald' | 'rose';
  }
> = {
  idle: {
    pillLabel: 'Sistema ativo',
    clusterTag: 'SEMÁFORO ATIVO',
    dialSublabel: 'SAÚDE OK',
    tone: 'emerald',
  },
  email: {
    pillLabel: 'Identificando',
    clusterTag: 'AGUARDANDO CREDENCIAIS',
    dialSublabel: 'STANDBY',
    tone: 'emerald',
  },
  password: {
    pillLabel: 'Cofre pronto',
    clusterTag: 'PRONTO PARA IGNIÇÃO',
    dialSublabel: 'COFRE ATIVO',
    tone: 'emerald',
  },
  submitting: {
    pillLabel: 'Autenticando',
    clusterTag: 'IGNIÇÃO EM CURSO',
    dialSublabel: 'VERIFICANDO',
    tone: 'emerald',
  },
  error: {
    pillLabel: 'Acesso negado',
    clusterTag: 'VERIFICAR CREDENCIAIS',
    dialSublabel: 'REVISAR',
    tone: 'rose',
  },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function LoginCockpitPanel({ state = 'idle' }: LoginCockpitPanelProps) {
  const [healthCount, setHealthCount] = useState<number>(() =>
    prefersReducedMotion() ? TARGET_HEALTH_PERCENT : 0,
  );
  const clusterCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setHealthCount(TARGET_HEALTH_PERCENT);
      return;
    }

    let rafId = 0;
    const delayMs = 120;
    const durationMs = 1120;
    const startTime = performance.now() + delayMs;

    const tick = (now: number) => {
      if (now < startTime) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Curva easeOutExpo sincronizada com cubic-bezier(0.16, 1, 0.3, 1)
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setHealthCount(Math.round(eased * TARGET_HEALTH_PERCENT));

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function handleCardMouseMove(event: MouseEvent<HTMLDivElement>) {
    const el = clusterCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  const telemetry = STATE_TELEMETRY[state];
  const isError = telemetry.tone === 'rose';
  const isFocusedVault = state === 'password' || state === 'submitting';
  const isSubmitting = state === 'submitting';

  const dialArcStroke = isError
    ? 'url(#cockpit-dial-stroke-error)'
    : 'url(#cockpit-dial-stroke)';

  return (
    <aside
      aria-label="Apresentação do Revisa"
      data-cockpit-state={state}
      className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--cockpit-bg)] text-slate-100 border-r border-white/[0.08] p-10 xl:p-14"
    >
      {/* Textura de grade hairline + brilho esmeralda calibrado */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-80"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 revisa-cockpit-glow transition-opacity duration-500 ${
          isError ? 'opacity-40' : isFocusedVault ? 'opacity-100' : 'opacity-85'
        }`}
      />

      {/* Barra superior do cockpit */}
      <div className="relative z-10 flex items-center justify-between gap-4 revisa-enter">
        <div className="flex items-center gap-3">
          <BrandLogo size={38} className="shadow-lg" />
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-lg font-bold tracking-[-0.02em] text-white">
              Revisa
            </span>
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-slate-500">
              v1.0 // GARAGE OS
            </span>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 transition-colors duration-300 ${
            isError
              ? 'border-rose-500/35 bg-rose-500/10'
              : isFocusedVault
                ? 'border-emerald-400/35 bg-emerald-500/10'
                : 'border-white/[0.09] bg-white/[0.03]'
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-55 animate-ping ${
                isError ? 'bg-rose-400' : 'bg-emerald-400'
              }`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${
                isError ? 'bg-rose-400' : 'bg-emerald-400'
              }`}
            />
          </span>
          <span
            className={`font-mono-tech text-[10px] uppercase tracking-[0.14em] transition-colors duration-300 ${
              isError ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {telemetry.pillLabel}
          </span>
        </div>
      </div>

      {/* Centro editorial + Instrument Cluster Assinatura */}
      <div className="relative z-10 my-auto py-8 space-y-8 max-w-xl">
        <div className="space-y-4 revisa-enter">
          <div className="inline-flex items-center gap-2.5 font-mono-tech text-[11px] uppercase tracking-[0.18em] text-emerald-400">
            <span className="h-px w-6 bg-emerald-400/70" />
            <span>Mecânico de bolso privado</span>
          </div>

          <h2 className="font-display text-[2.45rem] xl:text-[2.9rem] font-semibold tracking-[-0.03em] leading-[1.06] text-white">
            Precisão de painel.
            <br />
            <span className="text-slate-400">
              Seu carro sempre em dia.
            </span>
          </h2>

          <p className="text-sm xl:text-[15px] text-slate-400 leading-relaxed max-w-md">
            Controle revisões preventivas, lembretes antecipados, abastecimentos
            e análises mecânicas com IA sem decorar prazos nem planilhas.
          </p>
        </div>

        {/* Instrument Cluster SVG (Âncora Visual Memorável com Spotlight & Acoplamento) */}
        <div
          ref={clusterCardRef}
          onMouseMove={handleCardMouseMove}
          className={`revisa-enter-delay-1 revisa-spotlight-card rounded-2xl border bg-[var(--cockpit-surface)]/90 backdrop-blur-md p-5 xl:p-6 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] transition-colors duration-300 ${
            isError
              ? 'border-rose-500/35'
              : isFocusedVault
                ? 'border-emerald-400/30'
                : 'border-white/[0.09]'
          }`}
        >
          {/* Barra de varredura fina no topo durante autenticação */}
          {isSubmitting ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-emerald-500/15"
            >
              <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent revisa-scan-shimmer" />
            </div>
          ) : null}

          <div className="relative z-10 flex items-center justify-between border-b border-white/[0.07] pb-3.5 mb-5">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-400">
              TELEMETRIA PREVENTIVA // RESUMO
            </span>
            <span
              className={`font-mono-tech text-[10px] uppercase tracking-[0.14em] transition-colors duration-300 ${
                isError ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {telemetry.clusterTag}
            </span>
          </div>

          <div className="relative z-10 grid grid-cols-[180px_1fr] items-center gap-6">
            {/* Mostrador Circular Calibrado */}
            <div className="relative flex items-center justify-center">
              <svg
                viewBox="0 0 192 192"
                className="w-[172px] h-[172px]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="cockpit-dial-stroke"
                    x1="20"
                    y1="140"
                    x2="172"
                    y2="52"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
                    <stop offset="55%" stopColor="#F8FAFC" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="1" />
                  </linearGradient>
                  <linearGradient
                    id="cockpit-dial-stroke-error"
                    x1="20"
                    y1="140"
                    x2="172"
                    y2="52"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.35" />
                    <stop offset="55%" stopColor="#FDA4AF" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="#F43F5E" stopOpacity="1" />
                  </linearGradient>
                </defs>

                {/* Trilha de fundo */}
                <circle
                  cx="96"
                  cy="96"
                  r="58"
                  fill="none"
                  stroke="rgba(244,246,248,0.08)"
                  strokeWidth="6"
                  strokeDasharray="243 365"
                  strokeLinecap="round"
                  transform="rotate(150 96 96)"
                />

                {/* Arco ativo calibrado para 98% (243 -> 5 sem tempo morto) */}
                <circle
                  cx="96"
                  cy="96"
                  r="58"
                  fill="none"
                  stroke={dialArcStroke}
                  strokeWidth="6"
                  strokeDasharray="243 365"
                  strokeDashoffset="5"
                  strokeLinecap="round"
                  transform="rotate(150 96 96)"
                  style={{ '--gauge-target': 5 } as CSSProperties}
                  className="revisa-gauge-sweep"
                />

                {/* Marcações radiais com ignição sequencial (self-test) */}
                {DIAL_TICKS.map((tick) => {
                  const strokeColor = isError
                    ? tick.isEmeraldZone
                      ? '#FB7185'
                      : 'rgba(248,250,252,0.35)'
                    : tick.isActive
                      ? tick.isEmeraldZone
                        ? isFocusedVault
                          ? '#34D399'
                          : '#10B981'
                        : isFocusedVault
                          ? 'rgba(248,250,252,0.72)'
                          : 'rgba(248,250,252,0.52)'
                      : 'rgba(148,163,184,0.22)';

                  return (
                    <line
                      key={tick.index}
                      x1={tick.x1}
                      y1={tick.y1}
                      x2={tick.x2}
                      y2={tick.y2}
                      stroke={strokeColor}
                      strokeWidth={tick.isMajor ? 1.75 : 1}
                      strokeLinecap="round"
                      style={
                        {
                          '--tick-index': tick.index,
                          '--tick-opacity': tick.isActive ? 1 : 0.45,
                        } as CSSProperties
                      }
                      className="revisa-tick-ignite transition-colors duration-300"
                    />
                  );
                })}

                {/* Anel central reativo ao estado do login */}
                <circle
                  cx="96"
                  cy="96"
                  r="42"
                  fill={
                    isError
                      ? 'rgba(244,63,94,0.06)'
                      : isFocusedVault
                        ? 'rgba(16,185,129,0.06)'
                        : 'rgba(255,255,255,0.02)'
                  }
                  stroke={
                    isError
                      ? 'rgba(251,113,133,0.45)'
                      : isFocusedVault
                        ? 'rgba(52,211,153,0.45)'
                        : 'rgba(244,246,248,0.08)'
                  }
                  strokeWidth={isFocusedVault || isError ? 1.4 : 1}
                  className={`transition-all duration-300 ${
                    isSubmitting ? 'revisa-ignition-pulse' : ''
                  }`}
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pt-1">
                <span className="font-mono-tech text-2xl font-semibold tracking-tight text-white tabular-nums">
                  {String(healthCount).padStart(2, '0')}%
                </span>
                <span
                  className={`font-mono-tech text-[9px] uppercase tracking-[0.16em] mt-0.5 transition-colors duration-300 ${
                    isError ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {telemetry.dialSublabel}
                </span>
              </div>
            </div>

            {/* Leituras de telemetria escalonadas */}
            <div className="space-y-3.5">
              <div
                style={{ '--row-delay': '0.26s' } as CSSProperties}
                className="revisa-row-enter flex items-center justify-between border-b border-white/[0.06] pb-2.5"
              >
                <div>
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Próxima revisão
                  </div>
                  <div className="font-mono-tech text-sm font-medium text-white mt-0.5">
                    Em 1.850 km
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 font-mono-tech text-[10px] text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  EM DIA
                </span>
              </div>

              <div
                style={{ '--row-delay': '0.36s' } as CSSProperties}
                className="revisa-row-enter flex items-center justify-between border-b border-white/[0.06] pb-2.5"
              >
                <div>
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Média de consumo
                  </div>
                  <div className="font-mono-tech text-sm font-medium text-white mt-0.5">
                    12,4 km/L
                  </div>
                </div>
                <span className="font-mono-tech text-[11px] text-slate-400">
                  R$ 0,52/km
                </span>
              </div>

              <div
                style={{ '--row-delay': '0.46s' } as CSSProperties}
                className="revisa-row-enter flex items-center justify-between"
              >
                <div>
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Lembretes diários
                  </div>
                  <div className="font-mono-tech text-sm font-medium text-white mt-0.5">
                    08:00 BRT • Web Push
                  </div>
                </div>
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400">
                  VAPID
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rodapé arquitetural com 3 pilares */}
      <div className="relative z-10 grid grid-cols-3 gap-5 border-t border-white/[0.08] pt-6 revisa-enter-delay-2">
        {CAPABILITIES.map((item) => (
          <div
            key={item.code}
            className="group space-y-1 rounded-xl p-2 -m-2 transition-colors duration-200 hover:bg-white/[0.03]"
          >
            <div className="font-mono-tech text-[10px] tracking-[0.16em] text-emerald-400 transition-transform duration-200 group-hover:translate-x-0.5">
              {item.code} //
            </div>
            <div className="font-display text-xs font-semibold text-white">
              {item.title}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">
              {item.detail}
            </p>
          </div>
        ))}
      </div>
    </aside>
  );
}
