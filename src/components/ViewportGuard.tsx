import { useEffect, useState } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';
import { classifyViewport, type ViewportAssessment } from '../domain/viewport.ts';

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function measureViewport(): ViewportAssessment {
  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  const height = window.innerHeight || document.documentElement.clientHeight || 0;
  return classifyViewport(width, height, {
    isEditableFocused: isEditableElement(document.activeElement),
  });
}

export function ViewportGuard() {
  const [assessment, setAssessment] = useState<ViewportAssessment>(() => measureViewport());

  useEffect(() => {
    const update = () => {
      setAssessment(measureViewport());
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  if (assessment.status === 'ok') return null;

  const isRotate = assessment.status === 'rotate-portrait';

  return (
    <div
      className="viewport-guard"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="viewport-guard-title"
      aria-describedby="viewport-guard-desc"
    >
      <div className="viewport-guard-card">
        <div className={`viewport-guard-icon ${isRotate ? 'rotate' : ''}`} aria-hidden="true">
          {isRotate ? <Smartphone size={40} /> : <Maximize2 size={36} />}
        </div>
        <h2 id="viewport-guard-title">
          {isRotate ? 'Ruota il dispositivo in verticale' : 'Spazio dello schermo insufficiente'}
        </h2>
        <p id="viewport-guard-desc">
          {isRotate
            ? "Su smartphone lo studio richiede l'orientamento verticale per offrire spazio sufficiente al collage e agli strumenti di modifica."
            : `Ingrandisci la finestra o disattiva la vista divisa (dimensioni minime: ${assessment.minWidth} × ${assessment.minHeight} px).`}
        </p>
        <span className="pill neutral">
          {assessment.width} × {assessment.height} px
        </span>
      </div>
    </div>
  );
}
