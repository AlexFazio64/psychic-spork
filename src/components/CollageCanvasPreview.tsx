import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { buildTmdbImageUrl } from '../api/tmdb.ts';
import { buildAmbientColorGrid } from '../domain/colorSort.ts';
import { ensureGoogleFontsLoaded } from '../domain/fonts.ts';
import type { GridMetrics } from '../domain/layout.ts';
import { computeCanvasAffineMatrix, isIdentityAffine } from '../domain/transform.ts';
import type { AppSettings, Project } from '../domain/types.ts';
import {
  drawSingleSlot,
  drawSlotHighlight,
  renderCollageScene,
  type AnyCanvas2DContext,
} from '../rendering/canvasScene.ts';
import {
  computeSlotGeometries,
  computeVisibleCanvasBounds,
  hitTestSlot,
  intersectsBounds,
  screenToCanvasPoint,
  type Point2D,
} from '../rendering/hitTest.ts';
import {
  computeSafeBaseMaxWidth,
  getDeviceVramBudget,
  PreviewImageCache,
  selectBaseTmdbSize,
  selectZoomTmdbSize,
} from '../rendering/imageBitmapCache.ts';
import { onEmptyPosterVariantChange } from '../storage/emptyPosterIcons.ts';
import {
  extractDominantColorsBatch,
  renderAmbientBgBitmap,
} from '../workers/imageWorkerClient.ts';

export interface CollageCanvasPreviewHandle {
  setCamera: (pan: Point2D, scale: number, interacting: boolean) => void;
  hitTest: (stageX: number, stageY: number, updateHover?: boolean) => string | null;
  clearHover: () => void;
}

interface CollageCanvasPreviewProps {
  project: Project;
  metrics: GridMetrics;
  settings: AppSettings;
  localAssetUrls: Record<string, string>;
  stageWidth: number;
  stageHeight: number;
  initialPan: Point2D;
  initialScale: number;
  selectedSlotId?: string | null;
  focusMode?: 'off' | 'dim' | 'blur';
  onHoverSlotChange?: (slotId: string | null) => void;
}

function safeGet2dContext(
  canvas: HTMLCanvasElement | OffscreenCanvas,
): AnyCanvas2DContext | null {
  try {
    return canvas.getContext('2d') as AnyCanvas2DContext | null;
  } catch {
    return null;
  }
}

function createSceneCacheCanvas(
  width: number,
  height: number,
): HTMLCanvasElement | OffscreenCanvas | null {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      return new OffscreenCanvas(safeW, safeH);
    } catch {
      // fallback to HTMLCanvasElement
    }
  }
  if (typeof document === 'undefined') return null;
  const el = document.createElement('canvas');
  el.width = safeW;
  el.height = safeH;
  return el;
}

function closeBitmap(bitmap: ImageBitmap | null): void {
  if (!bitmap) return;
  try {
    bitmap.close();
  } catch {
    // ignore already closed
  }
}

const CollageCanvasPreviewInner = React.forwardRef<
  CollageCanvasPreviewHandle,
  CollageCanvasPreviewProps
