/**
 * Offline Spreadsheet Formula & Table Studio Engine (Run 3B — ₹0, pure TypeScript).
 *
 * Supported functions:
 *   SUM, AVERAGE, MIN, MAX, COUNT, IF, ROUND, SQRT, ABS, POWER
 * Supported operators:
 *   +, -, *, /, parentheses (), unary minus, comparisons (=, <>, !=, <, <=, >, >=)
 * Supported references:
 *   Single cell (A1, B12) and rectangular ranges (A1:C5), case-insensitive.
 * Also provides:
 *   - Number formatting (General, ₹, $, %, comma, decimals)
 *   - AutoSum formula generation
 *   - Sort A->Z / Z->A, non-destructive column filtering
 *   - Merge & centre / Unmerge
 *   - Empty grid table creation (up to 10x10+)
 */
import type {
  StructuredTableCell,
  StructuredTableData,
  TableNumberFormat,
} from '../types/document';

export interface EvaluatedCellResult {
  raw: string;
  isFormula: boolean;
  numericValue: number | null;
  displayValue: string;
  error: string | null;
}

/** Convert 0-based column index to Excel-style letters (0 -> A, 25 -> Z, 26 -> AA). */
export function colIndexToLetter(colIndex: number): string {
  let n = Math.max(0, Math.floor(colIndex));
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** Convert Excel-style column letters to 0-based index (A -> 0, AA -> 26). */
export function letterToColIndex(letters: string): number {
  const up = letters.toUpperCase();
  let idx = 0;
  for (let i = 0; i < up.length; i++) {
    const code = up.charCodeAt(i) - 64;
    if (code < 1 || code > 26) return -1;
    idx = idx * 26 + code;
  }
  return idx - 1;
}

/** Parse "B3" into {r: 2, c: 1} (0-based). Returns null if invalid. */
export function parseCellRef(ref: string): {r: number; c: number} | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  const c = letterToColIndex(m[1]);
  const r = parseInt(m[2], 10) - 1;
  if (c < 0 || r < 0) return null;
  return {r, c};
}

/** Format a number using the selected TableNumberFormat. */
export function formatTableNumber(
  value: number,
  format: TableNumberFormat = 'general'
): string {
  if (!Number.isFinite(value)) return '#NUM!';
  switch (format) {
    case 'currency-inr': {
      const neg = value < 0 ? '-' : '';
      const abs = Math.abs(value);
      const formatted = abs.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `${neg}₹${formatted}`;
    }
    case 'currency-usd': {
      const neg = value < 0 ? '-' : '';
      const abs = Math.abs(value);
      const formatted = abs.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `${neg}$${formatted}`;
    }
    case 'percent':
      return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
    case 'comma':
      return value.toLocaleString('en-US', {maximumFractionDigits: 2});
    case 'decimals-2':
      return value.toFixed(2);
    case 'general':
    default: {
      if (Number.isInteger(value)) return String(value);
      return Number(value.toFixed(6)).toString();
    }
  }
}

/** Try to parse a plain numeric string (allowing ₹, $, commas, %). */
export function parseNumericString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isPct = trimmed.endsWith('%');
  const cleaned = trimmed
    .replace(/^[₹$€£¥]\s*/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
    .trim();
  if (!cleaned || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return isPct ? n / 100 : n;
}

// ---------------------------------------------------------------------------
// Recursive-descent safe spreadsheet formula parser (zero eval / Function)
// ---------------------------------------------------------------------------

type FormulaVal = number | string | boolean;

interface Token {
  type:
    | 'number'
    | 'string'
    | 'ident'
    | 'op'
    | 'cmp'
    | 'lparen'
    | 'rparen'
    | 'comma'
    | 'colon'
    | 'eof';
  value: string;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = expr.length;
  while (i < len) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let str = '';
      i++;
      while (i < len && expr[i] !== '"') {
        str += expr[i++];
      }
      if (i < len && expr[i] === '"') i++;
      tokens.push({type: 'string', value: str});
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && i + 1 < len && /\d/.test(expr[i + 1]))) {
      let num = '';
      while (i < len && /[\d.]/.test(expr[i])) {
        num += expr[i++];
      }
      tokens.push({type: 'number', value: num});
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let id = '';
      while (i < len && /[A-Za-z0-9_$]/.test(expr[i])) {
        id += expr[i++];
      }
      tokens.push({type: 'ident', value: id});
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
      tokens.push({type: 'cmp', value: two});
      i += 2;
      continue;
    }
    if (ch === '=' || ch === '<' || ch === '>') {
      tokens.push({type: 'cmp', value: ch});
      i++;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({type: 'op', value: ch});
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({type: 'lparen', value: ch});
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({type: 'rparen', value: ch});
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({type: 'comma', value: ch});
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({type: 'colon', value: ch});
      i++;
      continue;
    }
    throw new Error(`#ERR!`);
  }
  tokens.push({type: 'eof', value: ''});
  return tokens;
}

