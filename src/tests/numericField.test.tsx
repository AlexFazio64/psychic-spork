import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NumericField } from '../components/NumericField.tsx';

describe('NumericField deferred validation', () => {
  it('allows clearing the input completely and typing a new number without snapping to min', () => {
    const onCommit = vi.fn();
    render(
      <NumericField
        label="Padding Y"
        value={64}
        min={8}
        max={120}
        unit="px"
        onCommit={onCommit}
      />,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    expect(screen.getByText('8–120px')).not.toBeNull();
    expect(input.value).toBe('64');

    fireEvent.focus(input);
    // Clear completely to empty string
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(onCommit).not.toHaveBeenCalled();

    // Type first digit '1' (below min=8) — must NOT jump to 8 mid-typing!
    fireEvent.change(input, { target: { value: '1' } });
    expect(input.value).toBe('1');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(onCommit).not.toHaveBeenCalled();

    // Complete typing '10' (in range [8, 120])
    fireEvent.change(input, { target: { value: '10' } });
    expect(input.value).toBe('10');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(onCommit).toHaveBeenLastCalledWith(10);
  });

  it('clamps out-of-range values on blur and restores previous value if empty on blur', () => {
    const onCommit = vi.fn();
    render(
      <NumericField
        label="Dimensione"
        value={18}
        min={8}
        max={120}
        unit="px"
        onCommit={onCommit}
      />,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '999' } });
    expect(input.value).toBe('999');
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.blur(input);
    expect(input.value).toBe('120');
    expect(onCommit).toHaveBeenLastCalledWith(120);

    onCommit.mockClear();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('18');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('supports decimal comma input when allowFloat is enabled', () => {
    const onCommit = vi.fn();
    render(
      <NumericField
        label="Padding Y"
        value={2}
        min={0}
        max={20}
        step={0.5}
        allowFloat
        unit="pct"
        onCommit={onCommit}
      />,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '3,' } });
    expect(input.value).toBe('3,');
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '3,5' } });
    expect(input.value).toBe('3,5');
    expect(onCommit).toHaveBeenLastCalledWith(3.5);
  });
});
