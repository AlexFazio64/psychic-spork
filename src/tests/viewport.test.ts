import { describe, expect, it } from 'vitest';
import {
  MIN_PORTRAIT_HEIGHT,
  MIN_VIEWPORT_WIDTH,
  classifyViewport,
} from '../domain/viewport.ts';

describe('viewport domain', () => {
  it('allows common iOS and Android portrait sizes', () => {
    expect(classifyViewport(320, 568).status).toBe('ok');
    expect(classifyViewport(360, 800).status).toBe('ok');
    expect(classifyViewport(390, 844).status).toBe('ok');
    expect(classifyViewport(412, 915).status).toBe('ok');
  });

  it('does not block portrait phones when the virtual keyboard shrinks height', () => {
    expect(classifyViewport(390, 330, { isEditableFocused: true }).status).toBe('ok');
    expect(classifyViewport(360, 300, { isEditableFocused: true }).status).toBe('ok');
  });

  it('asks to rotate on common Android and iOS phone landscape viewports', () => {
    expect(classifyViewport(568, 320).status).toBe('rotate-portrait');
    expect(classifyViewport(667, 375).status).toBe('rotate-portrait');
    expect(classifyViewport(800, 360).status).toBe('rotate-portrait');
    expect(classifyViewport(844, 390).status).toBe('rotate-portrait');
    expect(classifyViewport(915, 412).status).toBe('rotate-portrait');
    expect(classifyViewport(932, 430).status).toBe('rotate-portrait');
    expect(classifyViewport(500, 380).status).toBe('rotate-portrait');
  });

  it('blocks viewports smaller than minimum width or portrait height', () => {
    const narrow = classifyViewport(280, 600);
    expect(narrow.status).toBe('too-small');
    expect(narrow.minWidth).toBe(MIN_VIEWPORT_WIDTH);
    expect(narrow.minHeight).toBe(MIN_PORTRAIT_HEIGHT);

    expect(classifyViewport(390, 400).status).toBe('too-small');
  });

  it('allows tablets and desktops', () => {
    expect(classifyViewport(768, 1024).status).toBe('ok');
    expect(classifyViewport(1024, 768).status).toBe('ok');
    expect(classifyViewport(1280, 720).status).toBe('ok');
  });
});
