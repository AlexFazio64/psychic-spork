import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { ensureCorsImageUrl, toNoCorsFallbackUrl } from '../api/tmdb.ts';

export interface SafeThumbImageProps {
  src: string;
  fallbackSrc?: string | null;
  alt: string;
  isLocal?: boolean;
  loading?: 'lazy' | 'eager';
  className?: string;
  style?: React.CSSProperties;
  iconSize?: number;
}

/**
 * Thumbnail `<img>` resiliente a cache HTTP avvelenate, taglie mancanti ed errori di rete:
 * - Stage 0: URL CORS isolato (`?cors=1` su TMDB) con `crossOrigin="anonymous"`
 * - Stage 1: eventuale `fallbackSrc` CORS isolato (es. `w780?cors=1`)
 * - Stage 2: fallback solo-visualizzazione con chiave cache disgiunta (`?nocors=1`) senza `crossOrigin`,
 *            così non può mai inquinare la voce HTTP cache `?cors=1`
 * - Stage 3: icona pulita `<ImageIcon />` invece dell'icona broken-image nativa con `alt` strabordante
 */
export function SafeThumbImage({
  src,
  fallbackSrc,
  alt,
  isLocal = false,
  loading,
  className,
  style,
  iconSize = 20,
}: SafeThumbImageProps) {
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    setStage(0);
  }, [src, fallbackSrc, isLocal]);

  if (!src || stage === 3) {
    return <ImageIcon size={iconSize} aria-label={alt} />;
  }

  const corsSrc = isLocal ? src : ensureCorsImageUrl(src);
  const corsFallback =
    fallbackSrc && !isLocal ? ensureCorsImageUrl(fallbackSrc) : fallbackSrc ?? null;

  const effectiveSrc =
    stage === 1 && corsFallback
      ? corsFallback
      : stage === 2 && !isLocal
        ? toNoCorsFallbackUrl(src)
        : corsSrc;
  const useCrossOrigin = !isLocal && stage !== 2;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      className={className}
      style={style}
      crossOrigin={useCrossOrigin ? 'anonymous' : undefined}
      onError={() => {
        if (stage === 0) {
          if (corsFallback && corsFallback !== corsSrc) {
            setStage(1);
          } else if (!isLocal) {
            setStage(2);
          } else {
            setStage(3);
          }
        } else if (stage === 1) {
          setStage(!isLocal ? 2 : 3);
        } else {
          setStage(3);
        }
      }}
    />
  );
}
