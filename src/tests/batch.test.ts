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

  it('never returns currentId when it is the only remaining pending or skipped row (99-item regression)', () => {
    const lines = Array.from({ length: 99 }, (_, i) => `Film ${i + 1}`).join('\n');
    let rows = parseBatchInput(lines);
    expect(rows).toHaveLength(99);

    // Conferma i primi 98 elementi, lasciando solo il 99° pending
    for (let i = 0; i < 98; i++) {
      rows = transitionBatchRow(rows, rows[i]!.id, { status: 'confirmed' });
    }
    const lastId = rows[98]!.id;

    // Anche passando lo snapshot pre-dispatch (dove l'ultimo è ancora 'pending'),
    // non deve mai tornare se stesso creando un loop di conferma duplicato.
    expect(getNextRowIdByStatus(rows, lastId, ['pending'])).toBeNull();
    expect(getNextRowIdByStatus(rows, lastId, ['skipped'])).toBeNull();

    // Dopo la transizione a 'confirmed', nessun pending o skipped rimane.
    const completed = transitionBatchRow(rows, lastId, { status: 'confirmed' });
    expect(getNextRowIdByStatus(completed, lastId, ['pending'])).toBeNull();
    expect(getBatchCounts(completed).confirmed).toBe(99);
    expect(getBatchCounts(completed).pending).toBe(0);
  });

  it('does not loop when skipping the only remaining skipped row', () => {
    const rows = parseBatchInput('Unico Film');
    const id = rows[0]!.id;
    expect(getNextRowIdByStatus(rows, id, ['pending'])).toBeNull();

    const skipped = transitionBatchRow(rows, id, { status: 'skipped' });
    expect(getNextRowIdByStatus(skipped, id, ['skipped'])).toBeNull();
  });
});
