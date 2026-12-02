import { useId } from "react";

type FhubLogoProps = {
  className?: string;
};

/** Logotipo do Fhub. O texto herda a cor corrente, então acompanha o tema. */
export function FhubLogo({ className }: FhubLogoProps) {
  const gradientId = useId();

  return (
    <svg
      viewBox="0 0 150 40"
      role="img"
      aria-label="Fhub"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="0"
          y1="0"
          x2="40"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${gradientId})`} />
      <path
        d="M14.5 29V11H27M14.5 20H24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M54 33V7H70M54 20H66" />
        <path d="M80 7V33M80 23a7.5 7.5 0 0 1 15 0V33" />
        <path d="M105 16V25.5a7.5 7.5 0 0 0 15 0V16M120 16V33" />
        <path d="M130 7V33M130 24.5a8 8 0 1 0 16 0a8 8 0 1 0-16 0" />
      </g>
    </svg>
  );
}
