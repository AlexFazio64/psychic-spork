import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileJson,
  Film,
  FolderPlus,
  Maximize2,
  Menu,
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
import { TmdbAttribution } from './TmdbAttribution.tsx';

interface TopBarProps {
  effectiveScale: number;
  onOpenSettings: () => void;
  onOpenExport: () => void;
  onToggleFullscreen: () => void;
}

export function TopBar({
  effectiveScale,
  onOpenSettings,
  onOpenExport,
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRenameDraft, setDrawerRenameDraft] = useState(state.project.name);
  const [jsonDialogOpen, setJsonDialogOpen] = useState(false);
  const [embedAssets, setEmbedAssets] = useState(false);
  const [embedEstimate, setEmbedEstimate] = useState<number | null>(null);
  const [importMode, setImportMode] = useState<'new' | 'replace'>('new');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonDialogRef = useRef<HTMLDialogElement>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);

  const hasApiKey = state.settings.apiKey.trim().length > 0;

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
    notify('Progetto rinominato.', 'ok');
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
          .replace(/^-|-$/g, '') || 'progetto';
      triggerTextDownload(json, `${slug}.project.json`, 'application/json');
      notify('Progetto esportato in JSON (chiave API esclusa).', 'ok');
      closeJsonDialog();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Errore export JSON.', 'danger');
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

  return (
    <>
      <header className="topbar">
        {/* Compact single-row mobile header */}
        <div className="topbar-mobile">
          <button
            type="button"
            className="icon-btn bordered mobile-menu-btn"
            aria-label="Apri menu progetto"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            onClick={openDrawer}
          >
            <Menu size={19} />
            {!hasApiKey && <span className="status-dot" title="Chiave TMDB non ancora inserita" />}
          </button>

          <button
            type="button"
            className="mobile-project-trigger"
            onClick={openDrawer}
            aria-label={`Progetto attivo: ${state.project.name}. Tocca per aprire il menu.`}
          >
            <span className="mobile-project-name">{state.project.name}</span>
            <span className="mobile-project-count">{state.project.items.length}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary mobile-export-btn"
            onClick={onOpenExport}
            aria-label="Esporta PNG"
          >
            <Download size={15} />
            <span>Esporta</span>
          </button>
        </div>

        {/* Desktop header */}
        <div className="topbar-left">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Film size={16} />
            </span>
            <h1 className="brand-title">Poster Collage Studio</h1>
          </div>

          <div className="project-select-wrap">
            {renaming ? (
              <input
                className="project-name-input"
                value={nameDraft}
                autoFocus
                aria-label="Nome progetto"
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
                aria-label="Seleziona progetto"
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

            <button
              className="icon-btn"
              title="Rinomina progetto"
              aria-label="Rinomina progetto"
              onClick={() => {
                setNameDraft(state.project.name);
                setRenaming(true);
              }}
            >
              <Pencil size={14} />
            </button>
            <button
              className="icon-btn"
              title="Nuovo progetto"
              aria-label="Nuovo progetto"
              onClick={() => createNewProject()}
            >
              <FolderPlus size={14} />
            </button>
            <button
              className="icon-btn"
              title="Duplica progetto"
              aria-label="Duplica progetto"
              onClick={duplicateActiveProject}
            >
              <Copy size={14} />
            </button>
            <button
              className="icon-btn"
              title="Elimina progetto corrente"
              aria-label="Elimina progetto corrente"
              onClick={() => {
                if (window.confirm(`Eliminare il progetto "${state.project.name}"?`)) {
                  deleteActiveProject();
                }
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <div className="topbar-center">
          <span className="resolution-chip" title="Dimensioni finali di esportazione">
            {metrics.canvasWidth} × {metrics.canvasHeight} px · {metrics.cols}×{metrics.rows}
          </span>

          <div className="zoom-group" role="group" aria-label="Zoom anteprima">
            <button
              className="icon-btn"
              title="Riduci zoom"
              aria-label="Riduci zoom"
              onClick={() => stepZoom(-0.1)}
            >
              <ZoomOut size={14} />
            </button>
            <span className="zoom-label">{Math.round((state.zoom === 0 ? effectiveScale : state.zoom) * 100)}%</span>
            <button
              className="icon-btn"
              title="Aumenta zoom"
              aria-label="Aumenta zoom"
              onClick={() => stepZoom(0.1)}
            >
              <ZoomIn size={14} />
            </button>
            <button
              className="icon-btn"
              title="Adatta e centra"
              aria-label="Adatta e centra"
              onClick={() => dispatch({ type: 'SET_ZOOM', zoom: 0 })}
            >
              <RotateCcw size={13} />
            </button>
            <button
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
            className="btn topbar-json-btn"
            onClick={() => void openJsonDialog()}
            title="Export / Import JSON"
            aria-label="Export e Import JSON"
          >
            <FileJson size={14} />
            <span>JSON</span>
          </button>

          <button
            className="icon-btn bordered"
            onClick={onOpenSettings}
            title={hasApiKey ? 'Impostazioni e cache' : 'Configura chiave API TMDB o gestisci cache'}
            aria-label="Impostazioni"
          >
            <Settings size={15} />
            {!hasApiKey && <span className="status-dot" title="Chiave TMDB non ancora inserita" />}
          </button>

          <button className="btn btn-primary" onClick={onOpenExport} aria-label="Esporta PNG">
            <Download size={14} />
            <span>Esporta PNG</span>
          </button>
        </div>
      </header>

      {/* Mobile Hamburger Navigation Drawer */}
      <dialog
        ref={drawerRef}
        className="drawer-dialog"
        aria-label="Menu progetto e opzioni"
        onClose={() => setDrawerOpen(false)}
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
      >
        {drawerOpen && (
          <div className="drawer-sheet">
            <div className="drawer-header">
              <div className="inline-row" style={{ gap: 8 }}>
                <span className="brand-mark" aria-hidden="true">
                  <Film size={16} />
                </span>
                <span style={{ fontWeight: 600, fontSize: 14 }}>Poster Collage Studio</span>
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
                <h3 className="section-title">Progetto attivo</h3>
                <label className="field">
                  <span className="field-label">Cambia progetto</span>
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
                    Rinomina progetto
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
                      aria-label="Salva nome progetto"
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
                    <span>Nuovo</span>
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
                      if (window.confirm(`Eliminare il progetto "${state.project.name}"?`)) {
                        deleteActiveProject();
                        closeDrawer();
                      }
                    }}
                  >
                    <Trash2 size={15} />
                    <span>Elimina progetto corrente</span>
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
                  <span>Esporta / Importa JSON</span>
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
                  <span style={{ flex: 1, textAlign: 'left' }}>Impostazioni &amp; Cache</span>
                  {!hasApiKey && <span className="pill warn">Chiave mancante</span>}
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
                  <span>Esporta PNG lossless</span>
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
        aria-label="Export e Import progetto JSON"
        onClose={() => setJsonDialogOpen(false)}
      >
        {jsonDialogOpen && (
          <div className="modal-inner">
            <div className="modal-header">
              <h2>Progetto JSON (Export / Import)</h2>
              <button className="btn btn-ghost btn-sm" onClick={closeJsonDialog}>
                Chiudi
              </button>
            </div>
            <div className="modal-body scroller">
              <div className="notice info">
                <span>
                  La chiave API TMDB (BYOK) <strong>non</strong> viene mai inclusa nel file JSON esportato.
                </span>
              </div>

              <section className="section">
                <h3 className="section-title">Esporta progetto</h3>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={embedAssets}
                    onChange={(e) => setEmbedAssets(e.target.checked)}
                  />
                  <span>
                    Incorpora immagini caricate localmente (Base64)
                    {embedEstimate !== null && embedEstimate > 0
                      ? ` · ~${formatBytes(embedEstimate)}`
                      : ' · nessun upload locale'}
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
                <h3 className="section-title">Importa progetto</h3>
                <div className="row-2">
                  <label className="check-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'new'}
                      onChange={() => setImportMode('new')}
                    />
                    <span>Crea nuovo progetto</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    <span>Sovrascrivi ID progetto</span>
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
