import { describe, expect, it } from 'vitest';
import {
  getBatchCounts,
  getNextRowIdByStatus,
  parseBatchInput,
  transitionBatchRow,
} from '../domain/batch.ts';

describe('batch domain', () => {
  it('parses multiline batch text stripping list markers and blank lines', () => {
    const rows = parseBatchInput('\n1. Dune (2021)\n- Oldboy 2003\n  \nParasite\n');
    expect(rows).toHaveLength(3);
    expect(rows[0]?.parsedTitle).toBe('Dune');
    expect(rows[0]?.parsedYear).toBe(2021);
    expect(rows[1]?.parsedTitle).toBe('Oldboy');
    expect(rows[1]?.parsedYear).toBe(2003);
    expect(rows[2]?.status).toBe('pending');
  });

  it('tracks skip/confirm/manual transitions and next pending lookup', () => {
    let rows = parseBatchInput('Film A\nFilm B\nFilm C');
    const [a, b, c] = rows;
    if (!a || !b || !c) throw new Error('expected 3 rows');

    rows = transitionBatchRow(rows, a.id, { status: 'confirmed' });
    rows = transitionBatchRow(rows, b.id, { status: 'skipped' });

    const counts = getBatchCounts(rows);
    expect(counts).toEqual({
      total: 3,
      pending: 1,
      skipped: 1,
      confirmed: 1,
      notFound: 0,
      manual: 0,
    });

    expect(getNextRowIdByStatus(rows, b.id, ['pending'])).toBe(c.id);
    expect(getNextRowIdByStatus(rows, c.id, ['skipped'])).toBe(b.id);
  });
});