class FormulaError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function evaluateTableFormula(
  formulaText: string,
  table: StructuredTableData,
  visited = new Set<string>()
): FormulaVal {
  const body = formulaText.trim().startsWith('=')
    ? formulaText.trim().slice(1).trim()
    : formulaText.trim();
  if (!body) return 0;

  const tokens = tokenize(body);
  let pos = 0;

  const peek = () => tokens[pos] ?? {type: 'eof', value: ''};
  const consume = () => tokens[pos++];

  const evalCell = (r: number, c: number): FormulaVal => {
    const key = `${r},${c}`;
    if (visited.has(key)) throw new FormulaError('#CYCLE!');
    const cell = table.rows[r]?.[c];
    if (!cell) return 0;
    const raw = cell.text.trim();
    if (!raw) return 0;
    if (raw.startsWith('=')) {
      const nextVisited = new Set(visited);
      nextVisited.add(key);
      return evaluateTableFormula(raw, table, nextVisited);
    }
    const num = parseNumericString(raw);
    return num !== null ? num : raw;
  };

  const toNumber = (v: FormulaVal): number => {
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = parseNumericString(v);
    if (n === null) return 0;
    return n;
  };

  const collectRangeValues = (
    startRef: string,
    endRef: string
  ): FormulaVal[] => {
    const a = parseCellRef(startRef);
    const b = parseCellRef(endRef);
    if (!a || !b) throw new FormulaError('#REF!');
    const rMin = Math.min(a.r, b.r);
    const rMax = Math.max(a.r, b.r);
    const cMin = Math.min(a.c, b.c);
    const cMax = Math.max(a.c, b.c);
    const vals: FormulaVal[] = [];
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const cell = table.rows[r]?.[c];
        if (!cell || cell.text.trim() === '') continue;
        vals.push(evalCell(r, c));
      }
    }
    return vals;
  };

  const parseComparison = (): FormulaVal => {
    let left = parseAddSub();
    while (peek().type === 'cmp') {
      const op = consume().value;
      const right = parseAddSub();
      const lNum = typeof left === 'number' ? left : parseNumericString(String(left));
      const rNum = typeof right === 'number' ? right : parseNumericString(String(right));
      const bothNum = lNum !== null && rNum !== null;
      const a = bothNum ? lNum : String(left).toLowerCase();
      const b = bothNum ? rNum : String(right).toLowerCase();
      switch (op) {
        case '=':
          left = a === b;
          break;
        case '<>':
        case '!=':
          left = a !== b;
          break;
        case '<':
          left = a < b;
          break;
        case '<=':
          left = a <= b;
          break;
        case '>':
          left = a > b;
          break;
        case '>=':
          left = a >= b;
          break;
      }
    }
    return left;
  };

  const parseAddSub = (): FormulaVal => {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = op === '+' ? toNumber(left) + toNumber(right) : toNumber(left) - toNumber(right);
    }
    return left;
  };

  const parseMulDiv = (): FormulaVal => {
    let left = parseUnary();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      if (op === '*') {
        left = toNumber(left) * toNumber(right);
      } else {
        const denom = toNumber(right);
        if (denom === 0) throw new FormulaError('#DIV/0!');
        left = toNumber(left) / denom;
      }
    }
    return left;
  };

  const parseUnary = (): FormulaVal => {
    if (peek().type === 'op' && peek().value === '-') {
      consume();
      return -toNumber(parseUnary());
    }
    if (peek().type === 'op' && peek().value === '+') {
      consume();
      return toNumber(parseUnary());
    }
    return parsePrimary();
  };

  /** Parse function arguments, expanding ranges (A1:B4) into numeric lists when needed. */
  const parseArgList = (): {flatNumbers: number[]; rawArgs: FormulaVal[]} => {
    const flatNumbers: number[] = [];
    const rawArgs: FormulaVal[] = [];
    if (peek().type === 'rparen') return {flatNumbers, rawArgs};
    while (true) {
      // Detect A1:B5 range directly
      if (
        tokens[pos]?.type === 'ident' &&
        tokens[pos + 1]?.type === 'colon' &&
        tokens[pos + 2]?.type === 'ident'
      ) {
        const startId = consume().value;
        consume(); // :
        const endId = consume().value;
        const rangeVals = collectRangeValues(startId, endId);
        for (const v of rangeVals) {
          if (typeof v === 'number') {
            flatNumbers.push(v);
          } else if (typeof v === 'string') {
            const parsed = parseNumericString(v);
            if (parsed !== null) flatNumbers.push(parsed);
          }
        }
        rawArgs.push(rangeVals.length);
      } else {
        const val = parseComparison();
        rawArgs.push(val);
        if (typeof val === 'number') {
          flatNumbers.push(val);
        } else if (typeof val === 'string') {
          const parsed = parseNumericString(val);
          if (parsed !== null) flatNumbers.push(parsed);
        } else if (typeof val === 'boolean') {
          flatNumbers.push(val ? 1 : 0);
        }
      }
      if (peek().type === 'comma') {
        consume();
      } else {
        break;
      }
    }
    return {flatNumbers, rawArgs};
  };

  const parsePrimary = (): FormulaVal => {
    const tok = peek();
    if (tok.type === 'number') {
      consume();
      return Number(tok.value);
    }
    if (tok.type === 'string') {
      consume();
      return tok.value;
    }
    if (tok.type === 'lparen') {
      consume();
      const inner = parseComparison();
      if (peek().type !== 'rparen') throw new FormulaError('#ERR!');
      consume();
      return inner;
    }
    if (tok.type === 'ident') {
      const name = consume().value;
      const upper = name.toUpperCase();
      if (upper === 'TRUE') return true;
      if (upper === 'FALSE') return false;

      if (peek().type === 'lparen') {
        consume(); // (
        const {flatNumbers, rawArgs} = parseArgList();
        if (peek().type !== 'rparen') throw new FormulaError('#ERR!');
        consume(); // )
        switch (upper) {
          case 'SUM':
            return flatNumbers.reduce((s, n) => s + n, 0);
          case 'AVERAGE':
          case 'AVG':
            return flatNumbers.length === 0
              ? 0
              : flatNumbers.reduce((s, n) => s + n, 0) / flatNumbers.length;
          case 'MIN':
            return flatNumbers.length === 0 ? 0 : Math.min(...flatNumbers);
          case 'MAX':
            return flatNumbers.length === 0 ? 0 : Math.max(...flatNumbers);
          case 'COUNT':
            return flatNumbers.length;
          case 'IF': {
            const cond = rawArgs[0];
            const truthy =
              typeof cond === 'boolean'
                ? cond
                : typeof cond === 'number'
                  ? cond !== 0
                  : Boolean(cond);
            return truthy
              ? (rawArgs[1] ?? true)
              : (rawArgs[2] ?? false);
          }
          case 'ROUND': {
            const num = toNumber(rawArgs[0] ?? 0);
            const digits = Math.round(toNumber(rawArgs[1] ?? 0));
            const factor = Math.pow(10, digits);
            return Math.round(num * factor) / factor;
          }
          case 'SQRT': {
            const num = toNumber(rawArgs[0] ?? 0);
            if (num < 0) throw new FormulaError('#NUM!');
            return Math.sqrt(num);
          }
          case 'ABS':
            return Math.abs(toNumber(rawArgs[0] ?? 0));
          case 'POWER':
            return Math.pow(toNumber(rawArgs[0] ?? 0), toNumber(rawArgs[1] ?? 1));
          default:
            throw new FormulaError('#NAME?');
        }
      }

      // Otherwise treat as a single cell reference (e.g. A1)
      const ref = parseCellRef(name);
      if (!ref) throw new FormulaError('#NAME?');
      return evalCell(ref.r, ref.c);
    }

    throw new FormulaError('#ERR!');
  };

  const result = parseComparison();
  if (peek().type !== 'eof') {
    throw new FormulaError('#ERR!');
  }
  return result;
}

