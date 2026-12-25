import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Film, Image as ImageIcon, Link2, Upload } from 'lucide-react';
import { buildTmdbImageUrl, getMovieImages } from '../api/tmdb.ts';
import {
  classifyAspectRatio,
  filterAndSortImages,
  getAvailableImageLanguages,
  getImageIdentityKey,
  getReusableSlotImages,
  type ReusableCoverOption,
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
    localAssetUrls,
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
    } else if (dialog.open) {
      dialog.close();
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

  const reusableCovers = useMemo(
    () => (slot ? getReusableSlotImages(state.project.items, slot.slotId) : []),
    [state.project.items, slot],
  );

  const currentImageKey = useMemo(() => getImageIdentityKey(slot?.image), [slot?.image]);

  const getCoverThumbUrl = (opt: ReusableCoverOption): string | null => {
    if (opt.image.kind === 'local') {
      return (
        (opt.image.localAssetId && localAssetUrls[opt.image.localAssetId]) ||
        opt.image.embeddedDataUrl ||
        null
      );
    }
    if (opt.image.kind === 'tmdb' && opt.image.filePath) {
      return buildTmdbImageUrl(opt.image.filePath, 'w342');
    }
    return opt.image.previewUrl || opt.image.url || null;
  };

  const handleUseGenericPlaceholder = () => {
    if (!slot) return;
    dispatch({
      type: 'SET_SLOT_IMAGE',
      slotId: slot.slotId,
      status: 'placeholder',
      image: null,
    });
    notify('Placeholder generico applicato allo slot.', 'info');
    closeImagePicker();
  };

  const handleSelectPlaceholderCover = (opt: ReusableCoverOption) => {
    if (!slot) return;
    dispatch({
      type: 'SET_SLOT_IMAGE',
      slotId: slot.slotId,
      status: 'placeholder',
      image: { ...opt.image },
    });
    notify(`Copertina "${opt.label}" impostata come placeholder.`, 'ok');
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
      notify('URL salvato, ma CORS bloccato: l\'export PNG potrebbe richiedere un file locale.', 'warn');
    } else {
      notify('Immagine da URL remoto applicata allo slot.', 'ok');
    }
    closeImagePicker();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-label="Seleziona locandina"
      onClose={closeImagePicker}
    >
      {pickerRequest && slot && (
        <div className="modal-inner">
          <div className="modal-header">
            <h2>
              Locandina — {slot.tmdb?.title || slot.rawQuery || 'Slot'}
            </h2>
            <button className="btn btn-ghost btn-sm" onClick={closeImagePicker}>
              Chiudi
            </button>
          </div>

          <div className="panel-tabs" style={{ padding: '6px 18px' }}>
            <button
              className={`panel-tab ${tab === 'tmdb' ? 'active' : ''}`}
              disabled={!slot.tmdb}
              onClick={() => setTab('tmdb')}
            >
              <ImageIcon size={13} />
              <span>TMDB ({images.length})</span>
            </button>
            <button
              className={`panel-tab ${tab === 'local' ? 'active' : ''}`}
              onClick={() => setTab('local')}
            >
              <Upload size={13} />
              <span>File locale</span>
            </button>
            <button
              className={`panel-tab ${tab === 'remote' ? 'active' : ''}`}
              onClick={() => setTab('remote')}
            >
              <Link2 size={13} />
              <span>URL pubblico</span>
            </button>
            <button
              className={`panel-tab ${tab === 'placeholder' ? 'active' : ''}`}
              onClick={() => setTab('placeholder')}
            >
              <Film size={13} />
              <span>Placeholder ({reusableCovers.length})</span>
            </button>
          </div>

          <div className="modal-body scroller">
            {tab === 'tmdb' && (
              <>
                <div className="inline-row" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
                  <div className="filter-chips">
                    {([
                      ['all', 'Tutti'],
                      ['poster', 'Poster ~2:3'],
                      ['backdrop', 'Backdrop ~16:9'],
                      ['square', 'Quadrati'],
                      ['other', 'Altro'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        className={`chip-btn ${category === val ? 'active' : ''}`}
                        onClick={() => setCategory(val)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-row" style={{ flexWrap: 'wrap' }}>
                    <select
                      className="select"
                      style={{ width: 'auto', height: 28, padding: '0 8px' }}
                      value={language}
                      aria-label="Filtra per lingua"
                      onChange={(e) => setLanguage(e.target.value)}
                    >
                      <option value="all">Tutte le lingue</option>
                      <option value="null">Solo textless (nessun testo)</option>
                      {availableLanguages.map((l) => (
                        <option key={l} value={l}>
                          {l.toUpperCase()}
                        </option>
                      ))}
                    </select>

                    <select
                      className="select"
                      style={{ width: 'auto', height: 28, padding: '0 8px' }}
                      value={sortBy}
                      aria-label="Ordina immagini"
                      onChange={(e) => setSortBy(e.target.value as 'resolution' | 'votes' | 'language')}
                    >
                      <option value="resolution">Risoluzione ↓</option>
                      <option value="votes">Voti ↓</option>
                      <option value="language">Lingua preferita</option>
                    </select>
                  </div>
                </div>

                <div className="inline-row" style={{ gap: 16 }}>
                  <label className="check-row" style={{ fontSize: 11.5 }}>
                    <input
                      type="checkbox"
                      checked={textlessOnly}
                      onChange={(e) => setTextlessOnly(e.target.checked)}
                    />
                    <span>Solo senza testo</span>
                  </label>
                  <label className="check-row" style={{ fontSize: 11.5 }}>
                    <input
                      type="checkbox"
                      checked={includeAllLangs}
                      onChange={(e) => setIncludeAllLangs(e.target.checked)}
                    />
                    <span>Scarica anche altre lingue</span>
                  </label>
                </div>

                {error && <div className="notice danger">{error}</div>}
                {loading && <div className="stat-sub">Caricamento locandine da TMDB…</div>}

                {!loading && !error && filteredImages.length === 0 && (
                  <div className="stat-sub">Nessuna immagine corrisponde ai filtri selezionati.</div>
                )}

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
                  <span className="field-label">URL pubblico immagine (HTTPS)</span>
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
                    {remoteCheck?.checking ? 'Verifica…' : 'Verifica CORS'}
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={!remoteUrl.trim()}
                    onClick={() => void handleSaveRemote()}
                  >
                    Usa questa immagine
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
                        ? `OK per export PNG (${remoteCheck.width}×${remoteCheck.height} px).`
                        : remoteCheck.error || 'Impossibile verificare l\'immagine.'}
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
              <>
                <div className="notice info" style={{ fontSize: 12 }}>
                  <span>
                    Scegli un placeholder generico oppure riutilizza una delle copertine già
                    disponibili negli altri slot del progetto.
                  </span>
                </div>

                <div className="picker-grid">
                  <button
                    type="button"
                    className={`picker-card ${slot.status === 'placeholder' && !slot.image ? 'selected' : ''}`}
                    onClick={handleUseGenericPlaceholder}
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
                      }}
                    >
                      <Film size={28} />
                      <span style={{ fontSize: 11.5 }}>Placeholder generico</span>
                    </div>
                    <div className="picker-meta">
                      <span>Nessuna immagine</span>
                    </div>
                    <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                      <span className="pill neutral">Default</span>
                      {slot.status === 'placeholder' && !slot.image && (
                        <Check size={13} color="var(--accent)" />
                      )}
                    </div>
                  </button>

                  {reusableCovers.map((opt) => {
                    const thumbUrl = getCoverThumbUrl(opt);
                    const isSelected = currentImageKey !== null && currentImageKey === opt.key;
                    const kindLabel =
                      opt.image.kind === 'tmdb'
                        ? 'TMDB'
                        : opt.image.kind === 'local'
                          ? 'Locale'
                          : 'URL';

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        className={`picker-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectPlaceholderCover(opt)}
                      >
                        <div className={`picker-img-box ${opt.image.aspectRatio > 1.2 ? 'wide' : ''}`}>
                          {thumbUrl ? (
                            <SafeThumbImage
                              src={thumbUrl}
                              fallbackSrc={opt.image.previewUrl || opt.image.url || null}
                              alt={opt.label}
                              isLocal={opt.image.kind === 'local'}
                              loading="lazy"
                              iconSize={24}
                            />
                          ) : (
                            <ImageIcon size={24} />
                          )}
                        </div>
                        <div className="picker-meta">
                          <span
                            title={opt.label}
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: '100%',
                            }}
                          >
                            {opt.label}
                          </span>
                        </div>
                        <div className="inline-row" style={{ justifyContent: 'space-between' }}>
                          <span className="pill info">{kindLabel}</span>
                          {isSelected && <Check size={13} color="var(--accent)" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {reusableCovers.length === 0 && (
                  <div className="stat-sub">
                    Non ci sono ancora copertine in altri slot da riutilizzare. Aggiungi prima un
                    film o un&apos;immagine al collage.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
