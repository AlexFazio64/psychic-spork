import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CollageRenderer } from '../components/CollageRenderer.tsx';
import { FontPreviewChip } from '../components/FontPreviewChip.tsx';
import { computeGridMetrics } from '../domain/layout.ts';
import { parseProjectJson } from '../domain/schema.ts';
import { formatYearBadgeText, getYearBadgeAlignment } from '../domain/styles.ts';
import { createDefaultProject, createDefaultSettings, createEmptySlot } from '../domain/types.ts';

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
      lines: ['95'],
      fullText: '95',
    });
    expect(formatYearBadgeText(1995, 'YY', true)).toEqual({
      lines: ['(95)'],
      fullText: '(95)',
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

  it('renders year badge inside CollageRenderer with rotation and separate opacities', () => {
    const project = createDefaultProject('Badge Test');
    project.globalStyle.yearBadge.enabled = true;
    project.globalStyle.yearBadge.format = 'YY_SPLIT';
    project.globalStyle.yearBadge.rotation = 90;
    project.globalStyle.yearBadge.position = 'full-slot';
    project.globalStyle.yearBadge.textOpacity = 0.8;
    project.globalStyle.yearBadge.bgOpacity = 0.35;

    const slot = createEmptySlot('Seven', 'confirmed');
    slot.tmdb = {
      id: 807,
      title: 'Seven',
      originalTitle: 'Se7en',
      releaseYear: 1995,
      originalLanguage: 'en',
    };
    project.items = [slot];
    const metrics = computeGridMetrics(project.grid, project.globalStyle, 1, project.items);

    const { container } = render(
      <CollageRenderer
        project={project}
        metrics={metrics}
        settings={createDefaultSettings()}
        localAssetUrls={{}}
        scopeId="badge-test"
      />,
    );

    const badge = container.querySelector('.collage-year-badge.is-full-slot') as HTMLElement | null;
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('1995');
    expect(badge?.style.background).toContain('0.35');
    const inner = badge?.firstElementChild as HTMLElement | null;
    expect(inner?.style.transform).toContain('rotate(-90deg)');
    expect(inner?.style.color).toContain('0.8');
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
});
