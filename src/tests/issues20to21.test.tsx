import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FontPreviewChip } from '../components/FontPreviewChip.tsx';
import { parseProjectJson } from '../domain/schema.ts';
import { formatYearBadgeText, getYearBadgeAlignment } from '../domain/styles.ts';
import { createDefaultProject } from '../domain/types.ts';

describe('FontPreviewChip (#20)', () => {
  it('renders font label and sample text with the matching font family stack', () => {
    render(<FontPreviewChip fontId="serif" weight="bold" italic sample="Aa 1995" />);
    const chip = screen.getByLabelText('Anteprima font Playfair Display');
    expect(chip).toBeTruthy();
    expect(chip.textContent).toContain('Playfair Display');
    expect(chip.textContent).toContain('Aa 1995');
    expect(chip.style.fontFamily).toContain('Playfair Display');
    expect(chip.style.fontWeight).toBe('700');
    expect(chip.style.fontStyle).toBe('italic');
  });
});

describe('YearBadge formatting & alignment (#21)', () => {
  it('formats YYYY, YY_SPLIT, and YY with and without parentheses', () => {
    expect(formatYearBadgeText(1995, 'YYYY', false)).toEqual({
      lines: ['1995'],
      fullText: '1995',
    });
    expect(formatYearBadgeText(1995, 'YYYY', true)).toEqual({
      lines: ['(1995)'],
      fullText: '(1995)',
    });
    expect(formatYearBadgeText(1995, 'YY_SPLIT', false)).toEqual({
      lines: ['19', '95'],
      fullText: '19\n95',
    });
    expect(formatYearBadgeText(1995, 'YY_SPLIT', true)).toEqual({
      lines: ['(19', '95)'],
      fullText: '(19\n95)',
    });
    expect(formatYearBadgeText(1995, 'YY', false)).toEqual({
      lines: ['’95'],
      fullText: '’95',
    });
    expect(formatYearBadgeText(1995, 'YY', true)).toEqual({
      lines: ['(’95)'],
      fullText: '(’95)',
    });
    expect(formatYearBadgeText(null, 'YYYY', false)).toBeNull();
  });

  it('resolves all 9 cardinal positions and full-slot mode', () => {
    expect(getYearBadgeAlignment('top-left')).toEqual({
      horizontal: 'left',
      vertical: 'top',
      fullSlot: false,
    });
    expect(getYearBadgeAlignment('center')).toEqual({
      horizontal: 'center',
      vertical: 'center',
      fullSlot: false,
    });
    expect(getYearBadgeAlignment('bottom-right')).toEqual({
      horizontal: 'right',
      vertical: 'bottom',
      fullSlot: false,
    });
    expect(getYearBadgeAlignment('full-slot')).toEqual({
      horizontal: 'center',
      vertical: 'center',
      fullSlot: true,
    });
  });

  it('preserves backwards compatibility for legacy projects without yearBadge', () => {
    const project = createDefaultProject('Legacy');
    const legacy = JSON.parse(JSON.stringify(project));
    delete legacy.globalStyle.yearBadge;
    const parsed = parseProjectJson(legacy);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.globalStyle.yearBadge.enabled).toBe(false);
      expect(parsed.project.globalStyle.yearBadge.format).toBe('YYYY');
    }
  });

  it('accepts 0/90/180/270 yearBadge rotation and optional caption container fields', () => {
    for (const rotation of [0, 90, 180, 270] as const) {
      const project = createDefaultProject(`Rot-${rotation}`);
      project.globalStyle.yearBadge.rotation = rotation;
      project.globalStyle.caption.outsideGap = 6;
      project.globalStyle.caption.paddingX = 10;
      project.globalStyle.caption.borderRadius = 8;
      const parsed = parseProjectJson(JSON.parse(JSON.stringify(project)));
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.project.globalStyle.yearBadge.rotation).toBe(rotation);
        expect(parsed.project.globalStyle.caption.outsideGap).toBe(6);
        expect(parsed.project.globalStyle.caption.paddingX).toBe(10);
        expect(parsed.project.globalStyle.caption.borderRadius).toBe(8);
      }
    }

    const withoutOptional = createDefaultProject('NoOptCaption');
    const raw = JSON.parse(JSON.stringify(withoutOptional));
    delete raw.globalStyle.caption.outsideGap;
    delete raw.globalStyle.caption.paddingX;
    delete raw.globalStyle.caption.borderRadius;
    const parsed = parseProjectJson(raw);
    expect(parsed.ok).toBe(true);
  });
});
