import { useEffect } from 'react';
import {
  ensureGoogleFontsLoaded,
  GOOGLE_FONT_CATALOG,
  getFontCssStack,
} from '../domain/fonts.ts';
import { captionFontWeightToCss } from '../domain/styles.ts';
import type { CaptionFontWeight } from '../domain/types.ts';

interface FontPreviewChipProps {
  fontId: string;
  weight?: CaptionFontWeight;
  italic?: boolean;
  uppercase?: boolean;
  sample?: string;
}

export function FontPreviewChip({
  fontId,
  weight = 'semibold',
  italic = false,
  uppercase = false,
  sample = 'Aa 1995',
}: FontPreviewChipProps) {
  useEffect(() => {
    ensureGoogleFontsLoaded([fontId]);
  }, [fontId]);

  const entry = GOOGLE_FONT_CATALOG.find((f) => f.id === fontId);
  const label = entry?.label ?? fontId;

  return (
    <div
      className="font-preview-chip"
      aria-label={`Anteprima font ${label}`}
      style={{
        fontFamily: getFontCssStack(fontId),
        fontWeight: captionFontWeightToCss(weight),
        fontStyle: italic ? 'italic' : 'normal',
        textTransform: uppercase ? 'uppercase' : 'none',
      }}
    >
      <span className="font-preview-name">{label}</span>
      <span className="font-preview-sample">{sample}</span>
    </div>
  );
}