/** Evaluate a single cell in a StructuredTableData and format for display. */
export function evaluateTableCell(
  table: StructuredTableData,
  r: number,
  c: number
): EvaluatedCellResult {
  const cell = table.rows[r]?.[c];
  if (!cell) {
    return {
      raw: '',
      isFormula: false,
      numericValue: null,
      displayValue: '',
      error: null,
    };
  }
  const raw = cell.text ?? '';
  const trimmed = raw.trim();
  const fmt = cell.numberFormat ?? 'general';

  if (trimmed.startsWith('=')) {
    try {
      const val = evaluateTableFormula(trimmed, table, new Set([`${r},${c}`]));
      if (typeof val === 'number') {
        return {
          raw,
          isFormula: true,
          numericValue: val,
          displayValue: formatTableNumber(val, fmt),
          error: null,
        };
      }
      return {
        raw,
        isFormula: true,
        numericValue: null,
        displayValue: typeof val === 'boolean' ? (val ? 'TRUE' : 'FALSE') : String(val),
        error: null,
      };
    } catch (err) {
      const code = err instanceof FormulaError ? err.code : '#ERR!';
      return {
        raw,
        isFormula: true,
        numericValue: null,
        displayValue: code,
        error: code,
      };
    }
  }

  const num = parseNumericString(trimmed);
  if (num !== null && fmt !== 'general') {
    return {
      raw,
      isFormula: false,
      numericValue: num,
      displayValue: formatTableNumber(num, fmt),
      error: null,
    };
  }

  return {
    raw,
    isFormula: false,
    numericValue: num,
    displayValue: raw,
    error: null,
  };
}

