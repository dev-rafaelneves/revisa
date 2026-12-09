interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 34, className = '' }: BrandLogoProps) {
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
          id="revisa-logo-bg"
          x1="48"
          y1="32"
          x2="464"
          y2="480"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="55%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#revisa-logo-bg)" />
      <path
        d="M126 322 A148 148 0 1 1 386 322"
        stroke="#F0FDFA"
        strokeOpacity="0.94"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <circle cx="386" cy="322" r="18" fill="#34D399" />
      <path
        d="M196 266 L240 310 L328 214"
        stroke="#FFFFFF"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="176"
        y="366"
        width="160"
        height="24"
        rx="12"
        fill="#FFFFFF"
        fillOpacity="0.28"
      />
    </svg>
  );
}
