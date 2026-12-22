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

  it('migrates legacy v1 caption fields and strips obsolete customCssEnabled cleanly', () => {
    const base = createDefaultProject('Legacy 2026');
    const legacyJson = {
      ...base,
      globalStyle: {
        ...base.globalStyle,
        customCssEnabled: true,
        caption: {
          enabled: true,
          position: 'overlay-bottom',
          showYear: true,
          fontSize: 16,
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
      const cap = parsed.project.globalStyle.caption;
      expect(cap.enabled).toBe(true);
      expect(cap.placement).toBe('inside');
      expect(cap.edge).toBe('bottom');
      expect(cap.showYear).toBe(true);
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
});
