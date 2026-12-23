import { parseMovieQuery } from './search.ts';
import { createId, type BatchRow, type BatchRowStatus } from './types.ts';

export function parseBatchInput(multilineText: string): BatchRow[] {
  const lines = multilineText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•\d.)]+\s+/, '').trim())
    .filter((line) => line.length > 0);

  return lines.map((line) => {
    const parsed = parseMovieQuery(line);
    return {
      id: createId('batch'),
      rawQuery: line,
      parsedTitle: parsed.title || line,
      parsedYear: parsed.year,
      status: 'pending',
      linkedSlotId: null,
      lastError: null,
    };
  });
}

export function transitionBatchRow(
  rows: BatchRow[],
  id: string,
  patch: Partial<Pick<BatchRow, 'status' | 'linkedSlotId' | 'lastError' | 'rawQuery' | 'parsedTitle' | 'parsedYear'>>,
): BatchRow[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
}

export interface BatchCounts {
  total: number;
  pending: number;
  skipped: number;
  confirmed: number;
  notFound: number;
  manual: number;
}

export function getBatchCounts(rows: BatchRow[]): BatchCounts {
  const counts: BatchCounts = {
    total: rows.length,
    pending: 0,
    skipped: 0,
    confirmed: 0,
    notFound: 0,
    manual: 0,
  };

  for (const row of rows) {
    if (row.status === 'pending') counts.pending++;
    else if (row.status === 'skipped') counts.skipped++;
    else if (row.status === 'confirmed') counts.confirmed++;
    else if (row.status === 'not_found') counts.notFound++;
    else if (row.status === 'manual') counts.manual++;
  }

  return counts;
}

export function getNextRowIdByStatus(
  rows: BatchRow[],
  currentId: string | null,
  statuses: BatchRowStatus[] = ['pending'],
): string | null {
  if (rows.length === 0) return null;
  const startIdx = currentId ? rows.findIndex((r) => r.id === currentId) : -1;

  for (let offset = 1; offset <= rows.length; offset++) {
    const idx = (startIdx + offset + rows.length) % rows.length;
    const candidate = rows[idx];
    if (candidate && candidate.id !== currentId && statuses.includes(candidate.status)) {
      return candidate.id;
    }
  }
  return null;
}
