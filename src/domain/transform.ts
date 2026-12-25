export type CanvasTransformPreset =
  | 'none'
  | 'isometric'
  | 'tilt-left'
  | 'tilt-right'
  | 'rotate-tilt'
  | 'custom';

export interface CanvasTransform {
  preset: CanvasTransformPreset;
  rotateX: number; // -75..75 deg
  rotateY: number; // -75..75 deg
  rotateZ: number; // -180..180 deg
  /** Optional orthographic axis-angle (rotate3d) for exact legacy CSS migration & isometric preset. */
  axisX?: number;
  axisY?: number;
  axisZ?: number;
  angle?: number; // deg
}

export interface Affine2D {
  a: number;
  b: number;
  c: number;
  d: number;
}

export const IDENTITY_AFFINE: Affine2D = { a: 1, b: 0, c: 0, d: 1 };

export const DEFAULT_CANVAS_TRANSFORM: CanvasTransform = {
  preset: 'none',
  rotateX: 0,
  rotateY: 0,
  rotateZ: 0,
};

export const CANVAS_TRANSFORM_PRESETS: ReadonlyArray<{
  id: Exclude<CanvasTransformPreset, 'custom'>;
  label: string;
  transform: CanvasTransform;
}> = [
  {
    id: 'none',
    label: 'Piatta',
    transform: { preset: 'none', rotateX: 0, rotateY: 0, rotateZ: 0 },
  },
  {
    id: 'isometric',
    label: 'Isometrica',
    transform: {
      preset: 'isometric',
      rotateX: 0,
      rotateY: 0,
      rotateZ: 0,
      axisX: 0.6,
      axisY: 0.6,
      axisZ: 0.6,
      angle: -55,
    },
  },
  {
    id: 'tilt-left',
    label: 'Inclinata sx',
    transform: { preset: 'tilt-left', rotateX: 22, rotateY: -24, rotateZ: -12 },
  },
  {
    id: 'tilt-right',
    label: 'Inclinata dx',
    transform: { preset: 'tilt-right', rotateX: 22, rotateY: 24, rotateZ: 12 },
  },
  {
    id: 'rotate-tilt',
    label: 'Ruotata -15°',
    transform: { preset: 'rotate-tilt', rotateX: 0, rotateY: 0, rotateZ: -15 },
  },
];

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function mul3x3(
  A: readonly [number, number, number, number, number, number, number, number, number],
  B: readonly [number, number, number, number, number, number, number, number, number],
): [number, number, number, number, number, number, number, number, number] {
  return [
    A[0] * B[0] + A[1] * B[3] + A[2] * B[6],
    A[0] * B[1] + A[1] * B[4] + A[2] * B[7],
    A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
    A[3] * B[0] + A[4] * B[3] + A[5] * B[6],
    A[3] * B[1] + A[4] * B[4] + A[5] * B[7],
    A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
    A[6] * B[0] + A[7] * B[3] + A[8] * B[6],
    A[6] * B[1] + A[7] * B[4] + A[8] * B[7],
    A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
  ];
}

/**
 * Calcola la matrice affine 2D (proiezione ortografica) corrispondente a
 * `rotate3d(ax, ay, az, angle)` o agli angoli Eulero `rotateZ · rotateY · rotateX`.
 * Convenzione Canvas 2D: (x', y') = (a*x + c*y, b*x + d*y).
 */
export function computeCanvasAffineMatrix(transform?: CanvasTransform | null): Affine2D {
  if (!transform) return IDENTITY_AFFINE;

  if (
    typeof transform.angle === 'number' &&
    transform.angle !== 0 &&
    typeof transform.axisX === 'number' &&
    typeof transform.axisY === 'number' &&
    typeof transform.axisZ === 'number'
  ) {
    const len = Math.hypot(transform.axisX, transform.axisY, transform.axisZ);
    if (len > 1e-6) {
      const x = transform.axisX / len;
      const y = transform.axisY / len;
      const z = transform.axisZ / len;
      const rad = degToRad(transform.angle);
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const t = 1 - c;
      return {
        a: t * x * x + c,
        b: t * x * y + s * z,
        c: t * x * y - s * z,
        d: t * y * y + c,
      };
    }
  }

  const rx = degToRad(transform.rotateX || 0);
  const ry = degToRad(transform.rotateY || 0);
  const rz = degToRad(transform.rotateZ || 0);
  if (rx === 0 && ry === 0 && rz === 0) return IDENTITY_AFFINE;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const Rx: [number, number, number, number, number, number, number, number, number] = [
    1, 0, 0,
    0, cx, -sx,
    0, sx, cx,
  ];
  const Ry: [number, number, number, number, number, number, number, number, number] = [
    cy, 0, sy,
    0, 1, 0,
    -sy, 0, cy,
  ];
  const Rz: [number, number, number, number, number, number, number, number, number] = [
    cz, -sz, 0,
    sz, cz, 0,
    0, 0, 1,
  ];

  const R = mul3x3(Rz, mul3x3(Ry, Rx));
  return {
    a: R[0],
    b: R[3],
    c: R[1],
    d: R[4],
  };
}

