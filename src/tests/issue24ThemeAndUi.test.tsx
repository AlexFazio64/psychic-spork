import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { createDefaultProject, createEmptySlot } from '../domain/types.ts';
import { PROJECTS_INDEX_KEY, saveProject, saveProjectsIndex } from '../storage/localStore.ts';
import {
  THEME_STORAGE_KEY,
  applyThemePreference,
  loadThemePreference,
} from '../storage/theme.ts';

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    disconnect() {}
    unobserve() {}
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver);

  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
  }
});

function ensureColorSchemeMeta() {
  let meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'color-scheme');
    meta.setAttribute('content', 'light dark');
    document.head.appendChild(meta);
  }
  return meta;
}

describe('Issue #24 Camera Oscura UI & Theme System', () => {
  beforeEach(() => {
    window.localStorage.clear();
    ensureColorSchemeMeta().setAttribute('content', 'light dark');
    delete document.documentElement.dataset.theme;
  });

  it('manages system / dark / light theme preference and removes key on system reset', () => {
    expect(loadThemePreference()).toBe('system');

    applyThemePreference('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    applyThemePreference('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    applyThemePreference('system');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light dark');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('renders mixed Serif + Sans PosterGrid wordmark, switches theme immediately from Settings, and reacts to storage/matchMedia events', () => {
    const mediaListeners = new Set<(e: MediaQueryListEvent) => void>();
    const originalMatchMedia = window.matchMedia;
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: (_event: string, cb: (e: MediaQueryListEvent) => void) => {
          mediaListeners.add(cb);
        },
        removeEventListener: (_event: string, cb: (e: MediaQueryListEvent) => void) => {
          mediaListeners.delete(cb);
        },
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })),
    );

    try {
      const { container } = render(<App />);

      const serif = container.querySelector('.brand-word-serif');
      const sans = container.querySelector('.brand-word-sans');
      expect(serif?.textContent).toBe('Poster');
      expect(sans?.textContent).toBe('Grid');

      // Open Settings modal and click Chiaro
      fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }));
      expect(screen.getByRole('button', { name: /Segui dispositivo/i }).getAttribute('aria-pressed')).toBe('true');

      const lightBtn = screen.getByRole('button', { name: /^Chiaro/i });
      fireEvent.click(lightBtn);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(lightBtn.getAttribute('aria-pressed')).toBe('true');

      // External OS change must NOT erase explicit pinned 'light' preference
      act(() => {
        for (const cb of mediaListeners) {
          cb({ matches: true } as MediaQueryListEvent);
        }
      });
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(lightBtn.getAttribute('aria-pressed')).toBe('true');

      // Cross-tab storage event syncs theme
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }),
        );
      });
      expect(document.documentElement.dataset.theme).toBe('dark');

      // Switch back to Segui dispositivo removes stored key
      const systemBtn = screen.getByRole('button', { name: /Segui dispositivo/i });
      fireEvent.click(systemBtn);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
      expect(document.documentElement.dataset.theme).toBeUndefined();
    } finally {
      vi.stubGlobal('matchMedia', originalMatchMedia);
    }
  });

  it('enforces contextual incompatibilities in Aspetto: Allunga disables position, Doppia bumps width >= 3, corners toggle Uniforme/Singoli', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('tab', { name: /Aspetto/i }));

    // Corners default to Uniforme -> switching to Singoli reveals 4 corner inputs
    expect(screen.queryByRole('textbox', { name: /Angolo in alto a sinistra/i })).toBeNull();
    const cornersGroup = screen.getByRole('group', { name: 'Modalità angoli smussati' });
    fireEvent.click(within(cornersGroup).getByRole('button', { name: 'Singoli' }));
    expect(screen.getByRole('textbox', { name: /Angolo in alto a sinistra/i })).toBeTruthy();

    // Selecting Doppia border auto-promotes width from 0 to 3
    const strokeSelect = screen.getByRole('combobox', { name: 'Tratto cornice' });
    fireEvent.change(strokeSelect, { target: { value: 'double' } });
    const widthInput = screen.getByRole('textbox', { name: 'Spessore cornice' }) as HTMLInputElement;
    expect(Number(widthInput.value)).toBeGreaterThanOrEqual(3);

    // Selecting Allunga disables the 3x3 Punto di attenzione grid
    fireEvent.click(screen.getByRole('button', { name: 'Allunga' }));
    const centerPosBtn = screen.getByRole('button', { name: 'Centro' }) as HTMLButtonElement;
    expect(centerPosBtn.disabled).toBe(true);
    expect(screen.getByText(/Non attivo con Allunga/i)).toBeTruthy();
  });

  it('hides Allinea ultima riga when grid is full and shows it when last row has empty slots', () => {
    render(<App />);

    // With 0 items -> single row, hidden
    expect(screen.queryByText('Allinea ultima riga')).toBeNull();

    // Switch to Locandine and add 3 placeholders
    fireEvent.click(screen.getByRole('tab', { name: /Locandine/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));

    // In Impaginazione -> Manuale 2x2 has 2 rows and 1 empty slot
    fireEvent.click(screen.getByRole('button', { name: 'Manuale' }));
    const cols = screen.getByRole('textbox', { name: /Colonne/i });
    const rows = screen.getByRole('textbox', { name: /Righe/i });
    fireEvent.change(cols, { target: { value: '2' } });
    fireEvent.blur(cols);
    fireEvent.change(rows, { target: { value: '2' } });
    fireEvent.blur(rows);

    expect(screen.getByText('Allinea ultima riga')).toBeTruthy();

    // Adding a 4th placeholder fills the 2x2 grid -> control hides
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));
    expect(screen.queryByText('Allinea ultima riga')).toBeNull();
  });

  it('sorts Locandine immediately when changing criteria or direction', async () => {
    const project = createDefaultProject('Test Sort');
    project.id = 'proj_sort';
    const a = createEmptySlot('Zebra', 'confirmed');
    a.slotId = 'slot_a';
    a.tmdb = {
      id: 1,
      title: 'Zebra',
      originalTitle: 'Zebra',
      releaseYear: 2020,
      originalLanguage: 'en',
    };
    const b = createEmptySlot('Amélie', 'confirmed');
    b.slotId = 'slot_b';
    b.tmdb = {
      id: 2,
      title: 'Amélie',
      originalTitle: 'Amélie',
      releaseYear: 2001,
      originalLanguage: 'fr',
    };
    project.items = [a, b];
    saveProject(project);
    saveProjectsIndex({
      activeProjectId: project.id,
      projects: [
        {
          id: project.id,
          name: project.name,
          updatedAt: project.updatedAt,
          itemCount: project.items.length,
        },
      ],
    });
    expect(window.localStorage.getItem(PROJECTS_INDEX_KEY)).toBeTruthy();

    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: /Locandine/i }));

    const getOrder = () =>
      Array.from(container.querySelectorAll('.slot-item-title')).map((el) => el.textContent);
    expect(getOrder()).toEqual(['Zebra', 'Amélie']);

    // Changing select to 'title' sorts immediately without an extra Apply button
    fireEvent.change(screen.getByRole('combobox', { name: 'Criterio ordinamento slot' }), {
      target: { value: 'title' },
    });
    await waitFor(() => {
      expect(getOrder()).toEqual(['Amélie', 'Zebra']);
    });

    // Clicking direction toggle reverses immediately
    fireEvent.click(screen.getByRole('button', { name: 'Inverti in decrescente' }));
    await waitFor(() => {
      expect(getOrder()).toEqual(['Zebra', 'Amélie']);
    });
  });
});
