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

describe('Issues #16–#19 UI integration', () => {
  it('supports cycling canvas Luce sala mode (off -> dim -> blur -> off) from TopBar and applies classes (#19, #24)', () => {
    const { container } = render(<App />);

    // Add one slot so the collage stage mounts
    fireEvent.click(screen.getByRole('button', { name: /^Dal dispositivo$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chiudi/i }));

    const collageRoot = container.querySelector('.collage-root');
    expect(collageRoot).not.toBeNull();
    expect(collageRoot?.classList.contains('focus-dim')).toBe(false);
    expect(collageRoot?.classList.contains('focus-blur')).toBe(false);

    // TopBar Luce sala button (first match) works outside fullscreen
    fireEvent.click(screen.getAllByRole('button', { name: 'Attiva luce sala soffusa' })[0]!);
    expect(collageRoot?.classList.contains('focus-dim')).toBe(true);

    fireEvent.click(screen.getAllByRole('button', { name: 'Luce sala soffusa, passa a sfocata' })[0]!);
    expect(collageRoot?.classList.contains('focus-blur')).toBe(true);

    fireEvent.click(screen.getAllByRole('button', { name: 'Disattiva luce sala' })[0]!);
    expect(collageRoot?.classList.contains('focus-dim')).toBe(false);
    expect(collageRoot?.classList.contains('focus-blur')).toBe(false);
  });

  it('filters slots in Locandine tab and opens Placeholder tab in ImagePickerModal (#16, #17)', () => {
    render(<App />);

    // Open Locandine tab
    fireEvent.click(screen.getByRole('tab', { name: /Locandine/i }));

    // Add two placeholder slots
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Aggiungi vuota$/i }));

    // Open Filtri modal (#31)
    fireEvent.click(screen.getByRole('button', { name: /Filtri/i }));

    // Filter input should be present inside the modal
    const filterInput = screen.getByRole('searchbox', { name: /Filtra slot per titolo/i });
    fireEvent.change(filterInput, { target: { value: '#1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Applica' }));
    expect(screen.getByText(/1 di 2 locandine/i)).toBeTruthy();

    // Reset filters from the compact status strip
    fireEvent.click(screen.getByRole('button', { name: /Reset filtri/i }));
    expect(screen.queryByText(/1 di 2 locandine/i)).toBeNull();

    // Click thumbnail on first slot to open ImagePickerModal -> Placeholder tab
    const changeBtns = screen.getAllByRole('button', { name: /Cambia locandina di/i });
    fireEvent.click(changeBtns[0]!);
    expect(screen.getByRole('button', { name: /Fotogramma/i })).toBeTruthy();
  });
});
