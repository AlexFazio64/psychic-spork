import { describe, expect, it } from 'vitest';
import { parseProjectJson, sanitizeProjectForExport } from '../domain/schema.ts';
import { createDefaultProject } from '../domain/types.ts';

describe('schema domain', () => {
  it('validates a valid project JSON and rejects malformed input', () => {
    const proj = createDefaultProject('Test');
    const ok = parseProjectJson(JSON.stringify(proj));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.project.name).toBe('Test');
    }

    expect(parseProjectJson('{not json').ok).toBe(false);
    expect(parseProjectJson({ schemaVersion: 99 }).ok).toBe(false);
  });

  it('never leaks apiKey or authType in exported or imported project JSON', () => {
    const proj = createDefaultProject('Sicuro');
    const polluted = {
      ...proj,
      apiKey: 'SUPER_SECRET_KEY',
      authType: 'v4_bearer',
      tmdbToken: 'SECRET_TOKEN',
    };

    const sanitized = sanitizeProjectForExport(polluted as unknown as typeof proj);
    const json = JSON.stringify(sanitized);
    expect(json).not.toContain('SUPER_SECRET_KEY');
    expect(json).not.toContain('SECRET_TOKEN');
    expect(json).not.toContain('apiKey');
    expect(json).not.toContain('authType');

    const parsed = parseProjectJson(JSON.stringify(polluted));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(JSON.stringify(parsed.project)).not.toContain('SUPER_SECRET_KEY');
    }
  });

  it('migrates legacy v1 caption fields and defaults missing *Unit fields to px cleanly', () => {
    const base = createDefaultProject('Legacy 2026');
    const legacyJson = {
      ...base,
      globalStyle: {
        background: base.globalStyle.background,
        outerPadding: { top: 48, right: 48, bottom: 48, left: 48 },
        gapX: 20,
        gapY: 20,
        slotBackground: base.globalStyle.slotBackground,
        slotPadding: { top: 4, right: 4, bottom: 4, left: 4 },
        border: {
          width: 0,
          style: 'solid',
          color: '#e2a43b',
          radius: { topLeft: 8, topRight: 8, bottomRight: 8, bottomLeft: 8 },
        },
        shadow: base.globalStyle.shadow,
        opacity: base.globalStyle.opacity,
        objectFit: base.globalStyle.objectFit,
        objectPosition: base.globalStyle.objectPosition,
        customCssEnabled: true,
        customCss: '',
        caption: {
          enabled: true,
          position: 'overlay-bottom',
          showYear: true,
          fontSize: 16,
          paddingY: 12,
          color: '#f2efe9',
          background: 'rgba(12, 12, 14, 0.78)',
        },
      },
      items: [
        {
          slotId: 'slot_legacy',
          rawQuery: 'Blade Runner',
          status: 'confirmed',
          tmdb: null,
          image: null,
          styleOverride: {
            caption: {
              position: 'top',
              background: 'transparent',
            },
            captionText: 'Blade Runner - Director Cut',
          },
          customCss: '',
        },
      ],
    };

    const parsed = parseProjectJson(JSON.stringify(legacyJson));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.globalStyle.outerPaddingUnit).toBe('px');
      expect(parsed.project.globalStyle.gapUnit).toBe('px');
      expect(parsed.project.globalStyle.slotPaddingUnit).toBe('px');
      expect(parsed.project.globalStyle.border.radiusUnit).toBe('px');

      const cap = parsed.project.globalStyle.caption;
      expect(cap.enabled).toBe(true);
      expect(cap.placement).toBe('inside');
      expect(cap.edge).toBe('bottom');
      expect(cap.showYear).toBe(true);
      expect(cap.fontSizeUnit).toBe('px');
      expect(cap.paddingYUnit).toBe('px');
      expect(cap.bgMode).toBe('solid');
      expect(cap.bgColor).toBe('#0c0c0e');
      expect(cap.bgOpacity).toBeCloseTo(0.78, 2);
      expect('customCssEnabled' in parsed.project.globalStyle).toBe(false);

      const slotOverride = parsed.project.items[0]?.styleOverride;
      expect(slotOverride?.caption?.placement).toBe('outside');
      expect(slotOverride?.caption?.edge).toBe('top');
      expect(slotOverride?.caption?.bgMode).toBe('none');
      expect(slotOverride?.captionText).toBe('Blade Runner - Director Cut');
    }
  });

  it('preserves pct units and Google Font catalog IDs on new projects', () => {
    const proj = createDefaultProject('Modern');
    proj.globalStyle.caption.fontFamily = 'bebas-neue';
    proj.globalStyle.caption.fontSize = 4.5;
    proj.globalStyle.caption.fontSizeUnit = 'pct';

    const parsed = parseProjectJson(JSON.stringify(proj));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.globalStyle.outerPaddingUnit).toBe('pct');
      expect(parsed.project.globalStyle.gapUnit).toBe('pct');
      expect(parsed.project.globalStyle.border.radiusUnit).toBe('pct');
      expect(parsed.project.globalStyle.caption.fontFamily).toBe('bebas-neue');
      expect(parsed.project.globalStyle.caption.fontSize).toBe(4.5);
      expect(parsed.project.globalStyle.caption.fontSizeUnit).toBe('pct');
    }
  });

  it('falls back unknown font IDs to sans gracefully during migration', () => {
    const proj = createDefaultProject('UnknownFont');
    proj.globalStyle.caption.fontFamily = 'non-existent-font';
    const parsed = parseProjectJson(JSON.stringify(proj));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.globalStyle.caption.fontFamily).toBe('sans');
    }
  });
});