export function isIdentityAffine(m: Affine2D, eps = 1e-5): boolean {
  return (
    Math.abs(m.a - 1) < eps &&
    Math.abs(m.b) < eps &&
    Math.abs(m.c) < eps &&
    Math.abs(m.d - 1) < eps
  );
}

export function hasActiveCanvasTransform(transform?: CanvasTransform | null): boolean {
  return !isIdentityAffine(computeCanvasAffineMatrix(transform));
}

export function applyAffine(m: Affine2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m.a * x + m.c * y,
    y: m.b * x + m.d * y,
  };
}

export function invertAffine(m: Affine2D, x: number, y: number): { x: number; y: number } | null {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-4) return null;
  return {
    x: (m.d * x - m.c * y) / det,
    y: (-m.b * x + m.a * y) / det,
  };
}

/**
 * Calcola le dimensioni esatte e centrate del bounding box di un rettangolo W×H
 * dopo l'applicazione della matrice affine `m` rispetto al centro (0,0).
 */
export function computeTransformedSize(
  width: number,
  height: number,
  m: Affine2D,
): { width: number; height: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  return {
    width: Math.abs(m.a) * safeW + Math.abs(m.c) * safeH,
    height: Math.abs(m.b) * safeW + Math.abs(m.d) * safeH,
  };
}

/**
 * Converte automaticamente regole legacy `.collage-root { transform: rotate3d(...) | rotate(...) }`
 * presenti nei vecchi file JSON in una `CanvasTransform` nativa per Canvas 2D.
 */
export function tryParseLegacyTransformCss(css: string): CanvasTransform | null {
  if (!css || !css.trim()) return null;

  const rotate3dMatch = css.match(
    /rotate3d\(\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*deg\s*\)/i,
  );
  if (rotate3dMatch) {
    const axisX = Number(rotate3dMatch[1]);
    const axisY = Number(rotate3dMatch[2]);
    const axisZ = Number(rotate3dMatch[3]);
    const angle = Number(rotate3dMatch[4]);
    if ([axisX, axisY, axisZ, angle].every(Number.isFinite) && angle !== 0) {
      const isIso =
        Math.abs(axisX - 0.6) < 0.01 &&
        Math.abs(axisY - 0.6) < 0.01 &&
        Math.abs(axisZ - 0.6) < 0.01 &&
        Math.abs(angle - -55) < 0.5;
      return {
        preset: isIso ? 'isometric' : 'custom',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        axisX,
        axisY,
        axisZ,
        angle,
      };
    }
  }

  const rxMatch = css.match(/rotateX\(\s*([+-]?\d*\.?\d+)\s*deg\s*\)/i);
  const ryMatch = css.match(/rotateY\(\s*([+-]?\d*\.?\d+)\s*deg\s*\)/i);
  const rzMatch = css.match(/rotateZ?\(\s*([+-]?\d*\.?\d+)\s*deg\s*\)/i);
  if (rxMatch || ryMatch || rzMatch) {
    const rotateX = rxMatch ? Number(rxMatch[1]) : 0;
    const rotateY = ryMatch ? Number(ryMatch[1]) : 0;
    const rotateZ = rzMatch ? Number(rzMatch[1]) : 0;
    if ([rotateX, rotateY, rotateZ].every(Number.isFinite) && (rotateX || rotateY || rotateZ)) {
      return { preset: 'custom', rotateX, rotateY, rotateZ };
    }
  }

  return null;
}
