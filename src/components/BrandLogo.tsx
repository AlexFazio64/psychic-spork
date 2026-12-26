interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 26, className }: BrandLogoProps) {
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
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="4"
        fill="#181616"
        stroke="#46403d"
        strokeWidth="1.5"
      />
      <rect x="5.5" y="5.5" width="9.5" height="21" rx="1.5" fill="#dc684b" />
      <rect x="17.5" y="5.5" width="9" height="9.5" rx="1.5" fill="#f2ede8" />
      <rect x="17.5" y="17" width="9" height="9.5" rx="1.5" fill="#f2ede8" fillOpacity="0.42" />
    </svg>
  );
}