>(function CollageCanvasPreview(
  {
    project,
    metrics,
    settings,
    localAssetUrls,
    stageWidth,
    stageHeight,
    initialPan,
    initialScale,
    selectedSlotId = null,
    focusMode = 'off',
    onHoverSlotChange,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const budgetRef = useRef(getDeviceVramBudget());
  const cacheRef = useRef<PreviewImageCache | null>(null);
  const sceneCacheRef = useRef<HTMLCanvasElement | OffscreenCanvas | null>(null);
  const focusBlurCanvasRef = useRef<HTMLCanvasElement | OffscreenCanvas | null>(null);
  const sceneCacheScaleRef = useRef(1);
  const sceneCacheDirtyRef = useRef(true);
  const ambientBitmapRef = useRef<ImageBitmap | null>(null);

  const cameraRef = useRef<{ pan: Point2D; scale: number; interacting: boolean }>({
    pan: initialPan,
    scale: initialScale,
    interacting: false,
  });
  const hoveredSlotIdRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);

  const geometries = useMemo(
    () => computeSlotGeometries(project, metrics),
    [project, metrics],
  );
  const baseTmdbSize = useMemo(
    () => selectBaseTmdbSize(metrics.totalSlots, settings.previewQuality, budgetRef.current.tier),
    [metrics.totalSlots, settings.previewQuality],
  );

  // Initialize two-tier LRU bitmap cache once
  useEffect(() => {
    const budget = budgetRef.current;
    const cache = new PreviewImageCache({
      baseBudgetBytes: budget.baseBudgetBytes,
      hdBudgetBytes: budget.hdBudgetBytes,
      maxConcurrent: 6,
      baseMaxWidth: computeSafeBaseMaxWidth(metrics.totalSlots, budget.baseBudgetBytes),
      hdMaxWidth: budget.hdMaxWidth,
    });
    cacheRef.current = cache;
    return () => {
      cache.dispose();
      cacheRef.current = null;
      closeBitmap(ambientBitmapRef.current);
      ambientBitmapRef.current = null;
      sceneCacheRef.current = null;
      focusBlurCanvasRef.current = null;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Latest props ref for rAF drawer
  const latestRef = useRef({
    project,
    metrics,
    settings,
    localAssetUrls,
    stageWidth,
    stageHeight,
    selectedSlotId,
    focusMode,
    geometries,
    baseTmdbSize,
    onHoverSlotChange,
  });
  latestRef.current = {
    project,
    metrics,
    settings,
    localAssetUrls,
    stageWidth,
    stageHeight,
    selectedSlotId,
    focusMode,
    geometries,
    baseTmdbSize,
    onHoverSlotChange,
  };

  const rebuildSceneCache = useCallback(() => {
    const { project: proj, metrics: met, localAssetUrls: locals, geometries: geoms, baseTmdbSize: baseSz } =
      latestRef.current;
    const budget = budgetRef.current;
    const cache = cacheRef.current;
    if (!cache) return;

    const maxSide = Math.max(1, met.canvasWidth, met.canvasHeight);
    const cacheScale = Math.min(1, budget.maxSceneCacheSide / maxSide);
    const cacheW = Math.max(1, Math.round(met.canvasWidth * cacheScale));
    const cacheH = Math.max(1, Math.round(met.canvasHeight * cacheScale));

    let off = sceneCacheRef.current;
    if (!off || off.width !== cacheW || off.height !== cacheH) {
      off = createSceneCacheCanvas(cacheW, cacheH);
      sceneCacheRef.current = off;
    }
    if (!off) return;
    const offCtx = safeGet2dContext(off);
    if (!offCtx) return;

    offCtx.save();
    offCtx.setTransform(1, 0, 0, 1, 0, 0);
    offCtx.clearRect(0, 0, cacheW, cacheH);
    offCtx.scale(cacheScale, cacheScale);
    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = 'high';

    renderCollageScene(offCtx, proj, met, {
      getSlotImage: (_slotId, item) => cache.getBestDrawable(item, locals, baseSz, baseSz),
      geometries: geoms,
      ambientImage: ambientBitmapRef.current,
      interactive: true,
      showCheckerboard: true,
      selectedSlotId: null,
      hoveredSlotId: null,
      focusMode: 'off',
    });

    offCtx.restore();
    sceneCacheScaleRef.current = cacheScale;
    sceneCacheDirtyRef.current = false;
  }, []);

  const drawFrame = useCallback(() => {
    rafRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const {
      project: proj,
      metrics: met,
      settings: setts,
      localAssetUrls: locals,
      stageWidth: stW,
      stageHeight: stH,
      selectedSlotId: selId,
      focusMode: fMode,
      geometries: geoms,
      baseTmdbSize: baseSz,
    } = latestRef.current;

    if (stW <= 0 || stH <= 0) return;
    const ctx = safeGet2dContext(canvas);
    if (!ctx) return;

    const budget = budgetRef.current;
    const dpr = Math.min(
      budget.maxDpr,
      Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
    );
    const backingW = Math.max(1, Math.round(stW * dpr));
    const backingH = Math.max(1, Math.round(stH * dpr));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const { pan, scale, interacting } = cameraRef.current;
    if (sceneCacheDirtyRef.current && (!interacting || !sceneCacheRef.current)) {
      rebuildSceneCache();
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stW, stH);

    const affine = computeCanvasAffineMatrix(proj.globalStyle.transform);
    const hasTransform = !isIdentityAffine(affine);
    const applyCameraToCtx = (targetCtx: AnyCanvas2DContext) => {
      targetCtx.translate(stW / 2 + pan.x, stH / 2 + pan.y);
      targetCtx.scale(scale, scale);
      if (hasTransform) {
        targetCtx.transform(affine.a, affine.b, affine.c, affine.d, 0, 0);
      }
      targetCtx.translate(-met.canvasWidth / 2, -met.canvasHeight / 2);
    };

    // Subtle frame shadow painted directly in viewport space (zero 31MP GPU layer)
    ctx.save();
    applyCameraToCtx(ctx);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle =
      proj.globalStyle.background.type === 'transparent' ? 'rgba(0,0,0,0.01)' : '#0a0a0c';
    ctx.fillRect(0, 0, met.canvasWidth, met.canvasHeight);
    ctx.restore();

    const cache = cacheRef.current;
    const sceneCache = sceneCacheRef.current;
    const isZoomedPastSceneCache =
      scale * dpr > sceneCacheScaleRef.current * 1.12 && Boolean(cache);

    const drawMargin = Math.max(met.slotWidth, met.slotHeight) * 0.2;
    const visibleBounds = isZoomedPastSceneCache
      ? computeVisibleCanvasBounds(
          stW,
          stH,
          met.canvasWidth,
          met.canvasHeight,
          pan,
          scale,
          drawMargin,
          affine,
        )
      : null;

    let visibleCount = 0;
    if (visibleBounds) {
      for (const geom of geoms) {
        if (intersectsBounds(geom.aabb, visibleBounds)) visibleCount++;
      }
    }

    // Stay on crisp pass even during pan/pinch/wheel gestures when zoomed in (<= 32 visible slots)
    // so posters never drop down to low-res sceneCache mid-gesture.
    const needsCrispPass =
      Boolean(cache && visibleBounds) && (!interacting || visibleCount <= 32);

    if (needsCrispPass && cache && visibleBounds) {
      const zoomTmdbSize = selectZoomTmdbSize(
        met.slotWidth,
        scale,
        dpr,
        setts.previewQuality,
      );

      // Schedule HD LOD upgrades when gesture is settled, strictly bounded below hdBudgetBytes
      // so visible slots can NEVER evict each other in an LRU thrashing loop.
      if (!interacting) {
        const tightBounds = computeVisibleCanvasBounds(
          stW,
          stH,
          met.canvasWidth,
          met.canvasHeight,
          pan,
          scale,
          0,
          affine,
        );
        const viewCenterX = (tightBounds.minX + tightBounds.maxX) / 2;
        const viewCenterY = (tightBounds.minY + tightBounds.maxY) / 2;

        const estWidth =
          zoomTmdbSize === 'w185'
            ? 185
            : zoomTmdbSize === 'w342'
              ? 342
              : zoomTmdbSize === 'w780'
                ? Math.min(780, budget.hdMaxWidth)
                : budget.hdMaxWidth;
        const estBytesPerSlot = Math.max(1, estWidth * Math.round(estWidth * 1.55) * 4);
        const maxHdActive = Math.max(
          1,
          Math.min(
            budget.maxVisibleHdSlots,
            Math.floor((budget.hdBudgetBytes * 0.78) / estBytesPerSlot),
          ),
        );

        const candidates = geoms.filter((g) => intersectsBounds(g.aabb, tightBounds));
        candidates.sort((a, b) => {
          if (selId) {
            if (a.slotId === selId) return -1;
            if (b.slotId === selId) return 1;
          }
          const da = Math.hypot(a.cx - viewCenterX, a.cy - viewCenterY);
          const db = Math.hypot(b.cx - viewCenterX, b.cy - viewCenterY);
          return da - db;
        });

        const limit = Math.min(maxHdActive, candidates.length);
        for (let i = 0; i < limit; i++) {
          const geom = candidates[i]!;
          const item = proj.items[geom.itemIndex];
          if (!item) continue;
          cache.requestSlotImage(item, locals, 'hd', zoomTmdbSize, () => {
            if (rafRef.current === null) {
              rafRef.current = window.requestAnimationFrame(drawFrame);
            }
          });
        }
      }

      ctx.save();
      const selGeom = selId ? geoms.find((g) => g.slotId === selId) : undefined;
      const shouldBlurCrisp = fMode === 'blur' && Boolean(selGeom) && 'filter' in ctx;

      if (shouldBlurCrisp && selGeom) {
        let blurOff = focusBlurCanvasRef.current;
        const blurW = Math.max(1, Math.round(stW));
        const blurH = Math.max(1, Math.round(stH));
        if (!blurOff || blurOff.width !== blurW || blurOff.height !== blurH) {
          blurOff = createSceneCacheCanvas(blurW, blurH);
          focusBlurCanvasRef.current = blurOff;
        }
        const blurCtx = blurOff ? safeGet2dContext(blurOff) : null;
        if (blurOff && blurCtx) {
          blurCtx.save();
          blurCtx.setTransform(1, 0, 0, 1, 0, 0);
          blurCtx.clearRect(0, 0, blurW, blurH);
          applyCameraToCtx(blurCtx);
          blurCtx.beginPath();
          blurCtx.rect(0, 0, met.canvasWidth, met.canvasHeight);
          blurCtx.clip();
          blurCtx.imageSmoothingEnabled = true;
          blurCtx.imageSmoothingQuality = 'high';
          renderCollageScene(blurCtx, proj, met, {
            getSlotImage: (_slotId, item) => cache.getBestDrawable(item, locals, zoomTmdbSize, baseSz),
            geometries: geoms,
            visibleBounds,
            ambientImage: ambientBitmapRef.current,
            interactive: true,
            showCheckerboard: true,
            selectedSlotId: selId,
            hoveredSlotId: hoveredSlotIdRef.current,
            focusMode: 'off',
            skipSelectedOverlay: true,
            overlayScale: scale,
          });
          blurCtx.restore();

          ctx.save();
          ctx.filter = 'blur(3.5px)';
          ctx.drawImage(blurOff, 0, 0, stW, stH);
          ctx.filter = 'none';
          ctx.restore();
        }

        // Uniform dim scrim in transformed collage space matching sceneCache path
        applyCameraToCtx(ctx);
        ctx.beginPath();
        ctx.rect(0, 0, met.canvasWidth, met.canvasHeight);
        ctx.clip();
        ctx.fillStyle = 'rgba(8, 8, 10, 0.66)';
        ctx.fillRect(0, 0, met.canvasWidth, met.canvasHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const selectedItem = proj.items[selGeom.itemIndex];
        if (selectedItem && intersectsBounds(selGeom.aabb, visibleBounds)) {
          const img = cache.getBestDrawable(selectedItem, locals, zoomTmdbSize, baseSz);
          drawSingleSlot(ctx, proj, met, selectedItem, selGeom, img, true);
          drawSlotHighlight(ctx, proj, met, selectedItem, selGeom, scale, 'selected');
        }
        const hovId = hoveredSlotIdRef.current;
        const hovGeom =
          hovId && hovId !== selId ? geoms.find((g) => g.slotId === hovId) : undefined;
        if (hovGeom && intersectsBounds(hovGeom.aabb, visibleBounds)) {
          const hovItem = proj.items[hovGeom.itemIndex];
          if (hovItem) {
            drawSlotHighlight(ctx, proj, met, hovItem, hovGeom, scale, 'hover');
          }
        }
      } else {
        applyCameraToCtx(ctx);
        ctx.beginPath();
        ctx.rect(0, 0, met.canvasWidth, met.canvasHeight);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        renderCollageScene(ctx, proj, met, {
          getSlotImage: (_slotId, item) => cache.getBestDrawable(item, locals, zoomTmdbSize, baseSz),
          geometries: geoms,
          visibleBounds,
          ambientImage: ambientBitmapRef.current,
          interactive: true,
          showCheckerboard: true,
          selectedSlotId: selId,
          hoveredSlotId: hoveredSlotIdRef.current,
          focusMode: fMode,
          overlayScale: scale,
        });
      }
      ctx.restore();
    } else if (sceneCache) {
      // Fast 60-120fps single-blit path (works identically for flat & isometric/tilted collages!)
      ctx.save();
      applyCameraToCtx(ctx);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = interacting ? 'medium' : 'high';
      if (fMode === 'blur' && selId && 'filter' in ctx) {
        ctx.filter = 'blur(3.5px)';
        ctx.drawImage(sceneCache, 0, 0, met.canvasWidth, met.canvasHeight);
        ctx.filter = 'none';
      } else {
        ctx.drawImage(sceneCache, 0, 0, met.canvasWidth, met.canvasHeight);
      }

      // Overlay scrim + crisp selected/hover slot in collage coordinates
      const selGeom = selId ? geoms.find((g) => g.slotId === selId) : undefined;
      const hovId = hoveredSlotIdRef.current;
      const hovGeom = hovId && hovId !== selId ? geoms.find((g) => g.slotId === hovId) : undefined;

      if (selGeom && fMode !== 'off') {
        ctx.fillStyle = fMode === 'blur' ? 'rgba(8, 8, 10, 0.66)' : 'rgba(8, 8, 10, 0.6)';
        ctx.fillRect(0, 0, met.canvasWidth, met.canvasHeight);
      }

      if ((selGeom || hovGeom) && cache) {
        ctx.beginPath();
        ctx.rect(0, 0, met.canvasWidth, met.canvasHeight);
        ctx.clip();

        if (selGeom) {
          const item = proj.items[selGeom.itemIndex];
          if (item) {
            if (fMode !== 'off') {
              const img = cache.getBestDrawable(item, locals, baseSz, baseSz);
              drawSingleSlot(ctx, proj, met, item, selGeom, img, true);
            }
            drawSlotHighlight(ctx, proj, met, item, selGeom, scale, 'selected');
          }
        }
        if (hovGeom) {
          const item = proj.items[hovGeom.itemIndex];
          if (item) {
            drawSlotHighlight(ctx, proj, met, item, hovGeom, scale, 'hover');
          }
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }, [rebuildSceneCache]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null || typeof window === 'undefined') return;
    rafRef.current = window.requestAnimationFrame(drawFrame);
  }, [drawFrame]);

  useImperativeHandle(
    ref,
    () => ({
      setCamera(pan: Point2D, scale: number, interacting: boolean) {
        cameraRef.current = { pan, scale, interacting };
        scheduleDraw();
      },
      hitTest(stageX: number, stageY: number, updateHover = true): string | null {
        const {
          project: proj,
          metrics: met,
          geometries: geoms,
          selectedSlotId: selId,
          stageWidth: stW,
          stageHeight: stH,
        } = latestRef.current;
        const { pan, scale } = cameraRef.current;
        const affine = computeCanvasAffineMatrix(proj.globalStyle.transform);
        const pt = screenToCanvasPoint(
          stageX,
          stageY,
          stW,
          stH,
          met.canvasWidth,
          met.canvasHeight,
          pan,
          scale,
          affine,
        );
        const hit = hitTestSlot(pt.x, pt.y, geoms, selId);
        if (updateHover && hoveredSlotIdRef.current !== hit) {
          hoveredSlotIdRef.current = hit;
          latestRef.current.onHoverSlotChange?.(hit);
          scheduleDraw();
        }
        return hit;
      },
      clearHover() {
        if (hoveredSlotIdRef.current !== null) {
          hoveredSlotIdRef.current = null;
          latestRef.current.onHoverSlotChange?.(null);
          scheduleDraw();
        }
      },
    }),
    [scheduleDraw],
  );

  // Google Fonts: load and redraw once available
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
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      let cancelled = false;
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        sceneCacheDirtyRef.current = true;
        scheduleDraw();
      });
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [usedFontIdsKey, scheduleDraw]);

  // Ambient blur bitmap generation (Worker / OffscreenCanvas)
  const canvasBg = project.globalStyle.background;
  const isAmbientBg = canvasBg.type === 'ambient-blur';
  const ambientSourceKey = useMemo(() => {
    if (!isAmbientBg) return '';
    return project.items
      .slice(0, metrics.totalSlots)
      .map((item) => {
        const img = item.image;
        if (!img) return `${item.slotId}:none`;
        if (img.kind === 'local') return `${item.slotId}:loc:${img.localAssetId ?? ''}`;
        if (img.kind === 'tmdb' && img.filePath) return `${item.slotId}:tmdb:${img.filePath}`;
        return `${item.slotId}:rem:${img.url}`;
      })
      .join('|');
  }, [isAmbientBg, project.items, metrics.totalSlots]);

  useEffect(() => {
    if (!isAmbientBg) {
      if (ambientBitmapRef.current) {
        closeBitmap(ambientBitmapRef.current);
        ambientBitmapRef.current = null;
        sceneCacheDirtyRef.current = true;
        scheduleDraw();
      }
      return;
    }

    let cancelled = false;
    const fallbackHex = canvasBg.color || '#101012';
    const blurAmount = canvasBg.ambientBlur ?? 65;
    const saturationPct = canvasBg.ambientSaturation ?? 120;
    const brightnessPct = canvasBg.ambientBrightness ?? 55;
    const ambientAlgorithm = canvasBg.ambientAlgorithm ?? 'balanced';
    const visibleItems = project.items.slice(0, metrics.totalSlots);

    const entries: Array<{ slotId: string; src: string; fallbackSrc?: string; isLocal?: boolean }> = [];
    for (const item of visibleItems) {
      const img = item.image;
      if (!img) continue;
      if (img.kind === 'local') {
        const src =
          (img.localAssetId && localAssetUrls[img.localAssetId]) || img.embeddedDataUrl || null;
        if (src) entries.push({ slotId: item.slotId, src, isLocal: true });
      } else if (img.kind === 'tmdb' && img.filePath) {
        entries.push({
          slotId: item.slotId,
          src: buildTmdbImageUrl(img.filePath, 'w185'),
          fallbackSrc: buildTmdbImageUrl(img.filePath, 'w342'),
        });
      } else if (img.url) {
        entries.push({ slotId: item.slotId, src: img.url });
      }
    }

    void (async () => {
      const colorResults = await extractDominantColorsBatch(entries, 4, ambientAlgorithm);
      if (cancelled) return;
      const hexMap: Record<string, string | null> = {};
      for (const [slotId, info] of Object.entries(colorResults)) {
        hexMap[slotId] = info ? info.hex : null;
      }
      const rawGrid = buildAmbientColorGrid(
        visibleItems.map((i) => i.slotId),
        metrics.cols,
        metrics.rows,
        hexMap,
        fallbackHex,
      );
      const bitmap = await renderAmbientBgBitmap({
        cols: metrics.cols,
        rows: metrics.rows,
        colors: rawGrid,
        fallbackHex,
        blurAmount,
        saturationPct,
        brightnessPct,
        aspectRatio: metrics.canvasWidth / Math.max(1, metrics.canvasHeight),
      });
      if (cancelled) {
        closeBitmap(bitmap);
        return;
      }
      closeBitmap(ambientBitmapRef.current);
      ambientBitmapRef.current = bitmap;
      sceneCacheDirtyRef.current = true;
      scheduleDraw();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isAmbientBg,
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
    metrics.totalSlots,
    localAssetUrls,
    project.items,
    scheduleDraw,
  ]);

  // Queue base-tier bitmaps for all visible slots
  useEffect(() => {
    const cache = cacheRef.current;
    if (!cache) return;
    cache.setBaseMaxWidth(
      computeSafeBaseMaxWidth(metrics.totalSlots, budgetRef.current.baseBudgetBytes),
    );
    cache.clearFailedKeys();
    const visibleItems = project.items.slice(0, metrics.totalSlots);
    for (const item of visibleItems) {
      cache.requestSlotImage(item, localAssetUrls, 'base', baseTmdbSize, () => {
        sceneCacheDirtyRef.current = true;
        scheduleDraw();
      });
    }
    sceneCacheDirtyRef.current = true;
    scheduleDraw();
  }, [project, metrics, localAssetUrls, baseTmdbSize, scheduleDraw]);

  useEffect(() => {
    return onEmptyPosterVariantChange(() => {
      sceneCacheDirtyRef.current = true;
      scheduleDraw();
    });
  }, [scheduleDraw]);

  // Sync camera & redraw when viewport size, selection, transform, or focusMode changes
  useEffect(() => {
    if (!cameraRef.current.interacting) {
      cameraRef.current.pan = initialPan;
      cameraRef.current.scale = initialScale;
    }
    scheduleDraw();
  }, [
    initialPan,
    initialScale,
    stageWidth,
    stageHeight,
    selectedSlotId,
    focusMode,
    project.globalStyle.transform,
    scheduleDraw,
  ]);

  const rootClassName = [
    'collage-root',
    'collage-canvas-root',
    selectedSlotId ? 'has-selection' : '',
    focusMode === 'dim' ? 'focus-dim' : '',
    focusMode === 'blur' ? 'focus-blur' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClassName} data-render-engine="canvas2d">
      <canvas
        ref={canvasRef}
        className="collage-canvas-el"
        role="img"
        aria-label={`Anteprima collage: ${project.items.length} slot, griglia ${metrics.cols}×${metrics.rows}, ${metrics.canvasWidth}×${metrics.canvasHeight} px`}
      />
    </div>
  );
});

export const CollageCanvasPreview = React.memo(CollageCanvasPreviewInner);
