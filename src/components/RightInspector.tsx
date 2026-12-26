import { useEffect, useState } from 'react';
import { Image as ImageIcon, LayoutGrid, Paintbrush, RotateCcw } from 'lucide-react';
import { hasStyleOverride, resolveSlotStyle } from '../domain/styles.ts';
import type { BackgroundStyle, CaptionStyle, YearBadgeStyle } from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';
import { BackgroundSection } from './inspector/BackgroundSection.tsx';
import { CaptionSection } from './inspector/CaptionSection.tsx';
import { FrameShadowSection } from './inspector/FrameShadowSection.tsx';
import { FramingSection } from './inspector/FramingSection.tsx';
import { GridLayoutSection } from './inspector/GridLayoutSection.tsx';
import { YearBadgeSection } from './inspector/YearBadgeSection.tsx';

export type InspectorTab = 'grid' | 'style';

export interface InspectorJumpRequest {
  tab: InspectorTab;
  scope?: 'global' | 'slot';
  nonce: number;
}

interface RightInspectorProps {
  jumpRequest?: InspectorJumpRequest | null;
}

export function RightInspector({ jumpRequest }: RightInspectorProps) {
  const { state, metrics, selectedSlot, dispatch, openImagePickerForSlot } = useStudio();
  const [tab, setTab] = useState<InspectorTab>('grid');
  const [scope, setScope] = useState<'global' | 'slot'>('global');

  useEffect(() => {
    if (!jumpRequest) return;
    setTab(jumpRequest.tab);
    if (jumpRequest.scope) setScope(jumpRequest.scope);
  }, [jumpRequest]);

  const effectiveScope: 'global' | 'slot' = scope === 'slot' && selectedSlot ? 'slot' : 'global';
  const globalStyle = state.project.globalStyle;
  const grid = state.project.grid;

  const resolvedSelected = selectedSlot
    ? resolveSlotStyle(globalStyle, selectedSlot.styleOverride, metrics.slotHeight)
    : null;
  const slotHasOverride = selectedSlot ? hasStyleOverride(selectedSlot.styleOverride) : false;

  const updateBackground = (target: 'canvas' | 'slot', patch: Partial<BackgroundStyle>) => {
    if (target === 'canvas') {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { background: { ...globalStyle.background, ...patch } },
      });
      return;
    }
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { slotBackground: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { slotBackground: { ...globalStyle.slotBackground, ...patch } },
      });
    }
  };

  const activeSlotBg =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotBackground
      : globalStyle.slotBackground;
  const activeSlotPad =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotPadding
      : globalStyle.slotPadding;
  const activeSlotPadUnit =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.slotPaddingUnit
      : globalStyle.slotPaddingUnit;
  const activeBorder =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.border : globalStyle.border;
  const activeShadow =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.shadow : globalStyle.shadow;
  const activeOpacity =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.opacity : globalStyle.opacity;
  const activeFit =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.objectFit
      : globalStyle.objectFit;
  const activePos =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.objectPosition
      : globalStyle.objectPosition;
  const activeCaption =
    effectiveScope === 'slot' && resolvedSelected ? resolvedSelected.caption : globalStyle.caption;
  const activeYearBadge =
    effectiveScope === 'slot' && resolvedSelected
      ? resolvedSelected.yearBadge
      : globalStyle.yearBadge;

  const yearMode: 'hidden' | 'inline' | 'badge' = activeYearBadge.enabled
    ? 'badge'
    : activeCaption.showYear
      ? 'inline'
      : 'hidden';

  const updateYearBadge = (patch: Partial<YearBadgeStyle>) => {
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { yearBadge: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { yearBadge: { ...globalStyle.yearBadge, ...patch } },
      });
    }
  };

  const updateCaptionPatch = (patch: Partial<CaptionStyle>) => {
    if (effectiveScope === 'slot' && selectedSlot) {
      dispatch({
        type: 'UPDATE_SLOT_OVERRIDE',
        slotId: selectedSlot.slotId,
        patch: { caption: patch },
      });
    } else {
      dispatch({
        type: 'UPDATE_GLOBAL_STYLE',
        patch: { caption: { ...globalStyle.caption, ...patch } },
      });
    }
  };

  return (
    <aside className="inspector" aria-label="Pannello impaginazione e aspetto">
      <div className="panel-tabs cols-2" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'grid'}
          className={`panel-tab ${tab === 'grid' ? 'active' : ''}`}
          onClick={() => setTab('grid')}
        >
          <LayoutGrid size={13} />
          <span>Impaginazione</span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'style'}
          className={`panel-tab ${tab === 'style' ? 'active' : ''}`}
          onClick={() => setTab('style')}
        >
          <Paintbrush size={13} />
          <span>Aspetto</span>
        </button>
      </div>

      <div className="panel-body scroller">
        {tab === 'grid' && (
          <GridLayoutSection
            grid={grid}
            globalStyle={globalStyle}
            metrics={metrics}
            itemCount={state.project.items.length}
            dispatch={dispatch}
          />
        )}

        {tab === 'style' && (
          <>
            <div className="scope-bar" role="group" aria-label="Ambito aspetto">
              <button
                type="button"
                className={`scope-btn ${effectiveScope === 'global' ? 'active' : ''}`}
                onClick={() => setScope('global')}
              >
                Tutta la tela
              </button>
              <button
                type="button"
                className={`scope-btn ${effectiveScope === 'slot' ? 'active' : ''}`}
                disabled={!selectedSlot}
                onClick={() => setScope('slot')}
              >
                Locandina{slotHasOverride ? ' · ritoccata' : ''}
              </button>
            </div>

            {effectiveScope === 'slot' && selectedSlot && (
              <div className="slot-scope-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    openImagePickerForSlot(
                      selectedSlot.slotId,
                      selectedSlot.tmdb
                        ? 'tmdb'
                        : selectedSlot.image?.kind === 'remote'
                          ? 'remote'
                          : 'local',
                    )
                  }
                >
                  <ImageIcon size={13} />
                  <span>Cambia locandina</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    dispatch({ type: 'RESET_SLOT_OVERRIDE', slotId: selectedSlot.slotId })
                  }
                >
                  <RotateCcw size={12} />
                  <span>Ripristina stile comune</span>
                </button>
              </div>
            )}

            <BackgroundSection
              effectiveScope={effectiveScope}
              globalStyle={globalStyle}
              selectedSlot={selectedSlot}
              activeSlotBg={activeSlotBg}
              activeSlotPad={activeSlotPad}
              activeSlotPadUnit={activeSlotPadUnit}
              metrics={metrics}
              updateBackground={updateBackground}
              dispatch={dispatch}
            />

            <FrameShadowSection
              effectiveScope={effectiveScope}
              globalStyle={globalStyle}
              selectedSlot={selectedSlot}
              activeBorder={activeBorder}
              activeShadow={activeShadow}
              activeOpacity={activeOpacity}
              metrics={metrics}
              dispatch={dispatch}
            />

            <FramingSection
              effectiveScope={effectiveScope}
              selectedSlot={selectedSlot}
              activeFit={activeFit}
              activePos={activePos}
              slotZoom={resolvedSelected?.zoom ?? 1}
              slotRotation={resolvedSelected?.rotation ?? 0}
              dispatch={dispatch}
            />

            <CaptionSection
              effectiveScope={effectiveScope}
              globalStyle={globalStyle}
              selectedSlot={selectedSlot}
              activeCaption={activeCaption}
              metrics={metrics}
              dispatch={dispatch}
            />

            <YearBadgeSection
              activeCaption={activeCaption}
              activeYearBadge={activeYearBadge}
              yearMode={yearMode}
              metrics={metrics}
              updateCaptionPatch={updateCaptionPatch}
              updateYearBadge={updateYearBadge}
            />
          </>
        )}
      </div>
    </aside>
  );
}
