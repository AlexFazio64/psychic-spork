import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SpacingFourSidesInput } from '../components/inspector/SpacingFourSidesInput.tsx';
import { computeGridMetrics } from '../domain/layout.ts';
import { computeOutsideCaptionHeight } from '../domain/styles.ts';
import { createDefaultProject, createEmptySlot } from '../domain/types.ts';
import { computeSlotGeometries } from '../rendering/hitTest.ts';

describe('PR #64 refinement checks', () => {
  it('dispatches onChangeAll once on uniform slider drag and stays in uniform mode', () => {
    const onChangeSide = vi.fn();
    const onChangeAll = vi.fn();
    const onUniform = vi.fn();
    const onChangeUnit = vi.fn();

    render(
      <SpacingFourSidesInput
        label="Margine esterno"
        values={{ top: 10, right: 10, bottom: 10, left: 10 }}
        unit="px"
        maxPct={25}
        maxPx={120}
        ariaPrefix="Margine esterno"
        unitAriaLabel="Unità margine esterno"
        onChangeSide={onChangeSide}
        onChangeAll={onChangeAll}
        onUniform={onUniform}
        onChangeUnit={onChangeUnit}
      />,
    );

    const slider = screen.getByLabelText('Margine esterno uniforme');
    fireEvent.change(slider, { target: { value: '24' } });

    expect(onChangeAll).toHaveBeenCalledTimes(1);
    expect(onChangeAll).toHaveBeenCalledWith(24);
    expect(onChangeSide).not.toHaveBeenCalled();

    const uniformBtn = screen.getByRole('button', { name: 'Uniforme' });
    expect(uniformBtn.classList.contains('active')).toBe(true);
  });

  it('computes outside caption height aligned with drawCanvasCaption outerPad and gap', () => {
    expect(
      computeOutsideCaptionHeight({ fontSizePx: 14, maxLines: 2, paddingYPx: 10, outsideGapPx: 2 }),
    ).toBe(Math.ceil(14 * 1.3 * 2) + Math.max(3, Math.round(10 * 0.55)) * 2 + 2);

    expect(
      computeOutsideCaptionHeight({ fontSizePx: 14, maxLines: 1, paddingYPx: 2, outsideGapPx: 6 }),
    ).toBe(Math.ceil(14 * 1.3 * 1) + 3 * 2 + 6);
  });

  it('keeps slot geometry axis-aligned (rotationDeg = 0) when a poster is tilted (Opzione A)', () => {
    const project = createDefaultProject('ClipTilt');
    project.items = [
      {
        ...createEmptySlot('Tilted', 'confirmed'),
        slotId: 't1',
        styleOverride: { rotation: 22 },
      },
    ];
    const metrics = computeGridMetrics(project.grid, project.globalStyle, 1, project.items);
    const geometries = computeSlotGeometries(project, metrics);
    expect(geometries[0]?.rotationDeg).toBe(0);
  });

  it('does not call onUniform when switching from Singoli to Uniforme without editing', () => {
    const onUniform = vi.fn();
    const onChangeAll = vi.fn();
    render(
      <SpacingFourSidesInput
        label="Margine esterno"
        values={{ top: 10, right: 20, bottom: 30, left: 40 }}
        unit="px"
        maxPct={25}
        maxPx={120}
        ariaPrefix="Margine esterno"
        unitAriaLabel="Unità margine esterno"
        onChangeSide={vi.fn()}
        onChangeAll={onChangeAll}
        onUniform={onUniform}
        onChangeUnit={vi.fn()}
      />,
    );

    const uniformBtn = screen.getByRole('button', { name: 'Uniforme' });
    fireEvent.click(uniformBtn);

    expect(onUniform).not.toHaveBeenCalled();
    expect(onChangeAll).not.toHaveBeenCalled();
    expect(uniformBtn.classList.contains('active')).toBe(true);
  });
});
