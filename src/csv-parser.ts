export type Delimiter = ',' | '\t';

export interface CsvParseResult {
  ok: true;
  headers: string[];
  rows: string[][];
  warnings?: string[];
}

export interface CsvParseError {
  ok: false;
  error: string;
}

export type CsvResult = CsvParseResult | CsvParseError;

export function detectDelimiter(input: string): Delimiter {
  const firstLine = input.split(/\r?\n/)[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  return tabCount > commaCount ? '\t' : ',';
}

export function parseCsv(input: string, delimiter?: Delimiter): CsvResult {
  const trimmed = input.replace(/^﻿/, '').trim();
  if (!trimmed) {
    return { ok: false, error: '入力が空です' };
  }

  const delim = delimiter ?? detectDelimiter(trimmed);
  const warnings: string[] = [];
  const rows = parseRows(trimmed, delim, warnings);

  if (rows.length < 1) {
    return { ok: false, error: '有効な行がありません' };
  }

  const headers = rows[0];
  const dataRows = rows.slice(1);

  const result: CsvParseResult = { ok: true, headers, rows: dataRows };
  if (warnings.length > 0) {
    result.warnings = warnings;
  }
  return result;
}

function parseRows(
  input: string,
  delimiter: Delimiter,
  warnings: string[],
): string[][] {
  const rows: string[][] = [];
  let current = 0;

  while (current < input.length) {
    const { fields, nextIndex } = parseRow(input, current, delimiter, warnings);
    rows.push(fields);
    current = nextIndex;
  }

  return rows;
}

function parseRow(
  input: string,
  start: number,
  delimiter: Delimiter,
  warnings: string[],
): { fields: string[]; nextIndex: number } {
  const fields: string[] = [];
  let i = start;

  while (i < input.length) {
    if (input[i] === '"') {
      const result = parseQuotedField(input, i);
      if (result.unclosed) {
        const rowNum = input.slice(0, start).split('\n').length;
        warnings.push(`${rowNum}行目: 閉じられていない引用符があります`);
      }
      fields.push(result.value);
      i = result.nextIndex;
    } else {
      const result = parseUnquotedField(input, i, delimiter);
      fields.push(result.value);
      i = result.nextIndex;
    }

    if (i >= input.length) break;

    if (input[i] === delimiter) {
      i++;
      if (i >= input.length || input[i] === '\n' || input[i] === '\r') {
        fields.push('');
        if (i < input.length) {
          i = skipLineBreak(input, i);
        }
        break;
      }
    } else if (input[i] === '\r' || input[i] === '\n') {
      i = skipLineBreak(input, i);
      break;
    }
  }

  return { fields, nextIndex: i };
}

function parseQuotedField(
  input: string,
  start: number,
): { value: string; nextIndex: number; unclosed: boolean } {
  let i = start + 1;
  let value = '';
  let closed = false;

  while (i < input.length) {
    if (input[i] === '"') {
      if (i + 1 < input.length && input[i + 1] === '"') {
        value += '"';
        i += 2;
      } else {
        i++;
        closed = true;
        break;
      }
    } else {
      value += input[i];
      i++;
    }
  }

  return { value, nextIndex: i, unclosed: !closed };
}

function parseUnquotedField(
  input: string,
  start: number,
  delimiter: Delimiter,
): { value: string; nextIndex: number } {
  let i = start;
  while (
    i < input.length &&
    input[i] !== delimiter &&
    input[i] !== '\r' &&
    input[i] !== '\n'
  ) {
    i++;
  }
  return { value: input.slice(start, i), nextIndex: i };
}

function skipLineBreak(input: string, index: number): number {
  if (input[index] === '\r' && input[index + 1] === '\n') {
    return index + 2;
  }
  return index + 1;
}
