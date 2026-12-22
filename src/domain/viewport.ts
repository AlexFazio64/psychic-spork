export const MIN_VIEWPORT_WIDTH = 320;
export const MIN_PORTRAIT_HEIGHT = 450;
export const MIN_LANDSCAPE_HEIGHT = 520;
export const MOBILE_LANDSCAPE_MAX_WIDTH = 1024;

export type ViewportStatus = 'ok' | 'rotate-portrait' | 'too-small';

export interface ViewportAssessment {
  status: ViewportStatus;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
}

/**
 * Classifica la dimensione del viewport per evitare esperienze inutilizzabili
 * su smartphone in orizzontale o finestre ridotte sotto i minimi comuni iOS/Android.
 */
export function classifyViewport(
  width: number,
  height: number,
  options?: { isEditableFocused?: boolean },
): ViewportAssessment {
  const safeW = Number.isFinite(width) ? Math.round(width) : 0;
  const safeH = Number.isFinite(height) ? Math.round(height) : 0;

  if (safeW < MIN_VIEWPORT_WIDTH) {
    return {
      status: 'too-small',
      width: safeW,
      height: safeH,
      minWidth: MIN_VIEWPORT_WIDTH,
      minHeight: MIN_PORTRAIT_HEIGHT,
    };
  }

  // Evita falsi blocchi quando su smartphone verticale si apre la tastiera virtuale
  if (options?.isEditableFocused && safeW < 480) {
    return {
      status: 'ok',
      width: safeW,
      height: safeH,
      minWidth: MIN_VIEWPORT_WIDTH,
      minHeight: MIN_PORTRAIT_HEIGHT,
    };
  }

  if (safeW > safeH && safeH < MIN_LANDSCAPE_HEIGHT && safeW < MOBILE_LANDSCAPE_MAX_WIDTH) {
    return {
      status: 'rotate-portrait',
      width: safeW,
      height: safeH,
      minWidth: MIN_VIEWPORT_WIDTH,
      minHeight: MIN_PORTRAIT_HEIGHT,
    };
  }

  if (safeH < MIN_PORTRAIT_HEIGHT) {
    return {
      status: 'too-small',
      width: safeW,
      height: safeH,
      minWidth: MIN_VIEWPORT_WIDTH,
      minHeight: MIN_PORTRAIT_HEIGHT,
    };
  }

  return {
    status: 'ok',
    width: safeW,
    height: safeH,
    minWidth: MIN_VIEWPORT_WIDTH,
    minHeight: MIN_PORTRAIT_HEIGHT,
  };
}