/** Generate an AutoSum formula (=SUM(B2:B5)) looking upward first, then leftward. */
export function computeAutoSumFormula(
  table: StructuredTableData,
  r: number,
  c: number
): string {
  // Scan consecutive numeric cells directly above (r, c)
  let topRow = r - 1;
  while (topRow >= 0) {
    const ev = evaluateTableCell(table, topRow, c);
    if (ev.numericValue === null && !(topRow === r - 1 && table.rows[topRow]?.[c]?.text.trim() === '')) {
      break;
    }
    if (ev.numericValue === null) break;
    topRow--;
  }
  const startAbove = topRow + 1;
  if (startAbove <= r - 1) {
    const col = colIndexToLetter(c);
    return `=SUM(${col}${startAbove + 1}:${col}${r})`;
  }

  // Fallback: scan numeric cells to the left
  let leftCol = c - 1;
  while (leftCol >= 0) {
    const ev = evaluateTableCell(table, r, leftCol);
    if (ev.numericValue === null) break;
    leftCol--;
  }
  const startLeft = leftCol + 1;
  if (startLeft <= c - 1) {
    return `=SUM(${colIndexToLetter(startLeft)}${r + 1}:${colIndexToLetter(c - 1)}${r + 1})`;
  }

  // Default to summing entire column above header
  const col = colIndexToLetter(c);
  const firstDataRow = table.hasHeaderRow ? 2 : 1;
  if (r + 1 > firstDataRow) {
    return `=SUM(${col}${firstDataRow}:${col}${r})`;
  }
  return '=SUM(A1:A1)';
}

/** Create a clean empty editable table of rows × cols (for the 10×10 grid picker). */
export function createEmptyTable(
  rowCount: number,
  colCount: number,
  hasHeaderRow = true
): StructuredTableData {
  const r = Math.max(1, Math.min(20, Math.round(rowCount)));
  const c = Math.max(1, Math.min(12, Math.round(colCount)));
  const rows: StructuredTableCell[][] = [];
  for (let ri = 0; ri < r; ri++) {
    const row: StructuredTableCell[] = [];
    for (let ci = 0; ci < c; ci++) {
      row.push({
        text: ri === 0 && hasHeaderRow ? `Column ${ci + 1}` : '',
        bold: ri === 0 && hasHeaderRow,
        align: 'left',
        wrapText: true,
      });
    }
    rows.push(row);
  }
  return {
    id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    rows,
    hasHeaderRow,
    borderColor: '#CBD5E1',
    borderStyle: 'all',
    headerBgColor: '#EFF4FB',
    headerTextColor: '#141B29',
    cellPaddingPx: 6,
  };
}

