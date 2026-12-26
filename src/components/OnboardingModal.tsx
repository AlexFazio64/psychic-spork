import React, { useEffect, useId, useRef, useState } from 'react';
import { KeyRound } from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
  onOpenTmdbSettings: () => void;
}

interface OnboardingStep {
  id: string;
  title: string;
  desktopBody: string;
  mobileBody: string;
  noteDesktop?: string;
  noteMobile?: string;
}

const STEPS: readonly OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Benvenuto in PosterGrid',
    desktopBody:
      'Aggiungi i tuoi film nella colonna sinistra, perfeziona impaginazione e stile a destra e premi Esporta immagine dalla barra in alto.',
    mobileBody:
      'Muoviti tra Locandine, Grid e Aspetto con la barra in basso. Dal menu in alto a sinistra gestisci le raccolte, mentre Esporta immagine è sempre in alto a destra.',
  },
  {
    id: 'add-films',
    title: 'Aggiungi i tuoi film',
    desktopBody:
      'Usa Cerca per trovare locandine su TMDB oppure Importa elenco per caricare più titoli in coda. Puoi sempre usare immagini dal dispositivo, link pubblici o copertine vuote.',
    mobileBody:
      'Apri Locandine e scegli Cerca o Importa elenco per aggiungere uno o più film. In alternativa puoi caricare dal dispositivo, usare un link pubblico o lasciare una copertina vuota.',
  },
  {
    id: 'organize',
    title: 'Organizza le Locandine',
    desktopBody:
      'Riordina trascinando le card o digitando il numero di posizione. Ogni scheda ti permette di filtrare, duplicare, rimuovere o applicare un ritocco solo a quella locandina.',
    mobileBody:
      'Nella vista Locandine trascina dalla maniglia laterale o imposta la posizione numerica. Da ogni card puoi anche duplicare, rimuovere o ritoccare la singola copertina.',
  },
  {
    id: 'style',
    title: 'Personalizza l’Aspetto',
    desktopBody:
      'Nel pannello destro trovi Impaginazione (formato Grid, spazi e Prospettiva) e Aspetto: sfondo, cornice e ombra, inquadratura, titolo e anno con anteprima immediata.',
    mobileBody:
      'Nella vista Aspetto regoli Impaginazione e stile grafico: sfondo, cornice e ombra, inquadratura, titolo e anno. Ogni modifica si riflette subito sulla Grid.',
  },
  {
    id: 'preview',
    title: 'Esplora l’anteprima',
    desktopBody:
      'Usa rotella e trascinamento per ingrandire e spostarti sulla Grid. Dalla barra centrale puoi attivare Luce sala per isolare la locandina selezionata o aprire lo schermo intero.',
    mobileBody:
      'Usa il pizzico e lo scorrimento sulla vista Grid per esplorare ogni dettaglio. Dal pannello in alto attivi Luce sala per concentrarti su una locandina o lo schermo intero.',
  },
  {
    id: 'tmdb-privacy',
    title: 'Chiave TMDB e privacy',
    desktopBody:
      'La ricerca su TMDB richiede una chiave personale gratuita, salvata solo in questo browser. Puoi configurarla ora oppure iniziare subito con immagini dal dispositivo.',
    mobileBody:
      'Per cercare su TMDB serve una chiave personale gratuita, salvata solo su questo dispositivo. Puoi inserirla ora oppure iniziare subito con immagini locali.',
    noteDesktop: 'Raccolte e impostazioni restano in locale: nessun account richiesto.',
    noteMobile: 'Raccolte e impostazioni restano sul dispositivo: nessun account richiesto.',
  },
];

function useIsMobileViewport(): boolean {
  const query = '(max-width: 1024px)';
  const getInitial = () => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(query).matches;
    }
    return window.innerWidth <= 1024;
  };

  const [isMobile, setIsMobile] = useState<boolean>(getInitial);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

