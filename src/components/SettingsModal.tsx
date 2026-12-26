import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Database, ExternalLink, KeyRound, RefreshCw, Trash2 } from 'lucide-react';
import {
  TMDB_API_SETTINGS_URL,
  TMDB_SIGNUP_URL,
  testTmdbConnection,
} from '../api/tmdb.ts';
import { clearDominantColorCache } from '../domain/colorSort.ts';
import type { StorageStats, TmdbAuthType } from '../domain/types.ts';
import { useStudio } from '../state/studioContext.tsx';
import {
  clearAllIndexedDb,
  clearApiAndImageCache,
  formatBytes,
  getStorageStats,
  pruneUnusedLocalAssets,
} from '../storage/indexedDb.ts';
import { loadAllReferencedLocalAssetIds } from '../storage/localStore.ts';
import type { ResolvedTheme, ThemePreference } from '../storage/theme.ts';
import { clearAmbientBgCache } from '../workers/imageWorkerClient.ts';
import { NumericField } from './NumericField.tsx';

interface SettingsModalProps {
  open: boolean;
  initialTab?: 'api' | 'storage';
  onClose: () => void;
  themePreference?: ThemePreference;
  systemTheme?: ResolvedTheme;
  onThemePreferenceChange?: (next: ThemePreference) => void;
}

