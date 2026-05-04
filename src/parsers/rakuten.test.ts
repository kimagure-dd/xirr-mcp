import { describe, it, expect } from 'vitest';
import { mapRakutenCsv } from './rakuten.js';

const HEADER = '約定日,取引,ファンド名,受渡金額/(ポイント利用)[円]';

describe('mapRakutenCsv', () => {
  it('parses a buy transaction as positive amount', () => {
    const csv = `${HEADER}\n2024/01/15,買付,テストファンド,100000`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]).toEqual({
        date: '2024-01-15',
        amount: 100000,
        transactionType: '買付',
        fundName: 'テストファンド',
      });
    }
  });

  it('parses a sell transaction as negative amount', () => {
    const csv = `${HEADER}\n2024/02/01,売却,テストファンド,50000`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows[0].amount).toBe(-50000);
    }
  });

  it('handles amounts with comma separators', () => {
    const csv = `${HEADER}\n2024/01/15,買付,テストファンド,"1,000,000"`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows[0].amount).toBe(1000000);
    }
  });

  it('handles amounts with point usage suffix', () => {
    const csv = `${HEADER}\n2024/01/15,買付,テストファンド,10000(500)`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows[0].amount).toBe(10000);
    }
  });

  it('returns error when required header is missing', () => {
    const csv = '約定日,取引,ファンド名\n2024/01/15,買付,テストファンド';
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('受渡金額');
    }
  });

  it('warns on invalid date and skips the row', () => {
    const csv = `${HEADER}\n2024-01-15,買付,テストファンド,100000\n2024/02/01,買付,別ファンド,200000`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.rows).toHaveLength(1);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });

  it('returns error when no valid rows remain', () => {
    const csv = `${HEADER}\nbad-date,買付,テストファンド,abc`;
    const result = mapRakutenCsv(csv);

    expect(result.ok).toBe(false);
  });
});
