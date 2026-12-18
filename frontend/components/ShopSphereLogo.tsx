import React, { useId } from "react";

interface ShopSphereLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  subtitle?: string;
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-7 w-7", text: "text-sm" },
  md: { box: "h-9 w-9", text: "text-lg" },
  lg: { box: "h-11 w-11", text: "text-xl" },
} as const;

export function ShopSphereLogo({
  size = "md",
  showText = true,
  subtitle,
  inverted = false,
  className = "",
}: ShopSphereLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `ss-bg-${uid}`;
  const orbitId = `ss-orbit-${uid}`;
  const { box, text } = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${box} shrink-0 drop-shadow-sm`}
      >
        <defs>
          <linearGradient
            id={bgId}
            x1="8"
            y1="6"
            x2="58"
            y2="60"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="55%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
          <linearGradient
            id={orbitId}
            x1="14"
            y1="22"
            x2="50"
            y2="48"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#${bgId})`} />
        <circle
          cx="32"
          cy="33"
          r="17"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="2"
        />
        <path
          d="M24 23V20C24 15.5817 27.5817 12 32 12C36.4183 12 40 15.5817 40 20V23"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M19.5 23.5H44.5L47 45.5C47.25 47.7 45.52 49.5 43.3 49.5H20.7C18.48 49.5 16.75 47.7 17 45.5L19.5 23.5Z"
          fill="rgba(255,255,255,0.16)"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M21 37.5C25.5 41.2 38.5 41.2 43 32.5"
          stroke={`url(#${orbitId})`}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="44" cy="31" r="2.8" fill="#FDE047" />
      </svg>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span
            className={`${text} font-bold tracking-tight transition-colors ${
              inverted ? "text-white" : "text-slate-900 dark:text-white"
            }`}
          >
            ShopSphere
          </span>
          {subtitle && (
            <span
              className={`text-[11px] font-medium ${
                inverted
                  ? "text-indigo-200"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