/** Sort table rows by column (numeric-aware, preserving header row if enabled). */
export function sortTableByColumn(
  table: StructuredTableData,
  colIndex: number,
  direction: 'asc' | 'desc'
): StructuredTableData {
  const startIdx = table.hasHeaderRow && table.rows.length > 1 ? 1 : 0;
  const headerRows = table.rows.slice(0, startIdx);
  const dataEntries = table.rows.slice(startIdx).map((row, offset) => ({
    row,
    evalRes: evaluateTableCell(table, startIdx + offset, colIndex),
  }));

  dataEntries.sort((a, b) => {
    const an = a.evalRes.numericValue;
    const bn = b.evalRes.numericValue;
    let cmp = 0;
    if (an !== null && bn !== null) {
      cmp = an - bn;
    } else {
      cmp = a.evalRes.displayValue.localeCompare(b.evalRes.displayValue, undefined, {
        numeric: true,
        sensitivity: 'base',
      });
    }
    return direction === 'asc' ? cmp : -cmp;
  });

  return {
    ...table,
    rows: [...headerRows, ...dataEntries.map((e) => e.row)],
  };
}

/** Returns visible row indices matching active table filter (always keeps header row). */
export function getFilteredTableRowIndices(table: StructuredTableData): number[] {
  const col = table.filterCol;
  const q = (table.filterQuery ?? '').trim().toLowerCase();
  if (col === null || col === undefined || !q) {
    return table.rows.map((_, idx) => idx);
  }
  const indices: number[] = [];
  for (let r = 0; r < table.rows.length; r++) {
    if (r === 0 && table.hasHeaderRow) {
      indices.push(r);
      continue;
    }
    const ev = evaluateTableCell(table, r, col);
    if (
      ev.displayValue.toLowerCase().includes(q) ||
      ev.raw.toLowerCase().includes(q)
    ) {
      indices.push(r);
    }
  }
  return indices;
}

/** Merge & centre a rectangular range of cells into the top-left anchor cell. */
export function mergeTableCells(
  table: StructuredTableData,
  r1: number,
  c1: number,
  r2: number,
  c2: number
): StructuredTableData {
  const rMin = Math.max(0, Math.min(r1, r2));
  const rMax = Math.min(table.rows.length - 1, Math.max(r1, r2));
  const cMin = Math.max(0, Math.min(c1, c2));
  const cMax = Math.min((table.rows[0]?.length ?? 1) - 1, Math.max(c1, c2));
  if (rMin === rMax && cMin === cMax) return table;

  const combinedParts: string[] = [];
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      const t = table.rows[r]?.[c]?.text.trim();
      if (t) combinedParts.push(t);
    }
  }

  const anchorKey = `${rMin},${cMin}`;
  const nextRows = table.rows.map((row, ri) =>
    row.map((cell, ci) => {
      if (ri === rMin && ci === cMin) {
        return {
          ...cell,
          text: combinedParts.join(' '),
          align: 'center' as const,
          rowSpan: rMax - rMin + 1,
          colSpan: cMax - cMin + 1,
          mergedInto: undefined,
        };
      }
      if (ri >= rMin && ri <= rMax && ci >= cMin && ci <= cMax) {
        return {
          ...cell,
          text: '',
          rowSpan: undefined,
          colSpan: undefined,
          mergedInto: anchorKey,
        };
      }
      return cell;
    })
  );

  return {...table, rows: nextRows};
}

/** Unmerge a previously merged anchor cell. */
export function unmergeTableCell(
  table: StructuredTableData,
  anchorRow: number,
  anchorCol: number
): StructuredTableData {
  const anchorKey = `${anchorRow},${anchorCol}`;
  const nextRows = table.rows.map((row, ri) =>
    row.map((cell, ci) => {
      if (ri === anchorRow && ci === anchorCol) {
        return {...cell, rowSpan: undefined, colSpan: undefined};
      }
      if (cell.mergedInto === anchorKey) {
        return {...cell, mergedInto: undefined};
      }
      return cell;
    })
  );
  return {...table, rows: nextRows};
}