function WireframeArtwork({ stepIndex, isMobile }: { stepIndex: number; isMobile: boolean }) {
  const panel = 'var(--bg-panel)';
  const surface = 'var(--bg-surface)';
  const input = 'var(--bg-input)';
  const stroke = 'var(--border-subtle)';
  const strokeStrong = 'var(--border-strong)';
  const accent = 'var(--accent)';
  const accentSoft = 'var(--accent-soft)';
  const muted = 'var(--text-muted)';

  if (!isMobile) {
    return (
      <svg className="onboarding-wireframe" viewBox="0 0 360 176" aria-hidden="true">
        <rect x="1" y="1" width="358" height="174" rx="6" fill={input} stroke={stroke} />

        {/* Step 0: 3-column desktop overview */}
        {stepIndex === 0 && (
          <>
            <rect x="1" y="1" width="358" height="24" rx="5" fill={panel} stroke={stroke} />
            <rect x="12" y="9" width="54" height="8" rx="2" fill={strokeStrong} />
            <rect x="140" y="8" width="80" height="10" rx="2" fill={surface} stroke={stroke} />
            <rect x="292" y="7" width="56" height="12" rx="2" fill={accent} />

            <rect x="10" y="34" width="76" height="132" rx="3" fill={panel} stroke={strokeStrong} />
            <rect x="18" y="44" width="60" height="10" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="18" y="62" width="60" height="18" rx="2" fill={surface} stroke={stroke} />
            <rect x="18" y="86" width="60" height="18" rx="2" fill={surface} stroke={stroke} />
            <rect x="18" y="110" width="60" height="18" rx="2" fill={surface} stroke={stroke} />

            <rect x="96" y="34" width="168" height="132" rx="3" fill={surface} stroke={stroke} />
            <g fill={panel} stroke={strokeStrong}>
              <rect x="116" y="50" width="38" height="48" rx="2" />
              <rect x="161" y="50" width="38" height="48" rx="2" />
              <rect x="206" y="50" width="38" height="48" rx="2" />
              <rect x="116" y="104" width="38" height="48" rx="2" />
              <rect x="161" y="104" width="38" height="48" rx="2" />
              <rect x="206" y="104" width="38" height="48" rx="2" />
            </g>

            <rect x="274" y="34" width="76" height="132" rx="3" fill={panel} stroke={strokeStrong} />
            <rect x="282" y="44" width="28" height="8" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="314" y="44" width="28" height="8" rx="2" fill={surface} stroke={stroke} />
            <rect x="282" y="62" width="60" height="4" rx="2" fill={strokeStrong} />
            <rect x="282" y="72" width="44" height="4" rx="2" fill={accent} />
            <rect x="282" y="88" width="60" height="22" rx="2" fill={surface} stroke={stroke} />
            <rect x="282" y="118" width="60" height="4" rx="2" fill={strokeStrong} />
            <rect x="282" y="128" width="36" height="4" rx="2" fill={strokeStrong} />
          </>
        )}

        {/* Step 1: Search / Batch / Local / Link / Empty */}
        {stepIndex === 1 && (
          <>
            <rect x="28" y="20" width="304" height="136" rx="4" fill={panel} stroke={stroke} />
            <rect x="42" y="32" width="84" height="18" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="132" y="32" width="84" height="18" rx="2" fill={surface} stroke={stroke} />
            <rect x="222" y="32" width="96" height="18" rx="2" fill={surface} stroke={stroke} />
            <rect x="42" y="60" width="276" height="18" rx="2" fill={input} stroke={strokeStrong} />
            <circle cx="304" cy="69" r="4" fill="none" stroke={accent} strokeWidth="1.5" />
            <g>
              <rect x="42" y="88" width="62" height="54" rx="2" fill={surface} stroke={accent} />
              <rect x="113" y="88" width="62" height="54" rx="2" fill={surface} stroke={stroke} />
              <rect x="184" y="88" width="62" height="54" rx="2" fill={surface} stroke={stroke} />
              <rect x="255" y="88" width="63" height="54" rx="2" fill={input} stroke={strokeStrong} strokeDasharray="3 3" />
              <line x1="286" y1="108" x2="286" y2="122" stroke={muted} strokeWidth="1.5" />
              <line x1="279" y1="115" x2="293" y2="115" stroke={muted} strokeWidth="1.5" />
            </g>
          </>
        )}

        {/* Step 2: Reorderable filmstrip list */}
        {stepIndex === 2 && (
          <>
            {[0, 1, 2].map((row) => {
              const y = 20 + row * 48;
              const active = row === 1;
              return (
                <g key={row}>
                  <rect
                    x="56"
                    y={y}
                    width="248"
                    height="38"
                    rx="3"
                    fill={active ? accentSoft : panel}
                    stroke={active ? accent : strokeStrong}
                  />
                  <rect x="56" y={y} width="9" height="38" rx="2" fill={surface} />
                  <rect x="295" y={y} width="9" height="38" rx="2" fill={surface} />
                  <circle cx="74" cy={y + 13} r="1.5" fill={muted} />
                  <circle cx="79" cy={y + 13} r="1.5" fill={muted} />
                  <circle cx="74" cy={y + 19} r="1.5" fill={muted} />
                  <circle cx="79" cy={y + 19} r="1.5" fill={muted} />
                  <rect x="86" y={y + 6} width="18" height="26" rx="1.5" fill={surface} stroke={stroke} />
                  <rect x="112" y={y + 9} width={row === 0 ? 86 : row === 1 ? 104 : 68} height="6" rx="2" fill={active ? accent : strokeStrong} />
                  <rect x="112" y={y + 21} width="42" height="5" rx="2" fill={stroke} />
                  <rect x="242" y={y + 13} width="14" height="12" rx="2" fill={surface} stroke={stroke} />
                  <rect x="260" y={y + 13} width="14" height="12" rx="2" fill={surface} stroke={stroke} />
                  <rect x="278" y={y + 13} width="12" height="12" rx="2" fill={surface} stroke={active ? accent : stroke} />
                </g>
              );
            })}
          </>
        )}

        {/* Step 3: Aspect / Style inspector */}
        {stepIndex === 3 && (
          <>
            <rect x="24" y="20" width="176" height="136" rx="4" fill={panel} stroke={stroke} />
            <rect x="48" y="34" width="128" height="108" rx="6" fill={surface} stroke={accent} strokeWidth="2" />
            <rect x="64" y="48" width="96" height="62" rx="3" fill={input} stroke={strokeStrong} />
            <rect x="128" y="54" width="24" height="10" rx="2" fill={accent} />
            <rect x="64" y="120" width="76" height="8" rx="2" fill={strokeStrong} />

            <rect x="212" y="20" width="124" height="136" rx="4" fill={panel} stroke={strokeStrong} />
            <rect x="224" y="34" width="46" height="12" rx="2" fill={surface} stroke={stroke} />
            <rect x="276" y="34" width="48" height="12" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="224" y="58" width="100" height="4" rx="2" fill={stroke} />
            <rect x="224" y="58" width="64" height="4" rx="2" fill={accent} />
            <circle cx="288" cy="60" r="5" fill={accent} />
            <rect x="224" y="76" width="100" height="4" rx="2" fill={stroke} />
            <rect x="224" y="76" width="38" height="4" rx="2" fill={accent} />
            <circle cx="262" cy="78" r="5" fill={accent} />
            <g fill={surface} stroke={stroke}>
              <rect x="224" y="96" width="20" height="16" rx="2" />
              <rect x="250" y="96" width="20" height="16" rx="2" stroke={accent} fill={accentSoft} />
              <rect x="276" y="96" width="20" height="16" rx="2" />
              <rect x="302" y="96" width="22" height="16" rx="2" />
              <rect x="224" y="120" width="100" height="22" rx="2" />
            </g>
          </>
        )}

        {/* Step 4: Preview / Zoom / Focus / Fullscreen */}
        {stepIndex === 4 && (
          <>
            <rect x="24" y="18" width="312" height="140" rx="4" fill={panel} stroke={stroke} />
            <rect x="122" y="28" width="116" height="18" rx="3" fill={surface} stroke={strokeStrong} />
            <circle cx="136" cy="37" r="3" fill={muted} />
            <rect x="148" y="34" width="24" height="6" rx="2" fill={strokeStrong} />
            <rect x="180" y="32" width="26" height="10" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="214" y="33" width="12" height="8" rx="1" fill="none" stroke={muted} strokeWidth="1.2" />

            <g opacity="0.32" fill={surface} stroke={stroke}>
              <rect x="78" y="58" width="44" height="82" rx="2" />
              <rect x="238" y="58" width="44" height="82" rx="2" />
            </g>
            <rect x="132" y="54" width="96" height="92" rx="3" fill={surface} stroke={accent} strokeWidth="2" />
            <rect x="146" y="68" width="68" height="52" rx="2" fill={accentSoft} />
            <rect x="146" y="128" width="48" height="6" rx="2" fill={strokeStrong} />
          </>
        )}

        {/* Step 5: TMDB Key + Local Privacy */}
        {stepIndex === 5 && (
          <>
            <rect x="52" y="24" width="256" height="128" rx="4" fill={panel} stroke={strokeStrong} />
            <rect x="72" y="42" width="32" height="32" rx="6" fill={accentSoft} stroke={accent} />
            <circle cx="88" cy="54" r="5" fill="none" stroke={accent} strokeWidth="1.8" />
            <line x1="88" y1="59" x2="88" y2="67" stroke={accent} strokeWidth="1.8" />
            <line x1="88" y1="64" x2="93" y2="64" stroke={accent} strokeWidth="1.8" />
            <rect x="116" y="46" width="120" height="8" rx="2" fill={strokeStrong} />
            <rect x="116" y="60" width="84" height="6" rx="2" fill={stroke} />
            <rect x="72" y="88" width="216" height="22" rx="3" fill={input} stroke={strokeStrong} />
            <rect x="82" y="96" width="124" height="6" rx="2" fill={muted} opacity="0.55" />
            <rect x="72" y="122" width="142" height="12" rx="2" fill={surface} stroke={stroke} />
            <circle cx="84" cy="128" r="3" fill={accent} />
            <rect x="93" y="126" width="96" height="4" rx="2" fill={strokeStrong} />
          </>
        )}
      </svg>
    );
  }

  // Dedicated mobile wireframe layouts (portrait phone frame)
  return (
    <svg className="onboarding-wireframe onboarding-wireframe-mobile" viewBox="0 0 220 184" aria-hidden="true">
      <rect x="52" y="6" width="116" height="172" rx="14" fill={input} stroke={strokeStrong} strokeWidth="1.5" />
      <rect x="56" y="18" width="108" height="148" rx="4" fill={panel} stroke={stroke} />

      {/* Mobile TopBar */}
      <rect x="56" y="18" width="108" height="18" rx="2" fill={surface} stroke={stroke} />
      <line x1="63" y1="24" x2="72" y2="24" stroke={muted} strokeWidth="1.4" />
      <line x1="63" y1="27" x2="72" y2="27" stroke={muted} strokeWidth="1.4" />
      <line x1="63" y1="30" x2="72" y2="30" stroke={muted} strokeWidth="1.4" />
      <rect x="95" y="24" width="30" height="6" rx="2" fill={strokeStrong} />
      <rect x="136" y="23" width="22" height="8" rx="2" fill={accent} />

      {/* Mobile Bottom Nav */}
      <rect x="56" y="144" width="108" height="22" rx="2" fill={surface} stroke={stroke} />
      <rect x="64" y="150" width="24" height="10" rx="2" fill={stepIndex === 1 || stepIndex === 2 ? accentSoft : input} stroke={stepIndex === 1 || stepIndex === 2 ? accent : stroke} />
      <rect x="98" y="150" width="24" height="10" rx="2" fill={stepIndex === 0 || stepIndex === 4 ? accentSoft : input} stroke={stepIndex === 0 || stepIndex === 4 ? accent : stroke} />
      <rect x="132" y="150" width="24" height="10" rx="2" fill={stepIndex === 3 ? accentSoft : input} stroke={stepIndex === 3 ? accent : stroke} />

      {stepIndex === 0 && (
        <g fill={surface} stroke={strokeStrong}>
          <rect x="68" y="48" width="38" height="40" rx="2" />
          <rect x="114" y="48" width="38" height="40" rx="2" />
          <rect x="68" y="96" width="38" height="40" rx="2" />
          <rect x="114" y="96" width="38" height="40" rx="2" />
        </g>
      )}

      {stepIndex === 1 && (
        <>
          <rect x="64" y="44" width="42" height="12" rx="2" fill={accentSoft} stroke={accent} />
          <rect x="110" y="44" width="46" height="12" rx="2" fill={surface} stroke={stroke} />
          <rect x="64" y="62" width="92" height="14" rx="2" fill={input} stroke={strokeStrong} />
          <rect x="64" y="84" width="42" height="50" rx="2" fill={surface} stroke={accent} />
          <rect x="114" y="84" width="42" height="50" rx="2" fill={input} stroke={strokeStrong} strokeDasharray="3 2" />
        </>
      )}

      {stepIndex === 2 && (
        <>
          {[0, 1, 2].map((row) => {
            const y = 44 + row * 32;
            const active = row === 1;
            return (
              <g key={row}>
                <rect x="64" y={y} width="92" height="26" rx="2" fill={active ? accentSoft : surface} stroke={active ? accent : strokeStrong} />
                <rect x="70" y={y + 5} width="12" height="16" rx="1" fill={panel} stroke={stroke} />
                <rect x="88" y={y + 7} width="44" height="5" rx="2" fill={active ? accent : strokeStrong} />
                <rect x="88" y={y + 15} width="26" height="4" rx="2" fill={stroke} />
              </g>
            );
          })}
        </>
      )}

      {stepIndex === 3 && (
        <>
          <rect x="64" y="44" width="92" height="36" rx="3" fill={surface} stroke={accent} />
          <rect x="72" y="52" width="76" height="20" rx="2" fill={input} stroke={stroke} />
          <rect x="64" y="90" width="92" height="4" rx="2" fill={stroke} />
          <rect x="64" y="90" width="56" height="4" rx="2" fill={accent} />
          <circle cx="120" cy="92" r="4" fill={accent} />
          <rect x="64" y="106" width="92" height="4" rx="2" fill={stroke} />
          <rect x="64" y="106" width="32" height="4" rx="2" fill={accent} />
          <circle cx="96" cy="108" r="4" fill={accent} />
          <g fill={surface} stroke={stroke}>
            <rect x="64" y="120" width="26" height="16" rx="2" />
            <rect x="97" y="120" width="26" height="16" rx="2" fill={accentSoft} stroke={accent} />
            <rect x="130" y="120" width="26" height="16" rx="2" />
          </g>
        </>
      )}

      {stepIndex === 4 && (
        <>
          <rect x="68" y="44" width="84" height="14" rx="2" fill={surface} stroke={strokeStrong} />
          <rect x="74" y="48" width="20" height="6" rx="1.5" fill={accentSoft} stroke={accent} />
          <rect x="128" y="47" width="12" height="8" rx="1" fill="none" stroke={muted} strokeWidth="1.2" />
          <rect x="66" y="68" width="24" height="64" rx="2" fill={surface} stroke={stroke} opacity="0.35" />
          <rect x="130" y="68" width="24" height="64" rx="2" fill={surface} stroke={stroke} opacity="0.35" />
          <rect x="92" y="64" width="36" height="72" rx="2" fill={surface} stroke={accent} strokeWidth="1.8" />
        </>
      )}

      {stepIndex === 5 && (
        <>
          <rect x="94" y="46" width="32" height="32" rx="6" fill={accentSoft} stroke={accent} />
          <circle cx="110" cy="58" r="5" fill="none" stroke={accent} strokeWidth="1.6" />
          <line x1="110" y1="63" x2="110" y2="70" stroke={accent} strokeWidth="1.6" />
          <rect x="68" y="88" width="84" height="18" rx="2" fill={input} stroke={strokeStrong} />
          <rect x="76" y="95" width="46" height="4" rx="2" fill={muted} opacity="0.55" />
          <rect x="68" y="116" width="84" height="16" rx="2" fill={surface} stroke={stroke} />
          <circle cx="78" cy="124" r="2.8" fill={accent} />
          <rect x="86" y="122" width="54" height="4" rx="2" fill={strokeStrong} />
        </>
      )}
    </svg>
  );
}

