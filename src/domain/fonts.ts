export type GoogleFontCategory = 'sans' | 'serif' | 'display' | 'mono';

export interface GoogleFontEntry {
  id: string;
  label: string;
  family: string;
  fallback: string;
  category: GoogleFontCategory;
  googleSpec: string;
  preloaded?: boolean;
}

export const GOOGLE_FONT_CATALOG: readonly GoogleFontEntry[] = [
  // Sans-serif
  {
    id: 'sans',
    label: 'Inter',
    family: 'Inter',
    fallback: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    category: 'sans',
    googleSpec: 'Inter:wght@400;500;600;700',
    preloaded: true,
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    family: 'Montserrat',
    fallback: "'Helvetica Neue', Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Montserrat:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'poppins',
    label: 'Poppins',
    family: 'Poppins',
    fallback: "'Helvetica Neue', Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Poppins:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'roboto',
    label: 'Roboto',
    family: 'Roboto',
    fallback: "Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Roboto:ital,wght@0,400;0,500;0,700;1,400;1,700',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    family: 'DM Sans',
    fallback: "Arial, sans-serif",
    category: 'sans',
    googleSpec: 'DM+Sans:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'space-grotesk',
    label: 'Space Grotesk',
    family: 'Space Grotesk',
    fallback: "Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Space+Grotesk:wght@400;600;700',
  },
  {
    id: 'raleway',
    label: 'Raleway',
    family: 'Raleway',
    fallback: "Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Raleway:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'lato',
    label: 'Lato',
    family: 'Lato',
    fallback: "Arial, sans-serif",
    category: 'sans',
    googleSpec: 'Lato:ital,wght@0,400;0,700;1,400;1,700',
  },

  // Serif & Editoriali
  {
    id: 'serif',
    label: 'Playfair Display',
    family: 'Playfair Display',
    fallback: "Georgia, 'Times New Roman', serif",
    category: 'serif',
    googleSpec: 'Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    family: 'Cinzel',
    fallback: "Georgia, 'Times New Roman', serif",
    category: 'serif',
    googleSpec: 'Cinzel:wght@400;600;700',
  },
  {
    id: 'cormorant-garamond',
    label: 'Cormorant Garamond',
    family: 'Cormorant Garamond',
    fallback: "Georgia, 'Times New Roman', serif",
    category: 'serif',
    googleSpec: 'Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'merriweather',
    label: 'Merriweather',
    family: 'Merriweather',
    fallback: "Georgia, serif",
    category: 'serif',
    googleSpec: 'Merriweather:ital,wght@0,400;0,700;1,400;1,700',
  },
  {
    id: 'libre-baskerville',
    label: 'Libre Baskerville',
    family: 'Libre Baskerville',
    fallback: "Georgia, serif",
    category: 'serif',
    googleSpec: 'Libre+Baskerville:ital,wght@0,400;0,700;1,400',
  },
  {
    id: 'lora',
    label: 'Lora',
    family: 'Lora',
    fallback: "Georgia, serif",
    category: 'serif',
    googleSpec: 'Lora:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700',
  },
  {
    id: 'dm-serif-display',
    label: 'DM Serif Display',
    family: 'DM Serif Display',
    fallback: "Georgia, serif",
    category: 'serif',
    googleSpec: 'DM+Serif+Display:ital@0;1',
  },

  // Display & Cinema
  {
    id: 'display',
    label: 'Oswald',
    family: 'Oswald',
    fallback: "'Arial Narrow', Impact, sans-serif",
    category: 'display',
    googleSpec: 'Oswald:wght@400;600;700',
  },
  {
    id: 'bebas-neue',
    label: 'Bebas Neue',
    family: 'Bebas Neue',
    fallback: "'Arial Narrow', Impact, sans-serif",
    category: 'display',
    googleSpec: 'Bebas+Neue',
  },
  {
    id: 'anton',
    label: 'Anton',
    family: 'Anton',
    fallback: "Impact, 'Arial Narrow', sans-serif",
    category: 'display',
    googleSpec: 'Anton',
  },
  {
    id: 'archivo-black',
    label: 'Archivo Black',
    family: 'Archivo Black',
    fallback: "'Arial Black', Impact, sans-serif",
    category: 'display',
    googleSpec: 'Archivo+Black',
  },
  {
    id: 'abril-fatface',
    label: 'Abril Fatface',
    family: 'Abril Fatface',
    fallback: "Georgia, serif",
    category: 'display',
    googleSpec: 'Abril+Fatface',
  },
  {
    id: 'righteous',
    label: 'Righteous',
    family: 'Righteous',
    fallback: "Arial, sans-serif",
    category: 'display',
    googleSpec: 'Righteous',
  },

  // Monospace & Scrittura
  {
    id: 'mono',
    label: 'JetBrains Mono',
    family: 'JetBrains Mono',
    fallback: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    category: 'mono',
    googleSpec: 'JetBrains+Mono:ital,wght@0,400;0,600;0,700;1,400',
    preloaded: true,
  },
  {
    id: 'space-mono',
    label: 'Space Mono',
    family: 'Space Mono',
    fallback: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    category: 'mono',
    googleSpec: 'Space+Mono:ital,wght@0,400;0,700;1,400;1,700',
  },
  {
    id: 'caveat',
    label: 'Caveat',
    family: 'Caveat',
    fallback: 'cursive',
    category: 'mono',
    googleSpec: 'Caveat:wght@400;600;700',
  },
  {
    id: 'permanent-marker',
    label: 'Permanent Marker',
    family: 'Permanent Marker',
    fallback: 'cursive',
    category: 'mono',
    googleSpec: 'Permanent+Marker',
  },
];

const CATEGORY_LABELS: Record<GoogleFontCategory, string> = {
  sans: 'Sans-serif',
  serif: 'Serif & Editoriali',
  display: 'Display & Cinema',
  mono: 'Monospace & Scrittura',
};

export const GOOGLE_FONT_GROUPS: ReadonlyArray<{
  category: GoogleFontCategory;
  label: string;
  fonts: readonly GoogleFontEntry[];
}> = (['sans', 'serif', 'display', 'mono'] as const).map((category) => ({
  category,
  label: CATEGORY_LABELS[category],
  fonts: GOOGLE_FONT_CATALOG.filter((f) => f.category === category),
}));

const FONT_BY_ID = new Map<string, GoogleFontEntry>(
  GOOGLE_FONT_CATALOG.map((entry) => [entry.id, entry]),
);

export const FONT_ID_SET = new Set<string>(GOOGLE_FONT_CATALOG.map((f) => f.id));

export function isKnownFontId(id: string): boolean {
  return FONT_ID_SET.has(id);
}

export function getFontCssStack(fontId: string): string {
  const entry = FONT_BY_ID.get(fontId) ?? FONT_BY_ID.get('sans')!;
  return `'${entry.family}', ${entry.fallback}`;
}

const injectedFonts = new Set<string>();

export function ensureGoogleFontsLoaded(fontIds: Iterable<string>): void {
  if (typeof document === 'undefined' || !document.head) return;

  for (const id of fontIds) {
    const entry = FONT_BY_ID.get(id);
    if (!entry || entry.preloaded || injectedFonts.has(entry.id)) continue;

    if (document.head.querySelector(`link[data-pg-font="${entry.id}"]`)) {
      injectedFonts.add(entry.id);
      continue;
    }

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.crossOrigin = 'anonymous';
    link.setAttribute('data-pg-font', entry.id);
    link.href = `https://fonts.googleapis.com/css2?family=${entry.googleSpec}&display=swap`;
    document.head.appendChild(link);
    injectedFonts.add(entry.id);
  }
}
