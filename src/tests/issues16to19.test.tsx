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
  it('supports cycling canvas Focus mode (off -> dim -> blur -> off) and applies classes (#19)', () => {
    const { container } = render(<App />);

    // Add one slot so the collage stage HUD is rendered
    fireEvent.click(screen.getByRole('button', { name: /File locale/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chiudi/i }));

    const collageRoot = container.querySelector('.collage-root');
    expect(collageRoot).not.toBeNull();
    expect(collageRoot?.classList.contains('focus-dim')).toBe(false);
    expect(collageRoot?.classList.contains('focus-blur')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Attiva modalità focus' }));
    expect(collageRoot?.classList.contains('focus-dim')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Modalità focus scuro, passa a blur' }));
    expect(collageRoot?.classList.contains('focus-blur')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Disattiva modalità focus' }));
    expect(collageRoot?.classList.contains('focus-dim')).toBe(false);
    expect(collageRoot?.classList.contains('focus-blur')).toBe(false);
  });

  it('filters slots in Lista tab and opens Placeholder tab in ImagePickerModal (#16, #17)', () => {
    render(<App />);

    // Open Lista tab
    fireEvent.click(screen.getByRole('tab', { name: /Lista/i }));

    // Add two placeholder slots
    fireEvent.click(screen.getByRole('button', { name: /Slot vuoto/i }));
    fireEvent.click(screen.getByRole('button', { name: /Slot vuoto/i }));

    // Open Filtri modal (#31)
    fireEvent.click(screen.getByRole('button', { name: /Filtri/i }));

    // Filter input should be present inside the modal
    const filterInput = screen.getByRole('searchbox', { name: /Filtra slot per titolo/i });
    fireEvent.change(filterInput, { target: { value: '#1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Applica' }));
    expect(screen.getByText(/1 di 2 slot/i)).toBeTruthy();

    // Reset filters from the compact status strip
    fireEvent.click(screen.getByRole('button', { name: /Reset filtri/i }));
    expect(screen.queryByText(/1 di 2 slot/i)).toBeNull();

    // Click thumbnail on first slot to open ImagePickerModal -> Placeholder tab
    const changeBtns = screen.getAllByRole('button', { name: /Cambia locandina di/i });
    fireEvent.click(changeBtns[0]!);
    expect(screen.getByRole('button', { name: /Placeholder generico/i })).toBeTruthy();
  });
});
