import { useState } from 'react';
import { CollageViewport } from './components/CollageViewport.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { ImagePickerModal } from './components/ImagePickerModal.tsx';
import { LeftSidebar, type SidebarTab } from './components/LeftSidebar.tsx';
import { RightInspector } from './components/RightInspector.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import { StudioProvider, useStudio } from './state/studioContext.tsx';

function ToastHost() {
  const { state } = useStudio();
  if (!state.toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 44,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        maxWidth: 'min(520px, calc(100vw - 32px))',
        boxShadow: 'var(--shadow-float)',
      }}
      className={`notice ${state.toast.tone}`}
    >
      <span>{state.toast.message}</span>
    </div>
  );
}

function StudioShell() {
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('search');
  const [effectiveScale, setEffectiveScale] = useState(0.35);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <div className="studio-shell">
      <TopBar
        effectiveScale={effectiveScale}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="workspace">
        <LeftSidebar
          tab={sidebarTab}
          onTabChange={setSidebarTab}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <CollageViewport
          onEffectiveScaleChange={setEffectiveScale}
          onJumpToSearch={() => setSidebarTab('search')}
        />

        <RightInspector />
      </div>

      <ImagePickerModal />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <ToastHost />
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
