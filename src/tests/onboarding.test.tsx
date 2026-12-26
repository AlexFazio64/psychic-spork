import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingModal } from '../components/OnboardingModal.tsx';
import {
  ONBOARDING_DONE_KEY,
  clearAllLocalStorageAppKeys,
  markOnboardingDone,
  saveProject,
  shouldAutoOpenOnboarding,
} from '../storage/localStore.ts';
import { createDefaultProject } from '../domain/types.ts';

beforeAll(() => {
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

describe('Onboarding persistence (#23)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('auto-opens when onboarding is not done and there are no saved posters', () => {
    expect(shouldAutoOpenOnboarding()).toBe(true);

    // Single empty project (no hardcoded name) should still auto-open
    const empty = createDefaultProject('Qualsiasi nome');
    saveProject(empty);
    expect(shouldAutoOpenOnboarding()).toBe(true);

    markOnboardingDone();
    expect(localStorage.getItem(ONBOARDING_DONE_KEY)).toBe('1');
    expect(shouldAutoOpenOnboarding()).toBe(false);

    clearAllLocalStorageAppKeys();
    expect(shouldAutoOpenOnboarding()).toBe(true);

    const nonEmpty = createDefaultProject('Raccolta con film');
    nonEmpty.items.push({
      slotId: 's1',
      status: 'confirmed',
      rawQuery: 'Test',
      tmdb: null,
      image: null,
      styleOverride: {},
      customCss: '',
    });
    saveProject(nonEmpty);
    expect(shouldAutoOpenOnboarding()).toBe(false);
  });
});

describe('OnboardingModal (#23)', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.stubGlobal('matchMedia', originalMatchMedia);
  });

  const stubMobile = (matches: boolean) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('1024px') ? matches : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  };

  it('steps forward/backward through 6 screens, shows static dots, and offers Configura TMDB on last screen', () => {
    stubMobile(false);
    const onFinish = vi.fn();
    const onOpenTmdbSettings = vi.fn();

    const { container } = render(
      <OnboardingModal open onFinish={onFinish} onOpenTmdbSettings={onOpenTmdbSettings} />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Benvenuto in PosterGrid' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Indietro' }) as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelectorAll('.onboarding-dot').length).toBe(6);
    expect(container.querySelectorAll('button.onboarding-dot').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Aggiungi i tuoi film' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Benvenuto in PosterGrid' })).toBeTruthy();

    // Advance to final step (6)
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    }

    expect(screen.getByRole('heading', { level: 1, name: 'Chiave TMDB e privacy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Inizia' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Configura TMDB' }));
    expect(onOpenTmdbSettings).toHaveBeenCalledTimes(1);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('intercepts Salta and Esc with inline reserved-space confirmation citing desktop ? icon', () => {
    stubMobile(false);
    const onFinish = vi.fn();

    const { container } = render(
      <OnboardingModal open onFinish={onFinish} onOpenTmdbSettings={vi.fn()} />,
    );

    const confirmBar = container.querySelector('.onboarding-confirm-bar') as HTMLElement;
    expect(confirmBar.style.visibility).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Salta' }));
    expect(confirmBar.style.visibility).toBe('visible');
    expect(confirmBar.textContent).toContain('icona ?');
    expect(onFinish).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continua' }));
    expect(confirmBar.style.visibility).toBe('hidden');

    // Esc triggers cancel event -> prevented and shows inline confirmation again
    const dialog = container.querySelector('dialog')!;
    const cancelEv = new Event('cancel', { cancelable: true });
    act(() => {
      dialog.dispatchEvent(cancelEv);
    });
    expect(cancelEv.defaultPrevented).toBe(true);
    expect(confirmBar.style.visibility).toBe('visible');

    fireEvent.click(screen.getByRole('button', { name: 'Esci dalla guida' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('renders mobile wireframe and drawer reopen hint on <= 1024px viewports', () => {
    stubMobile(true);
    const { container } = render(
      <OnboardingModal open onFinish={vi.fn()} onOpenTmdbSettings={vi.fn()} />,
    );

    expect(container.querySelector('.onboarding-wireframe-mobile')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Salta' }));
    expect(container.querySelector('.onboarding-confirm-bar')?.textContent).toContain(
      'Guida introduttiva nel menu in alto a sinistra',
    );
  });
});
