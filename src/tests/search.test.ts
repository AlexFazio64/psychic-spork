import { describe, expect, it } from 'vitest';
import {
  mergeAndRankTmdbResults,
  normalizeText,
  parseMovieQuery,
} from '../domain/search.ts';

describe('search domain', () => {
  it('parses trailing years in parentheses, brackets, or plain text', () => {
    expect(parseMovieQuery('Dune (2021)')).toEqual({
      raw: 'Dune (2021)',
      title: 'Dune',
      year: 2021,
    });
    expect(parseMovieQuery('Oldboy 2003')).toEqual({
      raw: 'Oldboy 2003',
      title: 'Oldboy',
      year: 2003,
    });
    expect(parseMovieQuery('Matrix [1999]')).toEqual({
      raw: 'Matrix [1999]',
      title: 'Matrix',
      year: 1999,
    });
  });

  it('preserves titles that start with a year', () => {
    expect(parseMovieQuery('2001: A Space Odyssey')).toEqual({
      raw: '2001: A Space Odyssey',
      title: '2001: A Space Odyssey',
      year: null,
    });
  });

  it('normalizes diacritics and punctuation', () => {
    expect(normalizeText("La Città Incantata!")).toBe('la citta incantata');
    expect(normalizeText("C'era una volta")).toBe('cera una volta');
  });

  it('deduplicates multilingual results by tmdb id and ranks exact match first', () => {
    const primary = [
      {
        id: 129,
        title: 'La città incantata',
        original_title: '千と千尋の神隠し',
        release_date: '2001-07-20',
        original_language: 'ja',
        popularity: 80,
        poster_path: '/spirited.jpg',
      },
      {
        id: 999,
        title: 'La città perduta',
        original_title: 'The Lost City',
        release_date: '2022-03-25',
        original_language: 'en',
        popularity: 120,
      },
    ];
    const secondary = [
      {
        id: 129,
        title: 'Spirited Away',
        original_title: '千と千尋の神隠し',
        release_date: '2001-07-20',
        original_language: 'ja',
        popularity: 95,
        poster_path: '/spirited.jpg',
      },
    ];

    const ranked = mergeAndRankTmdbResults('La città incantata 2001', primary, secondary);
    expect(ranked).toHaveLength(2);
    expect(ranked[0]?.id).toBe(129);
    expect(ranked[0]?.title).toBe('La città incantata');
    expect(ranked[0]?.matchedIn).toEqual(['primary', 'secondary']);
  });
});
