import React, { useEffect, useRef, useState } from 'react';
import {
  CircleHelp,
  Copy,
  Download,
  FileJson,
  Focus,
  FolderPlus,
  Maximize2,
  Menu,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudio } from '../state/studioContext.tsx';
import {
  estimateEmbeddedLocalAssetsBytes,
  exportProjectToJson,
  importProjectFromJson,
  triggerTextDownload,
} from '../storage/projectIo.ts';
import { formatBytes } from '../storage/indexedDb.ts';
import { BrandLogo } from './BrandLogo.tsx';
import type { CanvasFocusMode } from './CollageViewport.tsx';
import { TmdbAttribution } from './TmdbAttribution.tsx';

interface TopBarProps {
  effectiveScale: number;
  focusMode: CanvasFocusMode;
  onCycleFocusMode: () => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
  onOpenOnboarding: () => void;
  onToggleFullscreen: () => void;
}

export function TopBar({
  effectiveScale,
  focusMode,
  onCycleFocusMode,
  onOpenSettings,
  onOpenExport,
  onOpenOnboarding,
  onToggleFullscreen,
}: TopBarProps) {
  const {
    state,
    metrics,
    dispatch,
    notify,
    createNewProject,
    switchProject,
    duplicateActiveProject,
    deleteActiveProject,
    applyImportedProject,
  } = useStudio();

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.project.name);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRenameDraft, setDrawerRenameDraft] = useState(state.project.name);
  const [jsonDialogOpen, setJsonDialogOpen] = useState(false);
  const [embedAssets, setEmbedAssets] = useState(false);
  const [embedEstimate, setEmbedEstimate] = useState<number | null>(null);
  const [importMode, setImportMode] = useState<'new' | 'replace'>('new');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonDialogRef = useRef<HTMLDialogElement>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  const hasApiKey = state.settings.apiKey.trim().length > 0;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const commitRename = () => {
    dispatch({ type: 'RENAME_PROJECT', name: nameDraft });
    setRenaming(false);
  };

  const openDrawer = () => {
    setDrawerRenameDraft(state.project.name);
    setDrawerOpen(true);
    drawerRef.current?.showModal();
  };

  const closeDrawer = () => {
    drawerRef.current?.close();
    setDrawerOpen(false);
  };

  const commitDrawerRename = () => {
    const trimmed = drawerRenameDraft.trim();
    if (!trimmed) return;
    dispatch({ type: 'RENAME_PROJECT', name: trimmed });
    notify('Raccolta rinominata.', 'ok');
  };

  const openJsonDialog = async () => {
    setJsonDialogOpen(true);
    const est = await estimateEmbeddedLocalAssetsBytes(state.project);
    setEmbedEstimate(est);
    jsonDialogRef.current?.showModal();
  };

  const closeJsonDialog = () => {
    jsonDialogRef.current?.close();
    setJsonDialogOpen(false);
  };

  const handleExportJson = async () => {
    try {
      const json = await exportProjectToJson(state.project, {
        embedLocalAssets: embedAssets,
      });
      const slug =
        state.project.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'raccolta';
      triggerTextDownload(json, `${slug}.project.json`, 'application/json');
      notify('Raccolta salvata in JSON (chiave API esclusa).', 'ok');
      closeJsonDialog();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Errore salvataggio JSON.', 'danger');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importProjectFromJson(text, importMode);
      if (!result.ok) {
        notify(result.error, 'danger');
        return;
      }
      applyImportedProject(result.project);
      closeJsonDialog();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Errore importazione JSON.', 'danger');
    }
  };

  const stepZoom = (delta: number) => {
    const current = state.zoom === 0 ? effectiveScale : state.zoom;
    const next = Math.min(3, Math.max(0.05, Math.round((current + delta) * 100) / 100));
    dispatch({ type: 'SET_ZOOM', zoom: next });
  };

  const focusLabel =
    focusMode === 'off'
      ? 'Luce sala: normale (clicca per attenuare le altre locandine)'
      : focusMode === 'dim'
        ? 'Luce sala: soffusa (clicca per sfocare le altre locandine)'
        : 'Luce sala: sfocata (clicca per tornare normale)';

  const focusAriaLabel =
    focusMode === 'off'
      ? 'Attiva luce sala soffusa'
      : focusMode === 'dim'
        ? 'Luce sala soffusa, passa a sfocata'
        : 'Disattiva luce sala';

  return (
    <>
      <header className="topbar">
        {/* Compact single-row mobile header */}
        <div className="topbar-mobile">
          <button
            type="button"
            className="icon-btn bordered mobile-menu-btn"
            aria-label="Apri menu raccolta"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            onClick={openDrawer}
          >
            <Menu size={19} />
            {!hasApiKey && <span className="status-dot" title="Chiave TMDB non ancora inserita" />}
          </button>

          <div className="brand mobile-brand-center">
            <BrandLogo size={24} />
            <span className="brand-title">
              <span className="brand-word-serif">Poster</span>
              <span className="brand-word-sans">Grid</span>
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary mobile-export-btn"
            onClick={onOpenExport}
            aria-label="Esporta immagine"
          >
            <Download size={15} />
            <span>Esporta</span>
          </button>
        </div>

        {/* Desktop header */}
        <div className="topbar-left">
          <div className="brand">
            <BrandLogo size={26} />
            <h1 className="brand-title">
              <span className="brand-word-serif">Poster</span>
              <span className="brand-word-sans">Grid</span>
            </h1>
          </div>

          <div className="project-select-wrap">
            {renaming ? (
              <input
                className="project-name-input"
                value={nameDraft}
                autoFocus
                aria-label="Nome raccolta"
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setRenaming(false);
                }}
              />
            ) : (
              <select
                className="project-select"
                aria-label="Seleziona raccolta"
                value={state.project.id}
                onChange={(e) => switchProject(e.target.value)}
              >
                {state.projectsIndex.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.itemCount})
                  </option>
                ))}
              </select>
            )}

            <div className="project-menu-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="icon-btn bordered"
                title="Azioni raccolta"
                aria-label="Azioni raccolta"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <MoreHorizontal size={15} />
              </button>

              {menuOpen && (
                <div className="project-menu-popover" role="menu" aria-label="Azioni raccolta">
                  <button
                    type="button"
                    role="menuitem"
                    className="project-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setNameDraft(state.project.name);
                      setRenaming(true);
                    }}
                  >
                    <Pencil size={14} />
                    <span>Rinomina raccolta</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="project-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      createNewProject();
                    }}
                  >
                    <FolderPlus size={14} />
                    <span>Nuova raccolta</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="project-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      duplicateActiveProject();
                    }}
                  >
                    <Copy size={14} />
                    <span>Duplica raccolta</span>
                  </button>
                  <div className="project-menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="project-menu-item danger"
                    onClick={() => {
                      setMenuOpen(false);
                      if (window.confirm(`Eliminare la raccolta "${state.project.name}"?`)) {
                        deleteActiveProject();
                      }
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Elimina raccolta</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="topbar-center">
          <span className="resolution-chip" title="Dimensioni finali della Grid">
            {metrics.canvasWidth} × {metrics.canvasHeight} px · {metrics.cols}×{metrics.rows}
          </span>

          <div className="zoom-group" role="group" aria-label="Zoom e luce sala">
            <button
              type="button"
              className="icon-btn"
              title="Riduci zoom"
              aria-label="Riduci zoom"
              onClick={() => stepZoom(-0.1)}
            >
              <ZoomOut size={14} />
            </button>
            <span className="zoom-label">
              {Math.round((state.zoom === 0 ? effectiveScale : state.zoom) * 100)}%
            </span>
            <button
              type="button"
              className="icon-btn"
              title="Aumenta zoom"
              aria-label="Aumenta zoom"
              onClick={() => stepZoom(0.1)}
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Adatta la Grid allo schermo"
              aria-label="Adatta"
              onClick={() => dispatch({ type: 'SET_ZOOM', zoom: 0 })}
            >
              <RotateCcw size={13} />
            </button>
            <button
              type="button"
              className={`topbar-focus-btn ${focusMode !== 'off' ? 'active' : ''}`}
              aria-pressed={focusMode !== 'off'}
              title={focusLabel}
              aria-label={focusAriaLabel}
              onClick={onCycleFocusMode}
            >
              <Focus size={13} />
              <span>
                {focusMode === 'off' ? 'Luce' : focusMode === 'dim' ? 'Soffusa' : 'Sfocata'}
              </span>
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Schermo intero"
              aria-label="Schermo intero"
              onClick={onToggleFullscreen}
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn topbar-json-btn"
            onClick={() => void openJsonDialog()}
            title="Importa o esporta raccolta (.json)"
            aria-label="Importa o esporta raccolta JSON"
            style={{ gap: 6, paddingLeft: 10, paddingRight: 10 }}
          >
            <Upload size={14} />
            <span aria-hidden="true" style={{ opacity: 0.45, lineHeight: 1 }}>|</span>
            <Download size={14} />
          </button>

          <button
            type="button"
            className="icon-btn bordered"
            onClick={onOpenOnboarding}
            title="Guida introduttiva"
            aria-label="Guida introduttiva"
          >
            <CircleHelp size={17} />
          </button>

          <button
            type="button"
            className="icon-btn bordered"
            onClick={onOpenSettings}
            title={hasApiKey ? 'Impostazioni e tema' : 'Configura chiave TMDB o tema'}
            aria-label="Impostazioni"
          >
            <Settings size={17} />
            {!hasApiKey && <span className="status-dot" title="Chiave TMDB non ancora inserita" />}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenExport}
            aria-label="Esporta immagine"
          >
            <Download size={14} />
            <span>Esporta immagine</span>
          </button>
        </div>
      </header>

      {/* Mobile Hamburger Navigation Drawer */}
      <dialog
        ref={drawerRef}
        className="drawer-dialog"
        aria-label="Menu raccolta e opzioni"
        onClose={() => setDrawerOpen(false)}
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
      >
        {drawerOpen && (
          <div className="drawer-sheet">
            <div className="drawer-header">
              <div className="inline-row" style={{ gap: 8 }}>
                <BrandLogo size={24} />
                <span className="brand-title">
                  <span className="brand-word-serif">Poster</span>
                  <span className="brand-word-sans">Grid</span>
                </span>
              </div>
              <button
                type="button"
                className="icon-btn bordered"
                aria-label="Chiudi menu"
                autoFocus
                onClick={closeDrawer}
              >
                <X size={18} />
              </button>
            </div>

            <div className="drawer-body scroller">
              <section className="section">
                <h3 className="section-title">Raccolta attiva</h3>
                <label className="field">
                  <span className="field-label">Cambia raccolta</span>
                  <select
                    className="select"
                    value={state.project.id}
                    onChange={(e) => {
                      switchProject(e.target.value);
                      const target = state.projectsIndex.projects.find((p) => p.id === e.target.value);
                      if (target) setDrawerRenameDraft(target.name);
                    }}
                  >
                    {state.projectsIndex.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.itemCount})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="field">
                  <label className="field-label" htmlFor="drawer-rename-input">
                    Rinomina raccolta
                  </label>
                  <div className="inline-row">
                    <input
                      id="drawer-rename-input"
                      className="input"
                      value={drawerRenameDraft}
                      onChange={(e) => setDrawerRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitDrawerRename();
                      }}
                    />
                    <button
                      type="button"
                      className="btn"
                      onClick={commitDrawerRename}
                      aria-label="Salva nome raccolta"
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                </div>

                <div className="drawer-action-grid">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      createNewProject();
                      closeDrawer();
                    }}
                  >
                    <FolderPlus size={15} />
                    <span>Nuova</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      duplicateActiveProject();
                      closeDrawer();
                    }}
                  >
                    <Copy size={15} />
                    <span>Duplica</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger drawer-span-2"
                    onClick={() => {
                      if (window.confirm(`Eliminare la raccolta "${state.project.name}"?`)) {
                        deleteActiveProject();
                        closeDrawer();
                      }
                    }}
                  >
                    <Trash2 size={15} />
                    <span>Elimina raccolta</span>
                  </button>
                </div>
              </section>

              <section className="section">
                <h3 className="section-title">Strumenti e dati</h3>
                <button
                  type="button"
                  className="btn drawer-list-btn"
                  onClick={() => {
                    closeDrawer();
                    void openJsonDialog();
                  }}
                >
                  <FileJson size={16} />
                  <span>Importa / Esporta raccolta</span>
                </button>

                <button
                  type="button"
                  className="btn drawer-list-btn"
                  onClick={() => {
                    closeDrawer();
                    onOpenSettings();
                  }}
                >
                  <Settings size={16} />
                  <span style={{ flex: 1, textAlign: 'left' }}>Impostazioni e tema</span>
                  {!hasApiKey && <span className="pill warn">Chiave mancante</span>}
                </button>

                <button
                  type="button"
                  className="btn drawer-list-btn"
                  onClick={() => {
                    closeDrawer();
                    onOpenOnboarding();
                  }}
                >
                  <CircleHelp size={16} />
                  <span>Guida introduttiva</span>
                </button>

                <button
                  type="button"
                  className="btn btn-primary drawer-list-btn"
                  onClick={() => {
                    closeDrawer();
                    onOpenExport();
                  }}
                >
                  <Download size={16} />
                  <span>Esporta immagine</span>
                </button>
              </section>

              <div className="drawer-footer">
                <TmdbAttribution />
              </div>
            </div>
          </div>
        )}
      </dialog>

      {/* Export/Import JSON Dialog */}
      <dialog
        ref={jsonDialogRef}
        className="modal-dialog compact"
        aria-label="Salva e importa raccolta JSON"
        onClose={() => setJsonDialogOpen(false)}
      >
        {jsonDialogOpen && (
          <div className="modal-inner">
            <div className="modal-header">
              <h2>Archivio raccolta (.json)</h2>
              <button
                type="button"
                className="icon-btn bordered"
                aria-label="Chiudi"
                title="Chiudi"
                onClick={closeJsonDialog}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body scroller">
              <div className="notice info">
                <span>
                  La chiave API TMDB <strong>non</strong> viene mai inclusa nel file salvato.
                </span>
              </div>

              <section className="section">
                <h3 className="section-title">Salva raccolta</h3>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={embedAssets}
                    onChange={(e) => setEmbedAssets(e.target.checked)}
                  />
                  <span>
                    Includi immagini caricate dal computer
                    {embedEstimate !== null && embedEstimate > 0
                      ? ` · ~${formatBytes(embedEstimate)}`
                      : ' · nessun file locale'}
                  </span>
                </label>
                <div className="inline-row">
                  <button className="btn btn-primary" onClick={() => void handleExportJson()}>
                    <Download size={14} />
                    <span>Scarica JSON</span>
                  </button>
                </div>
              </section>

              <section className="section">
                <h3 className="section-title">Importa raccolta</h3>
                <div className="row-2">
                  <label className="check-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'new'}
                      onChange={() => setImportMode('new')}
                    />
                    <span>Crea nuova raccolta</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    <span>Sovrascrivi raccolta</span>
                  </label>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleImportFile(e)}
                />
                <div className="inline-row">
                  <button className="btn" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={14} />
                    <span>Seleziona file .json</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
