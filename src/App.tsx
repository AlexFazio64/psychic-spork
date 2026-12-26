import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, LayoutGrid, SlidersHorizontal, X } from 'lucide-react';
import { CollageViewport, type CanvasFocusMode } from './components/CollageViewport.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { ImagePickerModal } from './components/ImagePickerModal.tsx';
import { LeftSidebar, type SidebarTab } from './components/LeftSidebar.tsx';
import {
  RightInspector,
  type InspectorJumpRequest,
} from './components/RightInspector.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import { ViewportGuard } from './components/ViewportGuard.tsx';
import { getBatchCounts } from './domain/batch.ts';
import { StudioProvider, useStudio } from './state/studioContext.tsx';
import { useThemePreference } from './storage/theme.ts';

type MobilePane = 'films' | 'preview' | 'editor';

function ToastHost() {
  const { state, dispatch } = useStudio();
  if (!state.toast) return null;
  const dismiss = () => dispatch({ type: 'SET_TOAST', toast: null });
  return (
    <div
      role="status"
      aria-live="polite"
      className={`toast-host toast-tone-${state.toast.tone}`}
      onClick={dismiss}
    >
      <span className="toast-host-text">{state.toast.message}</span>
      <button
        type="button"
        className="toast-host-close"
        aria-label="Chiudi notifica"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
}

function StudioShell() {
  const { state } = useStudio();
  const theme = useThemePreference();
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('search');
  const [mobilePane, setMobilePane] = useState<MobilePane>('preview');
  const [inspectorJump, setInspectorJump] = useState<InspectorJumpRequest | null>(null);
  const [effectiveScale, setEffectiveScale] = useState(0.35);
  const [fullscreenNonce, setFullscreenNonce] = useState(0);
  const [scrollToSelectedNonce, setScrollToSelectedNonce] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [focusMode, setFocusMode] = useState<CanvasFocusMode>('off');
  const pendingCanvasScrollRef = useRef(false);

  const batchCounts = useMemo(
    () => getBatchCounts(state.project.batchQueue),
    [state.project.batchQueue],
  );
  const hasBatchAttention = batchCounts.pending + batchCounts.skipped > 0;

  // Trigger auto-scroll whenever the user returns to Locandine after selecting on the canvas (#18)
  useEffect(() => {
    if (!pendingCanvasScrollRef.current) return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 1024;
    const listVisible = sidebarTab === 'list' && (!isMobile || mobilePane === 'films');
    if (listVisible) {
      pendingCanvasScrollRef.current = false;
      setScrollToSelectedNonce((n) => n + 1);
    }
  }, [sidebarTab, mobilePane]);

  const handleSelectSlotFromCanvas = (slotId: string) => {
    if (!slotId) return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 1024;
    const listVisible = sidebarTab === 'list' && (!isMobile || mobilePane === 'films');
    if (listVisible) {
      pendingCanvasScrollRef.current = false;
      setScrollToSelectedNonce((n) => n + 1);
    } else {
      pendingCanvasScrollRef.current = true;
    }
  };

  const cycleFocusMode = () => {
    setFocusMode((prev) => (prev === 'off' ? 'dim' : prev === 'dim' ? 'blur' : 'off'));
  };

  return (
    <div className="studio-shell">
      <TopBar
        effectiveScale={effectiveScale}
        focusMode={focusMode}
        onCycleFocusMode={cycleFocusMode}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onToggleFullscreen={() => {
          setMobilePane('preview');
          setFullscreenNonce((n) => n + 1);
        }}
      />

      <div className="workspace" data-mobile-pane={mobilePane}>
        <LeftSidebar
          tab={sidebarTab}
          onTabChange={setSidebarTab}
          onOpenSettings={() => setSettingsOpen(true)}
          scrollToSelectedNonce={scrollToSelectedNonce}
        />

        <CollageViewport
          focusMode={focusMode}
          onCycleFocusMode={cycleFocusMode}
          onEffectiveScaleChange={setEffectiveScale}
          fullscreenRequestNonce={fullscreenNonce}
          onSelectSlotFromCanvas={handleSelectSlotFromCanvas}
          onJumpToSearch={() => {
            setSidebarTab('search');
            setMobilePane('films');
          }}
          onInspectSelectedSlot={() => {
            setInspectorJump({ tab: 'style', scope: 'slot', nonce: Date.now() });
            setMobilePane('editor');
          }}
        />

        <RightInspector jumpRequest={inspectorJump} />
      </div>

      <nav className="mobile-bottom-nav" aria-label="Navigazione studio">
        <button
          type="button"
          className={`mobile-nav-btn ${mobilePane === 'films' ? 'active' : ''}`}
          aria-current={mobilePane === 'films' ? 'page' : undefined}
          onClick={() => setMobilePane('films')}
        >
          <span className="mobile-nav-icon">
            <Layers size={18} />
            {state.project.items.length > 0 && (
              <span className={`mobile-nav-badge ${hasBatchAttention ? 'warn' : ''}`}>
                {state.project.items.length}
              </span>
            )}
            {state.project.items.length === 0 && hasBatchAttention && (
              <span className="mobile-nav-badge warn">
                {batchCounts.pending + batchCounts.skipped}
              </span>
            )}
          </span>
          <span>Locandine</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${mobilePane === 'preview' ? 'active' : ''}`}
          aria-current={mobilePane === 'preview' ? 'page' : undefined}
          onClick={() => setMobilePane('preview')}
        >
          <LayoutGrid size={18} />
          <span>Tela</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${mobilePane === 'editor' ? 'active' : ''}`}
          aria-current={mobilePane === 'editor' ? 'page' : undefined}
          onClick={() => setMobilePane('editor')}
        >
          <SlidersHorizontal size={18} />
          <span>Aspetto</span>
        </button>
      </nav>

      <ImagePickerModal />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        themePreference={theme.preference}
        systemTheme={theme.systemScheme}
        onThemePreferenceChange={theme.setPreference}
      />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <ToastHost />
      <ViewportGuard />
    </div>
  );
}

export function App() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}

export default App;
