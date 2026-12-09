import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 34, className = '' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `revisa-chassis-${uid}`;
  const bezelId = `revisa-bezel-${uid}`;
  const arcId = `revisa-arc-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="48"
          y1="24"
          x2="464"
          y2="488"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1B212B" />
          <stop offset="52%" stopColor="#10141B" />
          <stop offset="100%" stopColor="#07090C" />
        </linearGradient>
        <linearGradient
          id={bezelId}
          x1="64"
          y1="32"
          x2="448"
          y2="480"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="45%" stopColor="#94A3B8" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient
          id={arcId}
          x1="120"
          y1="330"
          x2="392"
          y2="330"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#F8FAFC" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* Corpo em Obsidiana Usinada */}
      <rect width="512" height="512" rx="120" fill={`url(#${bgId})`} />
      <rect
        x="10"
        y="10"
        width="492"
        height="492"
        rx="110"
        stroke={`url(#${bezelId})`}
        strokeWidth="12"
      />

      {/* Arco de Instrumento (Cluster de Precisão) */}
      <path
        d="M126 322 A148 148 0 1 1 386 322"
        stroke={`url(#${arcId})`}
        strokeWidth="28"
        strokeLinecap="round"
      />

      {/* Ponto de Telemetria Esmeralda */}
      <circle cx="386" cy="322" r="24" fill="#10B981" fillOpacity="0.22" />
      <circle cx="386" cy="322" r="14" fill="#10B981" />

      {/* Visto de Revisão Calibrado */}
      <path
        d="M196 266 L240 310 L328 214"
        stroke="#F8FAFC"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Régua de Odômetro Minimalista */}
      <rect
        x="184"
        y="372"
        width="144"
        height="16"
        rx="8"
        fill="#94A3B8"
        fillOpacity="0.28"
      />
      <rect x="184" y="372" width="52" height="16" rx="8" fill="#10B981" />
    </svg>
  );
}
