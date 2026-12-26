import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';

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

describe('App fullscreen toggle', () => {
  it('toggles .is-fullscreen from both TopBar and HUD and exits cleanly', () => {
    const { container } = render(<App />);

    // Add one slot so the collage stage HUD is rendered
    fireEvent.click(screen.getByRole('button', { name: /^Dal dispositivo$/i }));
    const closePicker = screen.getByRole('button', { name: /Chiudi/i });
    fireEvent.click(closePicker);

    const viewportCol = container.querySelector('.viewport-column');
    expect(viewportCol).not.toBeNull();
    expect(viewportCol?.classList.contains('is-fullscreen')).toBe(false);

    // Click TopBar fullscreen button (first button with aria-label="Schermo intero")
    const fsButtons = screen.getAllByRole('button', { name: 'Schermo intero' });
    expect(fsButtons.length).toBe(2);

    fireEvent.click(fsButtons[0]!);
    expect(viewportCol?.classList.contains('is-fullscreen')).toBe(true);

    const exitBtn = screen.getByRole('button', { name: 'Esci da schermo intero' });
    fireEvent.click(exitBtn);
    expect(viewportCol?.classList.contains('is-fullscreen')).toBe(false);

    // Click HUD fullscreen button (second button)
    const hudFsButtons = screen.getAllByRole('button', { name: 'Schermo intero' });
    fireEvent.click(hudFsButtons[1]!);
    expect(viewportCol?.classList.contains('is-fullscreen')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Esci da schermo intero' }));
    expect(viewportCol?.classList.contains('is-fullscreen')).toBe(false);
  });
});
