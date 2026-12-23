import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className }: BrandLogoProps) {
  const gradId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="5.5" y1="5.5" x2="15" y2="26.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0b84d" />
          <stop offset="100%" stopColor="#cf8a22" />
        </linearGradient>
      </defs>
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7.5"
        fill="#15120d"
        stroke="#e0a33b"
        strokeOpacity="0.38"
        strokeWidth="1.5"
      />
      <rect x="5.5" y="5.5" width="9.5" height="21" rx="2" fill={`url(#${gradId})`} />
      <rect
        x="7.5"
        y="7.5"
        width="5.5"
        height="17"
        rx="1"
        stroke="#15120d"
        strokeOpacity="0.24"
        strokeWidth="1"
      />
      <rect x="7.5" y="21" width="5.5" height="1.5" rx="0.75" fill="#15120d" fillOpacity="0.32" />
      <rect x="17.5" y="5.5" width="9" height="9.5" rx="2" fill="#f3efe6" />
      <rect x="17.5" y="17" width="9" height="9.5" rx="2" fill="#e0a33b" fillOpacity="0.55" />
    </svg>
  );
}