export function SettingsModal({
  open,
  initialTab = 'api',
  onClose,
  themePreference = 'system',
  systemTheme = 'dark',
  onThemePreferenceChange,
}: SettingsModalProps) {
  const { state, updateSettings, notify, resetAllLocalData } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const [tab, setTab] = useState<'api' | 'storage'>(initialTab);
  const [draft, setDraft] = useState(state.settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [busyCache, setBusyCache] = useState(false);

  const refreshStats = useCallback(async () => {
    try {
      const next = await getStorageStats();
      setStats(next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !wasOpenRef.current) {
      setDraft(state.settings);
      setTab(initialTab);
      setTestResult(null);
      void refreshStats();
      if (!dialog.open) dialog.showModal();
    } else if (!open && wasOpenRef.current && dialog.open) {
      dialog.close();
    }
    wasOpenRef.current = open;
  }, [open, initialTab, state.settings, refreshStats]);

  const handleSaveSettings = () => {
    updateSettings(draft);
    notify('Impostazioni salvate in locale.', 'ok');
    onClose();
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testTmdbConnection(draft);
    setTesting(false);
    if (res.ok) {
      updateSettings(draft);
      setTestResult({ ok: true, text: 'Connessione TMDB riuscita e chiave salvata.' });
    } else {
      setTestResult({ ok: false, text: res.error });
    }
  };

  const handleClearCache = async () => {
    setBusyCache(true);
    try {
      await clearApiAndImageCache();
      clearDominantColorCache();
      clearAmbientBgCache();
      await refreshStats();
      notify('Cache API e anteprime svuotata. Progetti, upload locali e chiave BYOK preservati.', 'ok');
    } catch {
      notify('Impossibile svuotare la cache IndexedDB.', 'danger');
    } finally {
      setBusyCache(false);
    }
  };

  const handlePruneOrphans = async () => {
    setBusyCache(true);
    try {
      const referenced = loadAllReferencedLocalAssetIds();
      const removed = await pruneUnusedLocalAssets(referenced);
      await refreshStats();
      notify(
        removed > 0
          ? `Rimossi ${removed} upload locali non più usati.`
          : 'Nessun upload locale orfano trovato.',
        'ok',
      );
    } catch {
      notify('Errore durante la pulizia degli upload.', 'danger');
    } finally {
      setBusyCache(false);
    }
  };

  const handleFullReset = async () => {
    const first = window.confirm(
      'Vuoi eliminare TUTTI i progetti, gli upload locali, la cache IndexedDB e la chiave API TMDB da questo browser?',
    );
    if (!first) return;
    const second = window.confirm('Conferma definitiva: questa operazione non può essere annullata.');
    if (!second) return;

    setBusyCache(true);
    try {
      await clearAllIndexedDb();
      clearDominantColorCache();
      clearAmbientBgCache();
      resetAllLocalData();
      await refreshStats();
      onClose();
    } finally {
      setBusyCache(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog compact"
      aria-label="Impostazioni e gestione cache"
      onClose={onClose}
    >
      {open && (
        <div className="modal-inner">
          <div className="modal-header">
            <h2>Impostazioni</h2>
            <button className="btn btn-ghost btn-sm" onClick={onClose}>
              Chiudi
            </button>
          </div>

          <div className="panel-tabs cols-2" style={{ padding: '0 18px' }}>
            <button
              className={`panel-tab ${tab === 'api' ? 'active' : ''}`}
              onClick={() => setTab('api')}
            >
              <KeyRound size={13} />
              <span>Connessione TMDB</span>
            </button>
            <button
              className={`panel-tab ${tab === 'storage' ? 'active' : ''}`}
              onClick={() => {
                setTab('storage');
                void refreshStats();
              }}
            >
              <Database size={13} />
              <span>Memoria e cache</span>
            </button>
          </div>

          <div className="modal-body scroller">
            <section className="inspector-section" style={{ borderTop: 'none', paddingTop: 0 }}>
              <h3 className="section-title">Aspetto interfaccia</h3>
              <div className="theme-choice-group" role="group" aria-label="Tema interfaccia">
                {(
                  [
                    {
                      value: 'system' as ThemePreference,
                      title: 'Segui dispositivo',
                      sub: `Attualmente ${systemTheme === 'dark' ? 'scuro' : 'chiaro'}`,
                    },
                    {
                      value: 'dark' as ThemePreference,
                      title: 'Scuro',
                      sub: 'Camera oscura',
                    },
                    {
                      value: 'light' as ThemePreference,
                      title: 'Chiaro',
                      sub: 'Tavolo luminoso',
                    },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={themePreference === opt.value}
                    className={`theme-choice-btn ${themePreference === opt.value ? 'active' : ''}`}
                    onClick={() => onThemePreferenceChange?.(opt.value)}
                  >
                    <span className="theme-choice-title">{opt.title}</span>
                    <span className="theme-choice-sub">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </section>

            {tab === 'api' && (
              <>
                <div className="notice info">
                  <span>
                    La chiave viene salvata <strong>solo</strong> nel <code>localStorage</code> di
                    questo browser e non viene mai inclusa nei file JSON esportati.
                  </span>
                </div>

                <div className="tmdb-shortcut-card">
                  <div className="tmdb-shortcut-head">
                    <strong>Ottieni la tua chiave gratuita TMDB</strong>
                    <span className="pill ok">Gratuita</span>
                  </div>
                  <ol className="tmdb-shortcut-steps">
                    <li>Accedi o crea un account TMDB gratuito.</li>
                    <li>
                      Apri <strong>Impostazioni → API</strong> e richiedi una chiave{' '}
                      <em>Developer</em> (approvazione immediata per uso personale).
                    </li>
                    <li>
                      Copia il <em>Read Access Token (v4)</em> o l&apos;<em>API Key (v3)</em> e
                      verifica la connessione qui sotto.
                    </li>
                  </ol>
                  <div className="inline-row" style={{ flexWrap: 'wrap' }}>
                    <a
                      href={TMDB_API_SETTINGS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm"
                    >
                      <ExternalLink size={13} />
                      <span>Richiedi chiave su TMDB</span>
                    </a>
                    <a
                      href={TMDB_SIGNUP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-ghost btn-sm"
                    >
                      <span>Registrati gratis</span>
                    </a>
                  </div>
                </div>

                <label className="field">
                  <span className="field-label">Tipo di chiave TMDB</span>
                  <select
                    className="select"
                    value={draft.authType}
                    onChange={(e) =>
                      setDraft({ ...draft, authType: e.target.value as TmdbAuthType })
                    }
                  >
                    <option value="v4_bearer">Read Access Token v4 (consigliato)</option>
                    <option value="v3_key">API Key v3 (query param)</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">
                    {draft.authType === 'v4_bearer' ? 'Read Access Token v4' : 'API Key v3'}
                  </span>
                  <input
                    className="input"
                    type="password"
                    autoComplete="off"
                    placeholder="Incolla la tua chiave TMDB…"
                    value={draft.apiKey}
                    onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  />
                </label>

                <div className="inline-row">
                  <button
                    className="btn"
                    type="button"
                    disabled={testing || !draft.apiKey.trim()}
                    onClick={() => void handleTestConnection()}
                  >
                    {testing ? 'Verifica in corso…' : 'Verifica connessione'}
                  </button>
                </div>

                {testResult && (
                  <div className={`notice ${testResult.ok ? 'ok' : 'danger'}`}>
                    {testResult.ok && <CheckCircle2 size={15} style={{ flexShrink: 0 }} />}
                    <span>{testResult.text}</span>
                  </div>
                )}

                <div className="row-2">
                  <label className="field">
                    <span className="field-label">Lingua primaria</span>
                    <input
                      className="input"
                      value={draft.primaryLanguage}
                      onChange={(e) => setDraft({ ...draft, primaryLanguage: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Lingua secondaria</span>
                    <input
                      className="input"
                      value={draft.secondaryLanguage}
                      onChange={(e) => setDraft({ ...draft, secondaryLanguage: e.target.value })}
                    />
                  </label>
                </div>

                <div className="row-2">
                  <label className="field">
                    <span className="field-label">Qualità anteprima</span>
                    <select
                      className="select"
                      value={draft.previewQuality}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          previewQuality: e.target.value as 'balanced' | 'original',
                        })
                      }
                    >
                      <option value="balanced">Adattiva (LOD automatico, consigliata)</option>
                      <option value="original">Originale allo zoom-in (panoramica leggera)</option>
                    </select>
                  </label>
                  <NumericField
                    label="Scadenza cache"
                    value={draft.cacheTtlDays}
                    min={1}
                    max={180}
                    unitSuffix=" gg"
                    ariaLabel="Scadenza cache in giorni"
                    onCommit={(cacheTtlDays) => setDraft({ ...draft, cacheTtlDays })}
                  />
                </div>
              </>
            )}

            {tab === 'storage' && (
              <>
                <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                  <span className="stat-sub">
                    {stats?.browserQuotaBytes
                      ? `Quota browser: ${formatBytes(stats.browserUsageBytes ?? 0)} / ${formatBytes(stats.browserQuotaBytes)}`
                      : 'Riepilogo spazio locale'}
                  </span>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => void refreshStats()}
                  >
                    <RefreshCw size={12} />
                    <span>Aggiorna</span>
                  </button>
                </div>

                <div className="stats-grid">
                  <div className="stat-card">
                    <span className="stat-label">Cache API (IndexedDB)</span>
                    <span className="stat-value">{formatBytes(stats?.apiCacheBytes ?? 0)}</span>
                    <span className="stat-sub">{stats?.apiCacheCount ?? 0} risposte salvate</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Cache anteprime (IndexedDB)</span>
                    <span className="stat-value">{formatBytes(stats?.imageCacheBytes ?? 0)}</span>
                    <span className="stat-sub">{stats?.imageCacheCount ?? 0} immagini in cache</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Upload locali (IndexedDB)</span>
                    <span className="stat-value">{formatBytes(stats?.localAssetsBytes ?? 0)}</span>
                    <span className="stat-sub">{stats?.localAssetsCount ?? 0} file caricati</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-label">Progetti &amp; preferenze</span>
                    <span className="stat-value">{formatBytes(stats?.localStorageBytes ?? 0)}</span>
                    <span className="stat-sub">localStorage</span>
                  </div>
                </div>

                <section className="section">
                  <h3 className="section-title">Pulizia memoria</h3>
                  <div className="inline-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 500 }}>Svuota cache API e anteprime</div>
                      <div className="stat-sub">
                        Mantiene intatti progetti, upload locali e chiave BYOK.
                      </div>
                    </div>
                    <button
                      className="btn"
                      disabled={busyCache}
                      onClick={() => void handleClearCache()}
                    >
                      <Trash2 size={13} />
                      <span>Svuota cache</span>
                    </button>
                  </div>

                  <div className="inline-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 500 }}>Rimuovi upload locali non usati</div>
                      <div className="stat-sub">
                        Elimina solo file non collegati ad alcun progetto salvato.
                      </div>
                    </div>
                    <button
                      className="btn"
                      disabled={busyCache}
                      onClick={() => void handlePruneOrphans()}
                    >
                      Pulisci orfani
                    </button>
                  </div>
                </section>

                <section className="section">
                  <h3 className="section-title">Ripristina tutto</h3>
                  <button
                    className="btn btn-danger"
                    disabled={busyCache}
                    onClick={() => void handleFullReset()}
                  >
                    <Trash2 size={13} />
                    <span>Reset completo dati locali</span>
                  </button>
                </section>
              </>
            )}
          </div>

          {tab === 'api' && (
            <div className="modal-footer">
              <button className="btn" onClick={onClose}>
                Annulla
              </button>
              <button className="btn btn-primary" onClick={handleSaveSettings}>
                Salva impostazioni
              </button>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
