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
});
