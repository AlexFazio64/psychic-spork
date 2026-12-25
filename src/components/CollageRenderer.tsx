import React, { useEffect, useMemo, useState } from 'react';
import { Film, SkipForward } from 'lucide-react';
import {
  buildTmdbImageUrl,
  ensureCorsImageUrl,
  toNoCorsFallbackUrl,
} from '../api/tmdb.ts';
import {
  buildAmbientColorGrid,
  buildAmbientCssBackground,
  tuneAmbientHex,
} from '../domain/colorSort.ts';
import { ensureGoogleFontsLoaded } from '../domain/fonts.ts';
import { selectPreviewTmdbSize } from '../domain/images.ts';
import { computeLastRowOffsetPx, type GridMetrics } from '../domain/layout.ts';
import {
  backgroundToCss,
  borderColorToCss,
  buildScopedCss,
  captionBackgroundToCss,
  captionFontFamilyToCss,
  captionFontWeightToCss,
  captionTextShadowToCss,
  formatCaptionLabel,
  formatYearBadgeText,
  getYearBadgeAlignment,
  hexToRgba,
  radiusToCss,
  resolveRadiusPx,
  resolveSlotStyle,
  shadowToCss,
  spacingToCss,
} from '../domain/styles.ts';
import type { AppSettings, Project, SlotItem } from '../domain/types.ts';
import {
  extractDominantColorsBatch,
  renderAmbientBgDataUrl,
} from '../workers/imageWorkerClient.ts';

interface CollageRendererProps {
  project: Project;
  metrics: GridMetrics;
  settings: AppSettings;
  localAssetUrls: Record<string, string>;
  scopeId: string;
  interactive?: boolean;
  enableNativeDrag?: boolean;
  selectedSlotId?: string | null;
  dragOverSlotId?: string | null;
  focusMode?: 'off' | 'dim' | 'blur';
  selectionScale?: number;
  allowOverflow?: boolean;
  overrideUrls?: Record<string, string>; // usato dall'export PNG con data URL hydrated
  ambientBgDataUrlOverride?: string | null;
  excludedSlotIds?: Set<string>;
  onSelectSlot?: (slotId: string) => void;
  onDoubleClickSlot?: (slotId: string) => void;
  onDragStartSlot?: (slotId: string, e: React.DragEvent) => void;
  onDragOverSlot?: (slotId: string, e: React.DragEvent) => void;
  onDropSlot?: (slotId: string, e: React.DragEvent) => void;
  onDragLeaveSlot?: () => void;
}

function getPreviewImageSrc(
  item: SlotItem,
  settings: AppSettings,
  localAssetUrls: Record<string, string>,
  slotWidthPx: number,
  devicePixelRatio: number,
  overrideUrls?: Record<string, string>,
  lodOptions?: { effectiveScale?: number; totalSlots?: number },
): string | null {
  if (overrideUrls && overrideUrls[item.slotId]) {
    return overrideUrls[item.slotId] ?? null;
  }
  const img = item.image;
  if (!img) return null;
  if (img.kind === 'local') {
    if (img.localAssetId && localAssetUrls[img.localAssetId]) {
      return localAssetUrls[img.localAssetId] ?? null;
    }
    return img.embeddedDataUrl ?? null;
  }
  if (img.kind === 'tmdb' && img.filePath) {
    const size = selectPreviewTmdbSize(
      slotWidthPx,
      settings.previewQuality,
      devicePixelRatio,
      lodOptions,
    );
    if (size === 'original') {
      return buildTmdbImageUrl(img.filePath, 'original');
    }
    if (size === 'w780' && img.previewUrl) {
      return ensureCorsImageUrl(img.previewUrl);
    }
    return buildTmdbImageUrl(img.filePath, size);
  }
  return img.url ? ensureCorsImageUrl(img.url) : null;
}

