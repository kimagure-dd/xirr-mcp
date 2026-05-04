import { parseCsv } from '../csv-parser.js';

export interface RakutenCsvRow {
  date: string;
  amount: number;
  transactionType: string;
  fundName: string;
}

export type MapResult =
  | { ok: true; rows: RakutenCsvRow[]; warnings: string[] }
  | { ok: false; error: string };

const REQUIRED_HEADERS = [
  '約定日',
  '取引',
  'ファンド名',
  '受渡金額/(ポイント利用)[円]',
] as const;

function findColumnIndex(headers: string[], name: string): number {
  return headers.findIndex((h) => h.trim() === name);
}

function normalizeDate(raw: string): string {
  const match = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return '';
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '');
  const match = cleaned.match(/^(\d+)(?:\([\d,]+\))?$/);
  if (!match) return null;
  return parseInt(match[1], 10);
}

export function mapRakutenCsv(csvText: string): MapResult {
  const parsed = parseCsv(csvText);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const { headers, rows: dataRows } = parsed;

  const indices: Record<string, number> = {};
  for (const name of REQUIRED_HEADERS) {
    const idx = findColumnIndex(headers, name);
    if (idx === -1) {
      return {
        ok: false,
        error: `必要なカラム「${name}」が見つかりません`,
      };
    }
    indices[name] = idx;
  }

  const results: RakutenCsvRow[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rawDate = row[indices['約定日']] ?? '';
    const rawTransaction = row[indices['取引']] ?? '';
    const rawFundName = row[indices['ファンド名']] ?? '';
    const rawAmount = row[indices['受渡金額/(ポイント利用)[円]']] ?? '';

    const date = normalizeDate(rawDate);
    if (!date) {
      warnings.push(`${i + 2}行目: 日付「${rawDate}」を解析できません`);
      continue;
    }

    const amount = parseAmount(rawAmount);
    if (amount === null) {
      warnings.push(`${i + 2}行目: 金額「${rawAmount}」を解析できません`);
      continue;
    }

    const isBuy = rawTransaction === '買付';
    results.push({
      date,
      amount: isBuy ? amount : -amount,
      transactionType: rawTransaction,
      fundName: rawFundName,
    });
  }

  if (results.length === 0) {
    return { ok: false, error: '有効な取引データがありません' };
  }

  return { ok: true, rows: results, warnings };
}
