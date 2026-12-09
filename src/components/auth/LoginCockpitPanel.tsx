import { BrandLogo } from '../ui/BrandLogo';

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
    isActive: index <= 20,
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

export function LoginCockpitPanel() {
  return (
    <aside
      aria-label="Apresentação do Revisa"
      className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[var(--cockpit-bg)] text-slate-100 border-r border-white/[0.08] p-10 xl:p-14"
    >
      {/* Textura de grade hairline + brilho esmeralda calibrado */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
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

        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 py-1">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-300">
            Sistema ativo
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

        {/* Instrument Cluster SVG (Âncora Visual Memorável) */}
        <div className="revisa-enter-delay-1 rounded-2xl border border-white/[0.09] bg-[var(--cockpit-surface)]/90 backdrop-blur-md p-5 xl:p-6 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5 mb-5">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-400">
              TELEMETRIA PREVENTIVA // RESUMO
            </span>
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-400">
              SEMÁFORO ATIVO
            </span>
          </div>

          <div className="grid grid-cols-[180px_1fr] items-center gap-6">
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

                {/* Arco ativo animado */}
                <circle
                  cx="96"
                  cy="96"
                  r="58"
                  fill="none"
                  stroke="url(#cockpit-dial-stroke)"
                  strokeWidth="6"
                  strokeDasharray="243 365"
                  strokeDashoffset="68"
                  strokeLinecap="round"
                  transform="rotate(150 96 96)"
                  className="revisa-gauge-sweep"
                />

                {/* Marcações radiais de instrumento */}
                {DIAL_TICKS.map((tick) => (
                  <line
                    key={tick.index}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke={
                      tick.isActive
                        ? tick.index >= 18
                          ? '#10B981'
                          : 'rgba(248,250,252,0.55)'
                        : 'rgba(148,163,184,0.22)'
                    }
                    strokeWidth={tick.isMajor ? 1.75 : 1}
                    strokeLinecap="round"
                  />
                ))}

                {/* Anel central sutil */}
                <circle
                  cx="96"
                  cy="96"
                  r="42"
                  fill="rgba(255,255,255,0.02)"
                  stroke="rgba(244,246,248,0.08)"
                  strokeWidth="1"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pt-1">
                <span className="font-mono-tech text-2xl font-semibold tracking-tight text-white">
                  98%
                </span>
                <span className="font-mono-tech text-[9px] uppercase tracking-[0.16em] text-emerald-400 mt-0.5">
                  SAÚDE OK
                </span>
              </div>
            </div>

            {/* Leituras de telemetria estilizadas */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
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

              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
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

              <div className="flex items-center justify-between">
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
          <div key={item.code} className="space-y-1">
            <div className="font-mono-tech text-[10px] tracking-[0.16em] text-emerald-400">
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
