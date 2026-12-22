import React, { useMemo } from 'react';
import { Film, SkipForward } from 'lucide-react';
import { buildTmdbImageUrl } from '../api/tmdb.ts';
import type { GridMetrics } from '../domain/layout.ts';
import {
  backgroundToCss,
  buildScopedCss,
  radiusToCss,
  resolveSlotStyle,
  shadowToCss,
  spacingToCss,
} from '../domain/styles.ts';
import type { AppSettings, Project, SlotItem } from '../domain/types.ts';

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
  overrideUrls?: Record<string, string>; // usato dall'export PNG con data URL hydrated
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
  overrideUrls?: Record<string, string>,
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
    if (settings.previewQuality === 'original') {
      return buildTmdbImageUrl(img.filePath, 'original');
    }
    return img.previewUrl || buildTmdbImageUrl(img.filePath, 'w780');
  }
  return img.url || null;
}

export const CollageRenderer = React.forwardRef<HTMLDivElement, CollageRendererProps>(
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
      overrideUrls,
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
          project.globalStyle.customCssEnabled,
        ),
      [
        scopeSelector,
        project.globalStyle.customCss,
        project.globalStyle.customCssEnabled,
        project.items,
      ],
    );

    const visibleItems = project.items.slice(0, metrics.totalSlots);
    const emptyCellsCount = Math.max(0, metrics.totalSlots - visibleItems.length);

    return (
      <>
        {scopedCss && <style>{scopedCss}</style>}
        <div
          ref={ref}
          className="collage-root"
          data-collage-id={scopeId}
          style={{
            width: `${metrics.canvasWidth}px`,
            height: `${metrics.canvasHeight}px`,
            padding: spacingToCss(project.globalStyle.outerPadding),
            background: backgroundToCss(project.globalStyle.background),
          }}
        >
          <div
            className="collage-grid"
            style={{
              gridTemplateColumns: `repeat(${metrics.cols}, ${metrics.slotWidth}px)`,
              gridTemplateRows: `repeat(${metrics.rows}, ${metrics.slotHeight}px)`,
              columnGap: `${project.globalStyle.gapX}px`,
              rowGap: `${project.globalStyle.gapY}px`,
              justifyContent: 'center',
              alignContent: 'center',
            }}
          >
            {visibleItems.map((item) => {
              if (excludedSlotIds?.has(item.slotId)) {
                return (
                  <div
                    key={item.slotId}
                    className="collage-slot"
                    data-slot-id={item.slotId}
                    aria-hidden="true"
                  />
                );
              }

              const resolved = resolveSlotStyle(project.globalStyle, item.styleOverride);
              const imgSrc = getPreviewImageSrc(item, settings, localAssetUrls, overrideUrls);
              const borderWidth = resolved.border.style === 'none' ? 0 : resolved.border.width;
              const captionText =
                resolved.captionText?.trim() ||
                item.tmdb?.title ||
                item.rawQuery ||
                item.image?.localFileName ||
                '';
              const yearSuffix =
                resolved.caption.showYear && item.tmdb?.releaseYear
                  ? ` (${item.tmdb.releaseYear})`
                  : '';

              const isSelected = interactive && selectedSlotId === item.slotId;
              const isDragOver = interactive && dragOverSlotId === item.slotId;

              return (
                <div
                  key={item.slotId}
                  data-slot-id={item.slotId}
                  className={[
                    'collage-slot',
                    interactive ? 'interactive' : '',
                    isSelected ? 'selected' : '',
                    isDragOver ? 'drag-over' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  draggable={interactive && enableNativeDrag}
                  onClick={interactive && enableNativeDrag ? () => onSelectSlot?.(item.slotId) : undefined}
                  onDoubleClick={interactive ? () => onDoubleClickSlot?.(item.slotId) : undefined}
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
                    background: backgroundToCss(resolved.slotBackground),
                    padding: spacingToCss(resolved.slotPadding),
                    border:
                      borderWidth > 0
                        ? `${borderWidth}px ${resolved.border.style} ${resolved.border.color}`
                        : 'none',
                    borderRadius: radiusToCss(resolved.border.radius),
                    boxShadow: shadowToCss(resolved.shadow),
                    opacity: resolved.opacity,
                    transform: resolved.rotation !== 0 ? `rotate(${resolved.rotation}deg)` : undefined,
                  }}
                >
                  {resolved.caption.enabled && resolved.caption.position === 'top' && captionText && (
                    <div
                      className="collage-caption"
                      style={{
                        fontSize: `${resolved.caption.fontSize}px`,
                        color: resolved.caption.color,
                        background: resolved.caption.background,
                      }}
                    >
                      {captionText}
                      {yearSuffix}
                    </div>
                  )}

                  <div className="collage-img-wrap">
                    {imgSrc ? (
                      <img
                        className="collage-img"
                        src={imgSrc}
                        alt={captionText || 'Locandina film'}
                        crossOrigin={item.image?.kind === 'local' ? undefined : 'anonymous'}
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

                    {resolved.caption.enabled &&
                      resolved.caption.position === 'overlay-bottom' &&
                      captionText && (
                        <div
                          className="collage-caption overlay-bottom"
                          style={{
                            fontSize: `${resolved.caption.fontSize}px`,
                            color: resolved.caption.color,
                            background: resolved.caption.background,
                          }}
                        >
                          {captionText}
                          {yearSuffix}
                        </div>
                      )}
                  </div>

                  {resolved.caption.enabled &&
                    resolved.caption.position === 'bottom' &&
                    captionText && (
                      <div
                        className="collage-caption"
                        style={{
                          fontSize: `${resolved.caption.fontSize}px`,
                          color: resolved.caption.color,
                          background: resolved.caption.background,
                        }}
                      >
                        {captionText}
                        {yearSuffix}
                      </div>
                    )}
                </div>
              );
            })}

            {interactive &&
              Array.from({ length: emptyCellsCount }).map((_, idx) => (
                <div
                  key={`empty_${idx}`}
                  className="collage-slot"
                  aria-hidden="true"
                  style={{
                    border: '1px dashed rgba(255,255,255,0.09)',
                    borderRadius: radiusToCss(project.globalStyle.border.radius),
                    background: 'rgba(255,255,255,0.015)',
                  }}
                />
              ))}
          </div>
        </div>
      </>
    );
  },
);