function PosterImage({
  src,
  fallbackSrc,
  alt,
  isLocal,
  interactive,
  style,
}: {
  src: string;
  fallbackSrc?: string | null;
  alt: string;
  isLocal: boolean;
  interactive: boolean;
  style: React.CSSProperties;
}) {
  // 0: src (CORS), 1: fallbackSrc (CORS), 2: ?nocors=1 (solo preview con chiave cache disgiunta)
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [src, fallbackSrc]);

  const corsSrc = isLocal ? src : ensureCorsImageUrl(src);
  const corsFallback = fallbackSrc && !isLocal ? ensureCorsImageUrl(fallbackSrc) : fallbackSrc;
  const effectiveSrc =
    stage === 1 && corsFallback
      ? corsFallback
      : stage === 2 && !isLocal
        ? toNoCorsFallbackUrl(src)
        : corsSrc;
  const useCrossOrigin = !isLocal && !(interactive && stage === 2);

  return (
    <img
      className="collage-img"
      src={effectiveSrc}
      alt={alt}
      decoding={interactive ? 'sync' : 'async'}
      crossOrigin={useCrossOrigin ? 'anonymous' : undefined}
      style={style}
      onError={() => {
        if (stage === 0) {
          if (corsFallback && corsFallback !== corsSrc) {
            setStage(1);
          } else if (interactive && !isLocal) {
            setStage(2);
          }
        } else if (stage === 1 && interactive && !isLocal) {
          setStage(2);
        }
      }}
    />
  );
}

