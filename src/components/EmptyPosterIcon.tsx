export type EmptyPosterVariant = 'film' | 'clapperboard';

interface EmptyPosterIconProps {
  variant?: EmptyPosterVariant;
  size?: number;
  className?: string;
}

/**
 * Single-path evenodd icons approved in mockup #0 (zero overlapping strokes/opacity doubling).
 * - 'film': Variant A (Fotogramma intagliato)
 * - 'clapperboard': Variant D (Ciak minimale)
 */
export function EmptyPosterIcon({
  variant = 'film',
  size = 20,
  className,
}: EmptyPosterIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      aria-hidden="true"
      className={className}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {variant === 'clapperboard' ? (
        <path d="M4 10h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Zm1-6.5L18.4 1.3a1 1 0 0 1 1.15.82l.45 2.7L3.9 7.6l-.4-2.4a1.5 1.5 0 0 1 1.25-1.7l.25-.0ZM7.3 4.3l2.2 2.4 2.1-.35-2.2-2.4-2.1.35Zm5.5-.9 2.2 2.4 2.1-.35-2.2-2.4-2.1.35Z" />
      ) : (
        <path d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 3v2h2V6H5Zm12 0v2h2V6h-2Zm-8 0v12h6V6H9Zm-4 5v2h2v-2H5Zm12 0v2h2v-2h-2ZM5 16v2h2v-2H5Zm12 0v2h2v-2h-2Z" />
      )}
    </svg>
  );
}
