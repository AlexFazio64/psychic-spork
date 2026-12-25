import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as tmdbApi from '../api/tmdb.ts';
import { SettingsModal } from '../components/SettingsModal.tsx';
import { StudioProvider } from '../state/studioContext.tsx';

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

describe('Issue #48 — SettingsModal Verifica connessione', () => {
  it('shows connection success message on the first click even when updateSettings updates state.settings', async () => {
    const testSpy = vi
      .spyOn(tmdbApi, 'testTmdbConnection')
      .mockResolvedValue({ ok: true, baseUrl: 'https://image.tmdb.org/t/p/' });

    render(
      <StudioProvider>
        <SettingsModal open initialTab="api" onClose={() => {}} />
      </StudioProvider>,
    );

    const input = screen.getByPlaceholderText(/Incolla la tua chiave TMDB/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'fake-valid-token' } });

    const btn = screen.getByRole('button', { name: /Verifica connessione/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(testSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Connessione TMDB riuscita e chiave salvata\./i)).not.toBeNull();
    });

    testSpy.mockRestore();
  });
});