const CollageRendererInner = React.forwardRef<HTMLDivElement, CollageRendererProps>(
  function CollageRenderer(
    {
      project,
      metrics,
      settings,
      localAssetUrls,
      scopeId,
      interactive = false,
      enableNativeDrag = true,
      selectedSlotId = null,
      dragOverSlotId = null,
      focusMode = 'off',
      selectionScale = 1,
      allowOverflow = false,
      overrideUrls,
      ambientBgDataUrlOverride,
      excludedSlotIds,
      onSelectSlot,
      onDoubleClickSlot,
      onDragStartSlot,
      onDragOverSlot,
      onDropSlot,
      onDragLeaveSlot,
    },
    ref,
  ) {
    const scopeSelector = `.collage-root[data-collage-id="${scopeId}"]`;
    const scopedCss = useMemo(
      () =>
        buildScopedCss(
          scopeSelector,
          project.globalStyle.customCss,
          project.items.map((item) => ({ slotId: item.slotId, css: item.customCss })),
        ),
      [scopeSelector, project.globalStyle.customCss, project.items],
    );

    const usedFontIdsKey = useMemo(() => {
      const ids = new Set<string>();
      ids.add(project.globalStyle.caption.fontFamily);
      ids.add(project.globalStyle.yearBadge.fontFamily);
      for (const item of project.items) {
        const slotFont = item.styleOverride.caption?.fontFamily;
        if (slotFont) ids.add(slotFont);
        const badgeFont = item.styleOverride.yearBadge?.fontFamily;
        if (badgeFont) ids.add(badgeFont);
      }
      return Array.from(ids).sort().join(',');
    }, [
      project.globalStyle.caption.fontFamily,
      project.globalStyle.yearBadge.fontFamily,
      project.items,
    ]);

    useEffect(() => {
      if (!usedFontIdsKey) return;
      ensureGoogleFontsLoaded(usedFontIdsKey.split(','));
    }, [usedFontIdsKey]);

    const visibleItems = project.items.slice(0, metrics.totalSlots);
    const canvasBg = project.globalStyle.background;
    const isAmbientBg = canvasBg.type === 'ambient-blur';

    const ambientSourceKey = useMemo(() => {
      if (!isAmbientBg || ambientBgDataUrlOverride) return '';
      return visibleItems
        .map((item) => {
          if (overrideUrls && overrideUrls[item.slotId]) {
            return `${item.slotId}:ov:${overrideUrls[item.slotId]!.slice(0, 64)}`;
          }
          const img = item.image;
          if (!img) return `${item.slotId}:none`;
          if (img.kind === 'local') {
            return `${item.slotId}:loc:${img.localAssetId ?? ''}`;
          }
          if (img.kind === 'tmdb' && img.filePath) {
            return `${item.slotId}:tmdb:${img.filePath}`;
          }
          return `${item.slotId}:rem:${img.url}`;
        })
        .join('|');
    }, [isAmbientBg, ambientBgDataUrlOverride, visibleItems, overrideUrls]);

    const [ambientBgStyle, setAmbientBgStyle] = useState<{ dataUrl: string | null; cssFallback: string | null }>({
      dataUrl: null,
      cssFallback: null,
    });

    useEffect(() => {
      if (!isAmbientBg || ambientBgDataUrlOverride) {
        setAmbientBgStyle({ dataUrl: null, cssFallback: null });
        return;
      }

      let cancelled = false;
      const fallbackHex = canvasBg.color || '#101012';
      const blurAmount = canvasBg.ambientBlur ?? 65;
      const saturationPct = canvasBg.ambientSaturation ?? 120;
      const brightnessPct = canvasBg.ambientBrightness ?? 55;
      const ambientAlgorithm = canvasBg.ambientAlgorithm ?? 'balanced';

      const entries: Array<{ slotId: string; src: string; fallbackSrc?: string; isLocal?: boolean }> = [];
      for (const item of visibleItems) {
        if (overrideUrls && overrideUrls[item.slotId]) {
          entries.push({ slotId: item.slotId, src: overrideUrls[item.slotId]!, isLocal: true });
          continue;
        }
        const img = item.image;
        if (!img) continue;
        if (img.kind === 'local') {
          const src =
            (img.localAssetId && localAssetUrls[img.localAssetId]) || img.embeddedDataUrl || null;
          if (src) entries.push({ slotId: item.slotId, src, isLocal: true });
        } else if (img.kind === 'tmdb' && img.filePath) {
          // Usa w185 con fallback w342 e crossOrigin='anonymous'
          entries.push({
            slotId: item.slotId,
            src: buildTmdbImageUrl(img.filePath, 'w185'),
            fallbackSrc: buildTmdbImageUrl(img.filePath, 'w342'),
          });
        } else if (img.url) {
          entries.push({ slotId: item.slotId, src: img.url });
        }
      }

      (async () => {
        const colorResults = await extractDominantColorsBatch(entries, 4, ambientAlgorithm);
        if (cancelled) return;
        const hexMap: Record<string, string | null> = {};
        for (const [slotId, info] of Object.entries(colorResults)) {
          hexMap[slotId] = info ? info.hex : null;
        }
        const slotIds = visibleItems.map((i) => i.slotId);
        const rawGrid = buildAmbientColorGrid(slotIds, metrics.cols, metrics.rows, hexMap, fallbackHex);
        const tunedGrid = rawGrid.map((c) => tuneAmbientHex(c, saturationPct, brightnessPct));
        const cssFallback = buildAmbientCssBackground(
          tunedGrid,
          metrics.cols,
          metrics.rows,
          fallbackHex,
        );
        const dataUrl = await renderAmbientBgDataUrl({
          cols: metrics.cols,
          rows: metrics.rows,
          colors: rawGrid,
          fallbackHex,
          blurAmount,
          saturationPct,
          brightnessPct,
          aspectRatio: metrics.canvasWidth / Math.max(1, metrics.canvasHeight),
        });
        if (cancelled) return;
        setAmbientBgStyle({ dataUrl, cssFallback });
      })();

      return () => {
        cancelled = true;
      };
    }, [
      isAmbientBg,
      ambientBgDataUrlOverride,
      ambientSourceKey,
      canvasBg.color,
      canvasBg.ambientBlur,
      canvasBg.ambientSaturation,
      canvasBg.ambientBrightness,
      canvasBg.ambientAlgorithm,
      metrics.cols,
      metrics.rows,
      metrics.canvasWidth,
      metrics.canvasHeight,
      localAssetUrls,
    ]);

    const { lastRowStartIndex, offsetPx: lastRowOffsetPx } = computeLastRowOffsetPx(
      visibleItems.length,
      metrics.cols,
      metrics.slotWidth,
      metrics.gapXPx,
      project.grid.lastRowAlign ?? 'start',
    );
    const emptyCellsCount =
      lastRowOffsetPx > 0
        ? Math.max(0, metrics.totalSlots - Math.ceil(visibleItems.length / metrics.cols) * metrics.cols)
        : Math.max(0, metrics.totalSlots - visibleItems.length);
    const emptyRadiusPx = resolveRadiusPx(
      project.globalStyle.border.radius,
      project.globalStyle.border.radiusUnit,
      metrics.slotHeight,
    );
    const invScale =
      interactive && Number.isFinite(selectionScale) && selectionScale > 0
        ? Math.min(20, Math.max(0.35, Number((1 / selectionScale).toFixed(3))))
        : 1;
    const isDenseDom =
      interactive &&
      (metrics.totalSlots >= 48 || Math.max(metrics.canvasWidth, metrics.canvasHeight) > 4096);
    const rootClassName = [
      'collage-root',
      isDenseDom ? 'is-dense-dom' : '',
      interactive && selectedSlotId ? 'has-selection' : '',
      interactive && focusMode === 'dim' ? 'focus-dim' : '',
      interactive && focusMode === 'blur' ? 'focus-blur' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const activeAmbientUrl = ambientBgDataUrlOverride ?? ambientBgStyle.dataUrl;
    const rootStyle: React.CSSProperties = {
      width: `${metrics.canvasWidth}px`,
      height: `${metrics.canvasHeight}px`,
      padding: spacingToCss(metrics.outerPaddingPx),
      ...(isAmbientBg && activeAmbientUrl
        ? {
            backgroundColor: canvasBg.color || '#101012',
            backgroundImage: `url("${activeAmbientUrl}")`,
            backgroundPosition: 'center',
            backgroundSize: 'cover',
            backgroundRepeat: 'no-repeat',
          }
        : {
            background:
              isAmbientBg && ambientBgStyle.cssFallback
                ? ambientBgStyle.cssFallback
                : backgroundToCss(canvasBg),
          }),
      ...(allowOverflow ? { overflow: 'visible' } : {}),
      ...(interactive ? ({ '--inv-scale': String(invScale) } as React.CSSProperties) : {}),
    };

    const previewDpr =
      interactive && typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const lodOptions = interactive
      ? { effectiveScale: selectionScale, totalSlots: metrics.totalSlots }
      : undefined;

    return (
      <>
        {scopedCss && <style>{scopedCss}</style>}
        <div
          ref={ref}
          className={rootClassName}
          data-collage-id={scopeId}
          data-render-engine="dom"
          style={rootStyle}
        >
          <div
            className="collage-grid"
            style={{
              gridTemplateColumns: `repeat(${metrics.cols}, ${metrics.slotWidth}px)`,
              gridTemplateRows: `repeat(${metrics.rows}, ${metrics.rowHeight}px)`,
              columnGap: `${metrics.gapXPx}px`,
              rowGap: `${metrics.gapYPx}px`,
              justifyContent: 'center',
              alignContent: 'center',
            }}
          >
            {visibleItems.map((item, itemIndex) => {
              if (excludedSlotIds?.has(item.slotId)) {
                return (
                  <div
                    key={item.slotId}
                    className="collage-cell"
                    data-slot-cell={item.slotId}
                    style={{
                      width: `${metrics.slotWidth}px`,
                      height: `${metrics.rowHeight}px`,
                    }}
                    aria-hidden="true"
                  />
                );
              }

              const resolved = resolveSlotStyle(
                project.globalStyle,
                item.styleOverride,
                metrics.slotHeight,
              );
              const imgSrc = getPreviewImageSrc(
                item,
                settings,
                localAssetUrls,
                metrics.slotWidth,
                previewDpr,
                overrideUrls,
                lodOptions,
              );
              const borderWidth = resolved.border.style === 'none' ? 0 : resolved.border.width;
              const rawCaptionBase =
                resolved.captionText?.trim() ||
                item.tmdb?.title ||
                item.rawQuery ||
                item.image?.localFileName ||
                '';
              const { title: captionTitle, yearSuffix } = formatCaptionLabel(
                rawCaptionBase,
                item.tmdb?.releaseYear,
                resolved.caption.showYear,
              );
              const cap = resolved.caption;
              const fontSizePx = resolved.captionFontSizePx;
              const paddingYPx = resolved.captionPaddingYPx;
              const showCaption = cap.enabled && captionTitle.length > 0;

              const isSelected = interactive && selectedSlotId === item.slotId;
              const isDragOver = interactive && dragOverSlotId === item.slotId;

              const padX = Math.max(8, Math.round(fontSizePx * 0.6));
              const innerFadePad =
                cap.placement === 'inside' && cap.bgMode === 'gradient'
                  ? Math.round(paddingYPx * 1.85 + fontSizePx * 0.55)
                  : paddingYPx;

              const insidePadding =
                cap.edge === 'top'
                  ? `${paddingYPx}px ${padX}px ${innerFadePad}px`
                  : `${innerFadePad}px ${padX}px ${paddingYPx}px`;

              const outsidePadding = `${Math.max(3, Math.round(paddingYPx * 0.55))}px ${Math.max(6, Math.round(fontSizePx * 0.4))}px`;

              const renderCaption = (mode: 'inside' | 'outside') => (
                <div
                  className={`collage-caption is-${mode} edge-${cap.edge}`}
                  style={{
                    fontFamily: captionFontFamilyToCss(cap.fontFamily),
                    fontWeight: captionFontWeightToCss(cap.fontWeight),
                    fontStyle: cap.italic ? 'italic' : 'normal',
                    textTransform: cap.uppercase ? 'uppercase' : 'none',
                    letterSpacing: cap.uppercase
                      ? '0.06em'
                      : cap.fontFamily === 'display' || cap.fontFamily === 'bebas-neue'
                        ? '0.02em'
                        : 'normal',
                    textAlign: cap.align,
                    fontSize: `${fontSizePx}px`,
                    color: cap.color,
                    background: captionBackgroundToCss(cap),
                    textShadow: captionTextShadowToCss(cap.textShadow),
                    padding: mode === 'inside' ? insidePadding : outsidePadding,
                    borderRadius: mode === 'outside' && cap.bgMode !== 'none' ? '6px' : undefined,
                  }}
                >
                  <div
                    className={`collage-caption-text ${cap.maxLines === 1 ? 'clamp-1' : 'clamp-2'}`}
                  >
                    {captionTitle}
                    {yearSuffix && <span className="collage-caption-year">{yearSuffix}</span>}
                  </div>
                </div>
              );

              const rowShift = itemIndex >= lastRowStartIndex ? lastRowOffsetPx : 0;
              const transformParts: string[] = [];
              if (rowShift !== 0) transformParts.push(`translateX(${rowShift}px)`);
              if (resolved.rotation !== 0) transformParts.push(`rotate(${resolved.rotation}deg)`);
              const cellTransform = transformParts.length > 0 ? transformParts.join(' ') : undefined;

              return (
                <div
                  key={item.slotId}
                  className={`collage-cell${isSelected ? ' is-selected' : ''}`}
                  data-slot-cell={item.slotId}
                  style={{
                    width: `${metrics.slotWidth}px`,
                    height: `${metrics.rowHeight}px`,
                    transform: cellTransform,
                  }}
                  onClick={
                    interactive && enableNativeDrag ? () => onSelectSlot?.(item.slotId) : undefined
                  }
                  onDoubleClick={interactive ? () => onDoubleClickSlot?.(item.slotId) : undefined}
                >
                  {metrics.extraTop > 0 && (
                    <div
                      className="collage-outside-band is-top"
                      style={{ height: `${metrics.extraTop}px` }}
                    >
                      {showCaption &&
                        cap.placement === 'outside' &&
                        cap.edge === 'top' &&
                        renderCaption('outside')}
                    </div>
                  )}

                  <div
                    data-slot-id={item.slotId}
                    data-has-shadow={
                      resolved.shadow !== 'none' && resolved.shadow !== 'inset' ? 'true' : undefined
                    }
                    className={[
                      'collage-slot',
                      interactive ? 'interactive' : '',
                      isSelected ? 'selected' : '',
                      isDragOver ? 'drag-over' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    draggable={interactive && enableNativeDrag}
                    onDragStart={
                      interactive && enableNativeDrag
                        ? (e) => onDragStartSlot?.(item.slotId, e)
                        : undefined
                    }
                    onDragOver={
                      interactive && enableNativeDrag
                        ? (e) => onDragOverSlot?.(item.slotId, e)
                        : undefined
                    }
                    onDrop={
                      interactive && enableNativeDrag
                        ? (e) => onDropSlot?.(item.slotId, e)
                        : undefined
                    }
                    onDragLeave={
                      interactive && enableNativeDrag ? () => onDragLeaveSlot?.() : undefined
                    }
                    style={{
                      width: '100%',
                      height: `${metrics.slotHeight}px`,
                      background: backgroundToCss(resolved.slotBackground),
                      padding: spacingToCss(resolved.slotPaddingPx),
                      border:
                        borderWidth > 0
                          ? `${borderWidth}px ${resolved.border.style} ${borderColorToCss(resolved.border.color, resolved.border.opacity ?? 1)}`
                          : 'none',
                      borderRadius: radiusToCss(resolved.borderRadiusPx),
                      boxShadow: shadowToCss(resolved.shadow),
                      opacity: resolved.opacity,
                    }}
                  >
                    <div className="collage-img-wrap">
                      {imgSrc ? (
                        <PosterImage
                          src={imgSrc}
                          fallbackSrc={
                            !overrideUrls && item.image?.kind === 'tmdb' && item.image.filePath
                              ? item.image.previewUrl ||
                                buildTmdbImageUrl(item.image.filePath, 'w780')
                              : null
                          }
                          alt={captionTitle || 'Locandina film'}
                          isLocal={item.image?.kind === 'local'}
                          interactive={interactive}
                          style={{
                            objectFit: resolved.objectFit,
                            objectPosition: resolved.objectPosition,
                            transform: resolved.zoom !== 1 ? `scale(${resolved.zoom})` : undefined,
                          }}
                        />
                      ) : (
                        <div className="collage-placeholder">
                          {item.status === 'skipped' ? (
                            <SkipForward size={Math.max(24, Math.min(48, metrics.slotWidth * 0.14))} />
                          ) : (
                            <Film size={Math.max(24, Math.min(48, metrics.slotWidth * 0.14))} />
                          )}
                          <span style={{ fontSize: `${Math.max(12, Math.min(26, metrics.slotWidth * 0.055))}px` }}>
                            {item.rawQuery || (item.status === 'skipped' ? 'Saltato' : 'Slot vuoto')}
                          </span>
                        </div>
                      )}
                    </div>

                    {showCaption && cap.placement === 'inside' && renderCaption('inside')}

                    {resolved.yearBadge.enabled && (() => {
                      const yb = resolved.yearBadge;
                      const formatted = formatYearBadgeText(
                        item.tmdb?.releaseYear,
                        yb.format,
                        yb.parentheses,
                      );
                      if (!formatted) return null;
                      const align = getYearBadgeAlignment(yb.position);
                      const bgCss =
                        yb.bgOpacity > 0 ? hexToRgba(yb.bgColor, yb.bgOpacity) : 'transparent';
                      const textCss = hexToRgba(yb.color, yb.textOpacity);
                      const baseFontStyle: React.CSSProperties = {
                        fontFamily: captionFontFamilyToCss(yb.fontFamily),
                        fontWeight: captionFontWeightToCss(yb.fontWeight),
                        fontStyle: yb.italic ? 'italic' : 'normal',
                        fontSize: `${resolved.yearBadgeFontSizePx}px`,
                        letterSpacing: `${yb.letterSpacing}em`,
                        color: textCss,
                        lineHeight: 1.05,
                        textAlign: 'center',
                      };

                      if (align.fullSlot) {
                        return (
                          <div
                            className="collage-year-badge is-full-slot"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              zIndex: 3,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: bgCss,
                              pointerEvents: 'none',
                            }}
                          >
                            <div
                              style={{
                                ...baseFontStyle,
                                transform: yb.rotation === 90 ? 'rotate(-90deg)' : undefined,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatted.lines.map((line, li) => (
                                <div key={li}>{line}</div>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      const posStyle: React.CSSProperties = {
                        position: 'absolute',
                        zIndex: 3,
                        pointerEvents: 'none',
                        padding: `${resolved.yearBadgePaddingYPx}px ${resolved.yearBadgePaddingXPx}px`,
                        borderRadius: `${resolved.yearBadgeRadiusPx}px`,
                        background: bgCss,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        ...baseFontStyle,
                      };

                      const tx: string[] = [];
                      if (align.vertical === 'top') {
                        posStyle.top = `${resolved.yearBadgeOffsetYPx}px`;
                      } else if (align.vertical === 'bottom') {
                        posStyle.bottom = `${resolved.yearBadgeOffsetYPx}px`;
                      } else {
                        posStyle.top = '50%';
                        tx.push('translateY(-50%)');
                      }

                      if (align.horizontal === 'left') {
                        posStyle.left = `${resolved.yearBadgeOffsetXPx}px`;
                      } else if (align.horizontal === 'right') {
                        posStyle.right = `${resolved.yearBadgeOffsetXPx}px`;
                      } else {
                        posStyle.left = '50%';
                        tx.push('translateX(-50%)');
                      }

                      if (yb.rotation === 90) {
                        tx.push('rotate(-90deg)');
                      }
                      if (tx.length > 0) {
                        posStyle.transform = tx.join(' ');
                      }

                      return (
                        <div className="collage-year-badge" style={posStyle}>
                          {formatted.lines.map((line, li) => (
                            <div key={li} style={{ whiteSpace: 'nowrap' }}>
                              {line}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {metrics.extraBottom > 0 && (
                    <div
                      className="collage-outside-band is-bottom"
                      style={{ height: `${metrics.extraBottom}px` }}
                    >
                      {showCaption &&
                        cap.placement === 'outside' &&
                        cap.edge === 'bottom' &&
                        renderCaption('outside')}
                    </div>
                  )}
                </div>
              );
            })}

            {interactive &&
              Array.from({ length: emptyCellsCount }).map((_, idx) => (
                <div
                  key={`empty_${idx}`}
                  className="collage-cell"
                  aria-hidden="true"
                  style={{
                    width: `${metrics.slotWidth}px`,
                    height: `${metrics.rowHeight}px`,
                  }}
                >
                  {metrics.extraTop > 0 && (
                    <div style={{ height: `${metrics.extraTop}px`, flexShrink: 0 }} />
                  )}
                  <div
                    className="collage-slot"
                    style={{
                      width: '100%',
                      height: `${metrics.slotHeight}px`,
                      border: '1px dashed rgba(255,255,255,0.09)',
                      borderRadius: radiusToCss(emptyRadiusPx),
                      background: 'rgba(255,255,255,0.015)',
                    }}
                  />
                </div>
              ))}
          </div>
        </div>
      </>
    );
  },
);

export const CollageRenderer = React.memo(CollageRendererInner);

