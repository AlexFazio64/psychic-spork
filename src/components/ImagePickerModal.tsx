import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  Check,
  Globe,
  Image as ImageIcon,
  Link2,
  Upload,
  X,
} from 'lucide-react';
import { getMovieImages } from '../api/tmdb.ts';
import {
  getEmptyPosterVariant,
  setEmptyPosterVariant,
} from '../storage/emptyPosterIcons.ts';
import { EmptyPosterIcon, type EmptyPosterVariant } from './EmptyPosterIcon.tsx';
import {
  classifyAspectRatio,
  filterAndSortImages,
  getAvailableImageLanguages,
} from '../domain/images.ts';
import {
  createId,
  type CorsStatus,
  type ImageCategory,
  type TmdbImageCandidate,
} from '../domain/types.ts';
import { probeRemoteImageCors } from '../export/preflight.ts';
import { useStudio } from '../state/studioContext.tsx';
import { putLocalAsset } from '../storage/indexedDb.ts';
import { inspectAndThumbnailLocalBlob } from '../workers/imageWorkerClient.ts';
import { SafeThumbImage } from './SafeThumbImage.tsx';

type PickerTab = 'tmdb' | 'local' | 'remote' | 'placeholder';

export function ImagePickerModal() {
  const {
    state,
    pickerRequest,
    closeImagePicker,
    dispatch,
    notify,
    registerLocalAssetUrl,
  } = useStudio();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<PickerTab>('tmdb');
  const [images, setImages] = useState<TmdbImageCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeAllLangs, setIncludeAllLangs] = useState(false);
  const [category, setCategory] = useState<'all' | ImageCategory>('all');
  const [language, setLanguage] = useState('all');
  const [textlessOnly, setTextlessOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'resolution' | 'votes' | 'language'>('resolution');

  const [remoteUrl, setRemoteUrl] = useState('');
  const [remoteCheck, setRemoteCheck] = useState<{
    checking: boolean;
    status: CorsStatus;
    width: number;
    height: number;
    error?: string;
  } | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [interactReady, setInteractReady] = useState(false);

  const slot = useMemo(
    () =>
      pickerRequest
        ? state.project.items.find((i) => i.slotId === pickerRequest.slotId) ?? null
        : null,
    [pickerRequest, state.project.items],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (pickerRequest && slot) {
      setInteractReady(false);
      const timer = window.setTimeout(() => setInteractReady(true), 260);
      setTab(
        pickerRequest.initialTab === 'tmdb' && !slot.tmdb
          ? slot.status === 'placeholder'
            ? 'placeholder'
            : 'local'
          : pickerRequest.initialTab,
      );
      setRemoteUrl(slot.image?.kind === 'remote' ? slot.image.url : '');
      setRemoteCheck(null);
      setError(null);
      if (!slot.tmdb) {
        setImages([]);
      }
      if (!dialog.open) dialog.showModal();
      return () => window.clearTimeout(timer);
    } else if (dialog.open) {
      dialog.close();
      setInteractReady(false);
    }
  }, [pickerRequest, slot]);

  useEffect(() => {
    if (!pickerRequest || !slot?.tmdb || tab !== 'tmdb') return;
    if (!state.settings.apiKey.trim()) {
      setImages([]);
      setError('Configura la tua chiave API TMDB in Impostazioni per sfogliare le locandine.');
      return;
    }

    let cancelled = false;
    setImages([]);
    setLoading(true);
    setError(null);

    void getMovieImages(slot.tmdb.id, state.settings, includeAllLangs)
      .then((list) => {
        if (!cancelled) setImages(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Errore caricamento immagini TMDB.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pickerRequest, slot?.tmdb?.id, tab, includeAllLangs, state.settings]);

  const availableLanguages = useMemo(() => getAvailableImageLanguages(images), [images]);

  const filteredImages = useMemo(
    () =>
      filterAndSortImages(images, {
        category,
        language,
        textlessOnly,
        sortBy,
        preferredLanguage: state.settings.primaryLanguage,
      }),
    [images, category, language, textlessOnly, sortBy, state.settings.primaryLanguage],
  );

  const handleUseGenericPlaceholder = (variant: EmptyPosterVariant) => {
    if (!slot) return;
    setEmptyPosterVariant(slot.slotId, variant);
    dispatch({
      type: 'SET_SLOT_IMAGE',
      slotId: slot.slotId,
      status: 'placeholder',
      image: null,
    });
    notify(
      variant === 'clapperboard'
        ? 'Locandina vuota (Ciak) applicata.'
        : 'Locandina vuota (Fotogramma) applicata.',
      'info',
    );
    closeImagePicker();
  };

  const handleSelectTmdbImage = (img: TmdbImageCandidate) => {
    if (!slot) return;
    dispatch({
      type: 'SET_SLOT_IMAGE',
      slotId: slot.slotId,
      status: 'confirmed',
      image: {
        kind: 'tmdb',
        category: img.category,
        filePath: img.filePath,
        url: img.originalUrl,
        previewUrl: img.previewUrl,
        width: img.width,
        height: img.height,
        aspectRatio: img.aspectRatio,
        language: img.language,
        corsStatus: 'ok',
      },
    });
    notify(`Locandina selezionata (${img.width}×${img.height}, ${img.aspectRatioLabel}).`, 'ok');
    closeImagePicker();
  };

  const handleLocalFile = async (file: File) => {
    if (!slot) return;
    if (!file.type.startsWith('image/')) {
      notify('Seleziona un file immagine valido (PNG, JPEG, WebP, GIF, SVG).', 'danger');
      return;
    }

    try {
      const dims = await inspectAndThumbnailLocalBlob(file, 320);
      const assetId = createId('asset');
      await putLocalAsset({
        id: assetId,
        fileName: file.name,
        mimeType: file.type,
        width: dims.width,
        height: dims.height,
        sizeBytes: file.size,
        createdAt: Date.now(),
        blob: file,
      });
      registerLocalAssetUrl(assetId, file);

      const ar = dims.height > 0 ? dims.width / dims.height : 2 / 3;
      dispatch({
        type: 'SET_SLOT_IMAGE',
        slotId: slot.slotId,
        status: slot.tmdb ? 'confirmed' : 'manual',
        image: {
          kind: 'local',
          category: classifyAspectRatio(ar),
          localAssetId: assetId,
          localFileName: file.name,
          url: '',
          width: dims.width,
          height: dims.height,
          aspectRatio: ar,
          corsStatus: 'ok',
        },
      });
      notify(`Immagine locale caricata (${file.name}).`, 'ok');
      closeImagePicker();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Errore salvataggio file locale.', 'danger');
    }
  };

  const handleCheckRemote = async () => {
    const trimmed = remoteUrl.trim();
    if (!trimmed) return;
    setRemoteCheck({ checking: true, status: 'unknown', width: 0, height: 0 });
    const result = await probeRemoteImageCors(trimmed);
    setRemoteCheck({ checking: false, ...result });
  };

  const handleSaveRemote = async () => {
    if (!slot) return;
    const trimmed = remoteUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      notify('Inserisci un URL valido che inizi con https:// o http://.', 'danger');
      return;
    }

    let check = remoteCheck;
    if (!check || check.checking) {
      setRemoteCheck({ checking: true, status: 'unknown', width: 0, height: 0 });
      const res = await probeRemoteImageCors(trimmed);
      check = { checking: false, ...res };
      setRemoteCheck(check);
    }

    const ar = check.height > 0 ? check.width / check.height : 2 / 3;
    dispatch({
      type: 'SET_SLOT_IMAGE',
      slotId: slot.slotId,
      status: slot.tmdb ? 'confirmed' : 'manual',
      image: {
        kind: 'remote',
        category: classifyAspectRatio(ar),
        url: trimmed,
        width: check.width,
        height: check.height,
        aspectRatio: ar,
        corsStatus: check.status,
      },
    });
    if (check.status === 'blocked') {
      notify(
        "Indirizzo salvato, ma il sito esterno blocca il salvataggio nell'immagine finale: carica un file dal dispositivo per esportarla.",
        'warn',
      );
    } else {
      notify('Immagine applicata alla locandina.', 'ok');
    }
    closeImagePicker();
  };

  const activeEmptyVariant = getEmptyPosterVariant(slot?.slotId ?? '');

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-label="Seleziona locandina"
      onClose={closeImagePicker}
    >
      {pickerRequest && slot && (
        <div
          className="modal-inner"
          style={{ pointerEvents: interactReady ? 'auto' : 'none' }}
        >
          <div className="modal-header" style={{ alignItems: 'center' }}>
            <h2>
              Locandina · {slot.tmdb?.title || slot.rawQuery || 'Vuota'}
            </h2>
            <button
              type="button"
              className="icon-btn bordered"
              aria-label="Chiudi"
              title="Chiudi"
              onClick={closeImagePicker}
            >
              <X size={16} />
            </button>
          </div>

          <div className="panel-tabs cols-4">
            <button
              className={`panel-tab ${tab === 'tmdb' ? 'active' : ''}`}
              disabled={!slot.tmdb}
              onClick={() => setTab('tmdb')}
            >
              <ImageIcon size={13} />
              <span>TMDB</span>
            </button>
            <button
              className={`panel-tab ${tab === 'local' ? 'active' : ''}`}
              onClick={() => setTab('local')}
            >
              <Upload size={13} />
              <span>Carica</span>
            </button>
            <button
              className={`panel-tab ${tab === 'remote' ? 'active' : ''}`}
              onClick={() => setTab('remote')}
            >
              <Link2 size={13} />
              <span>Link</span>
            </button>
            <button
              className={`panel-tab ${tab === 'placeholder' ? 'active' : ''}`}
              onClick={() => setTab('placeholder')}
            >
              <EmptyPosterIcon variant="film" size={13} />
              <span>Vuota</span>
            </button>
          </div>

          <div className="modal-body scroller" style={{ minHeight: 360 }}>
            {tab === 'tmdb' && (
              <>
                <div className="inline-row" style={{ flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                  <div className="filter-chips" style={{ flexWrap: 'wrap' }}>
                    {([
                      ['poster', 'Poster ~2:3'],
                      ['backdrop', 'Backdrop ~16:9'],
                      ['square', 'Quadrati'],
                      ['other', 'Altro'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        className={`chip-btn ${category === val ? 'active' : ''}`}
                        onClick={() => setCategory(category === val ? 'all' : val)}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={`chip-btn ${textlessOnly ? 'active' : ''}`}
                      aria-pressed={textlessOnly}
                      onClick={() => setTextlessOnly(!textlessOnly)}
                    >
                      Textless
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${includeAllLangs ? 'active' : ''}`}
                      aria-pressed={includeAllLangs}
                      onClick={() => setIncludeAllLangs(!includeAllLangs)}
                    >
                      Internazionali
                    </button>
                    {(category !== 'all' || textlessOnly || includeAllLangs || language !== 'all') && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ height: 24, padding: '0 6px', fontSize: 11 }}
                        onClick={() => {
                          setCategory('all');
                          setTextlessOnly(false);
                          setIncludeAllLangs(false);
                          setLanguage('all');
                        }}
                      >
                        Pulisci filtri
                      </button>
                    )}
                  </div>

                  <div className="inline-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <label className="inline-row" style={{ gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <Globe size={12} aria-hidden="true" />
                      <span>Lingua</span>
                      <select
                        className="select"
                        style={{ width: 'auto', height: 28, padding: '0 26px 0 8px' }}
                        value={language}
                        aria-label="Filtra per lingua"
                        onChange={(e) => setLanguage(e.target.value)}
                      >
                        <option value="all">Tutte</option>
                        <option value="null">Senza testo</option>
                        {availableLanguages.map((l) => (
                          <option key={l} value={l}>
                            {l.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="inline-row" style={{ gap: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <ArrowDownWideNarrow size={12} aria-hidden="true" />
                      <span>Ordina</span>
                      <select
                        className="select"
                        style={{ width: 'auto', height: 28, padding: '0 26px 0 8px' }}
                        value={sortBy}
                        aria-label="Ordina immagini"
                        onChange={(e) => setSortBy(e.target.value as 'resolution' | 'votes' | 'language')}
                      >
                        <option value="resolution">Risoluzione ↓</option>
                        <option value="votes">Voti ↓</option>
                        <option value="language">Lingua preferita</option>
                      </select>
                    </label>
                  </div>
                </div>

                {error && <div className="notice danger">{error}</div>}
                <p className="visually-hidden" role="status">
                  {loading ? 'Caricamento locandine da TMDB in corso.' : ''}
                </p>
                {loading && (
                  <div
                    className="picker-grid picker-skeleton-grid"
                    aria-busy="true"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="picker-skeleton-card">
                        <div className="picker-skeleton-media" />
                        <div className="picker-skeleton-line" />
                        <div className="picker-skeleton-line short" />
                      </div>
                    ))}
                  </div>
                )}

                {!loading && !error && filteredImages.length === 0 && (
                  <div className="stat-sub">Nessuna immagine corrisponde ai filtri selezionati.</div>
                )}

                {!loading && (
                  <div className="picker-grid">
                  {filteredImages.map((img) => {
                    const isSelected = slot.image?.filePath === img.filePath;
                    return (
                      <button
                        key={img.filePath}
                        type="button"
                        className={`picker-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectTmdbImage(img)}
                      >
                        <div className={`picker-img-box ${img.aspectRatio > 1.2 ? 'wide' : ''}`}>
                          <SafeThumbImage
                            src={img.thumbUrl}
                            fallbackSrc={img.previewUrl}
                            alt={`${img.aspectRatioLabel} ${img.language ?? 'textless'}`}
                            loading="lazy"
                            iconSize={24}
                          />
                        </div>
                        <div className="picker-meta">
                          <span>{img.width}×{img.height}</span>
                          <span>{img.aspectRatioLabel}</span>
                        </div>
                        <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                          <span className="pill neutral">
                            {img.language ? img.language.toUpperCase() : 'Textless'}
                          </span>
                          {isSelected && <Check size={13} color="var(--accent)" />}
                        </div>
                      </button>
                    );
                  })}
                  </div>
                )}
              </>
            )}

            {tab === 'local' && (
              <>
                <div
                  className={`dropzone ${dropActive ? 'active' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropActive(true);
                  }}
                  onDragLeave={() => setDropActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropActive(false);
                    const file = e.dataTransfer.files[0];
                    if (file) void handleLocalFile(file);
                  }}
                >
                  <Upload size={28} color="var(--accent)" />
                  <div>
                    <strong>Trascina un&apos;immagine qui</strong> oppure clicca per scegliere dal disco
                  </div>
                  <span className="stat-sub">
                    PNG, JPEG, WebP, GIF o SVG (salvati in IndexedDB per superare il limite di localStorage)
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleLocalFile(file);
                  }}
                />
              </>
            )}

            {tab === 'remote' && (
              <div className="field" style={{ gap: 10 }}>
                <label className="field">
                  <span className="field-label">Indirizzo pubblico</span>
                  <input
                    className="input"
                    type="url"
                    placeholder="https://esempio.com/locandina.jpg"
                    value={remoteUrl}
                    onChange={(e) => {
                      setRemoteUrl(e.target.value);
                      setRemoteCheck(null);
                    }}
                  />
                </label>

                <div className="inline-row">
                  <button
                    className="btn"
                    type="button"
                    disabled={!remoteUrl.trim() || remoteCheck?.checking}
                    onClick={() => void handleCheckRemote()}
                  >
                    {remoteCheck?.checking ? 'Verifica…' : 'Verifica disponibilità'}
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={remoteCheck?.status !== 'ok'}
                    onClick={() => void handleSaveRemote()}
                  >
                    Applica
                  </button>
                </div>

                {remoteCheck && !remoteCheck.checking && (
                  <div
                    className={`notice ${
                      remoteCheck.status === 'ok'
                        ? 'ok'
                        : remoteCheck.status === 'blocked'
                          ? 'warn'
                          : 'danger'
                    }`}
                  >
                    <span>
                      {remoteCheck.status === 'ok'
                        ? `Immagine disponibile (${remoteCheck.width}×${remoteCheck.height} px).`
                        : remoteCheck.error || 'Impossibile verificare la disponibilità dell\'immagine.'}
                    </span>
                  </div>
                )}

                {/^https?:\/\//i.test(remoteUrl.trim()) && (
                  <div
                    style={{
                      maxWidth: 260,
                      borderRadius: 8,
                      overflow: 'hidden',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                    }}
                  >
                    <SafeThumbImage
                      src={remoteUrl.trim()}
                      alt="Anteprima URL remoto"
                      style={{ width: '100%', display: 'block' }}
                      iconSize={24}
                    />
                  </div>
                )}
              </div>
            )}

            {tab === 'placeholder' && (
              <div className="picker-grid">
                {(
                  [
                    { variant: 'film', label: 'Fotogramma' },
                    { variant: 'clapperboard', label: 'Ciak' },
                  ] as const
                ).map(({ variant, label }) => {
                  const isSelected =
                    slot.status === 'placeholder' &&
                    !slot.image &&
                    activeEmptyVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      className={`picker-card ${isSelected ? 'selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => handleUseGenericPlaceholder(variant)}
                    >
                      <div
                        className="picker-img-box"
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          color: 'var(--text-secondary)',
                          aspectRatio: '2 / 3',
                        }}
                      >
                        <EmptyPosterIcon variant={variant} size={32} />
                        <span style={{ fontSize: 11.5 }}>{label}</span>
                      </div>
                      <div className="inline-row" style={{ justifyContent: 'space-between', minHeight: 16 }}>
                        <span className="stat-sub">{isSelected ? 'In uso' : 'Seleziona'}</span>
                        {isSelected && <Check size={13} color="var(--accent)" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