export function OnboardingModal({
  open,
  onFinish,
  onOpenTmdbSettings,
}: OnboardingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const closingIntentionallyRef = useRef(false);
  const continueBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [confirmSkip, setConfirmSkip] = useState(false);

  const isMobile = useIsMobileViewport();
  const titleId = useId();
  const confirmMsgId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !wasOpenRef.current) {
      setStepIndex(0);
      setConfirmSkip(false);
      closingIntentionallyRef.current = false;
      if (!dialog.open) {
        dialog.showModal();
      }
      nextBtnRef.current?.focus();
    } else if (!open && wasOpenRef.current && dialog.open) {
      closingIntentionallyRef.current = true;
      dialog.close();
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (confirmSkip) {
      continueBtnRef.current?.focus();
    }
  }, [confirmSkip]);

  const closeAndFinish = () => {
    closingIntentionallyRef.current = true;
    dialogRef.current?.close();
    onFinish();
  };

  const closeAndOpenSettings = () => {
    closingIntentionallyRef.current = true;
    dialogRef.current?.close();
    onOpenTmdbSettings();
  };

  const requestSkipConfirm = () => {
    setConfirmSkip(true);
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    requestSkipConfirm();
  };

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    if (!closingIntentionallyRef.current && open) {
      onFinish();
    }
    closingIntentionallyRef.current = false;
  };

  const step = STEPS[stepIndex]!;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;
  const body = isMobile ? step.mobileBody : step.desktopBody;
  const note = isMobile ? step.noteMobile : step.noteDesktop;
  const reopenHint = isMobile
    ? 'Puoi riaprirla quando vuoi da Guida introduttiva nel menu in alto a sinistra.'
    : 'Puoi riaprirla quando vuoi dall’icona ? nella barra in alto.';

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog onboarding-dialog"
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClose={handleClose}
    >
      {open && (
        <div className="modal-inner onboarding-inner">
          <div className="modal-header onboarding-header">
            <h1 id={titleId} className="onboarding-title">
              {step.title}
            </h1>
            <button
              type="button"
              className="btn btn-ghost btn-sm onboarding-skip-btn"
              style={{ visibility: confirmSkip ? 'hidden' : 'visible' }}
              tabIndex={confirmSkip ? -1 : 0}
              onClick={requestSkipConfirm}
            >
              Salta
            </button>
          </div>

          <div className="onboarding-body">
            <div className="onboarding-visual">
              <WireframeArtwork stepIndex={stepIndex} isMobile={isMobile} />
            </div>

            <div className="onboarding-copy">
              <p className="onboarding-desc">{body}</p>
              {note && <p className="onboarding-note">{note}</p>}
            </div>

            <div
              className="onboarding-confirm-bar"
              style={{ visibility: confirmSkip ? 'visible' : 'hidden' }}
              aria-hidden={!confirmSkip}
            >
              <p id={confirmMsgId} className="onboarding-confirm-text">
                Vuoi uscire dalla guida? {reopenHint}
              </p>
            </div>
          </div>

          <div className="modal-footer onboarding-footer">
            <div className="onboarding-dots" aria-hidden="true">
              {STEPS.map((s, idx) => (
                <span
                  key={s.id}
                  className={`onboarding-dot ${idx === stepIndex ? 'active' : ''}`}
                />
              ))}
            </div>

            <div className="onboarding-actions">
              {confirmSkip ? (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={closeAndFinish}
                  >
                    Esci dalla guida
                  </button>
                  <button
                    ref={continueBtnRef}
                    type="button"
                    className="btn btn-primary"
                    aria-describedby={confirmMsgId}
                    onClick={() => setConfirmSkip(false)}
                  >
                    Continua
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={isFirst}
                    onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  >
                    Indietro
                  </button>
                  {isLast && (
                    <button
                      type="button"
                      className="btn"
                      onClick={closeAndOpenSettings}
                    >
                      <KeyRound size={14} />
                      <span>Configura TMDB</span>
                    </button>
                  )}
                  <button
                    ref={nextBtnRef}
                    type="button"
                    className="btn btn-primary"
                    autoFocus
                    onClick={() => {
                      if (isLast) {
                        closeAndFinish();
                      } else {
                        setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1));
                      }
                    }}
                  >
                    {isLast ? 'Inizia' : 'Avanti'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
