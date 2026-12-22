import { describe, expect, it } from 'vitest';
import {
  classifyAspectRatio,
  filterAndSortImages,
  formatAspectRatioLabel,
} from '../domain/images.ts';
import type { TmdbImageCandidate } from '../domain/types.ts';

const sampleImages: TmdbImageCandidate[] = [
  {
    filePath: '/a.jpg',
    kind: 'poster',
    category: 'poster',
    width: 2000,
    height: 3000,
    aspectRatio: 2 / 3,
    aspectRatioLabel: '2:3',
    language: 'it',
    isTextless: false,
    voteAverage: 6,
    voteCount: 10,
    thumbUrl: '',
    previewUrl: '',
    originalUrl: '',
  },
  {
    filePath: '/b.jpg',
    kind: 'poster',
    category: 'poster',
    width: 1000,
    height: 1500,
    aspectRatio: 2 / 3,
    aspectRatioLabel: '2:3',
    language: null,
    isTextless: true,
    voteAverage: 8.5,
    voteCount: 40,
    thumbUrl: '',
    previewUrl: '',
    originalUrl: '',
  },
  {
    filePath: '/c.jpg',
    kind: 'backdrop',
    category: 'backdrop',
    width: 3840,
    height: 2160,
    aspectRatio: 16 / 9,
    aspectRatioLabel: '16:9',
    language: null,
    isTextless: true,
    voteAverage: 9,
    voteCount: 120,
    thumbUrl: '',
    previewUrl: '',
    originalUrl: '',
  },
];

describe('images domain', () => {
  it('classifies aspect ratios accurately', () => {
    expect(classifyAspectRatio(2000 / 3000)).toBe('poster');
    expect(classifyAspectRatio(3840 / 2160)).toBe('backdrop');
    expect(classifyAspectRatio(1)).toBe('square');
    expect(classifyAspectRatio(2.6)).toBe('other');
  });

  it('formats aspect ratio labels cleanly', () => {
    expect(formatAspectRatioLabel(2000, 3000)).toBe('2:3');
    expect(formatAspectRatioLabel(1920, 1080)).toBe('16:9');
    expect(formatAspectRatioLabel(1080, 1080)).toBe('1:1');
  });

  it('filters by category and textless flag and sorts by resolution', () => {
    const textlessPosters = filterAndSortImages(sampleImages, {
      category: 'poster',
      language: 'all',
      textlessOnly: true,
      sortBy: 'resolution',
    });
    expect(textlessPosters).toHaveLength(1);
    expect(textlessPosters[0]?.filePath).toBe('/b.jpg');

    const byRes = filterAndSortImages(sampleImages, {
      category: 'all',
      language: 'all',
      textlessOnly: false,
      sortBy: 'resolution',
    });
    expect(byRes[0]?.filePath).toBe('/c.jpg');
  });
});
