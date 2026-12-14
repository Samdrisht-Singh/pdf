/**
 * Offline Pure-TypeScript Syntax Highlighter (Run 4 — ₹0, zero external libraries).
 *
 * Supported languages:
 *   C, C++, Python, Java, JavaScript, TypeScript, SQL, HTML, CSS, Bash
 *
 * Produces safe typed tokens rendered strictly via React elements (zero raw HTML injection).
 */
import type {CodeLanguage} from '../types/document';

export type SyntaxTokenKind =
  | 'keyword'
  | 'type'
  | 'string'
  | 'number'
  | 'comment'
  | 'function'
  | 'operator'
  | 'tag'
  | 'attr'
  | 'property'
  | 'variable'
  | 'plain';

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

export interface CodeLanguageOption {
  id: CodeLanguage;
  label: string;
  defaultFilename: string;
}

export const CODE_LANGUAGES: CodeLanguageOption[] = [
  {id: 'python', label: 'Python', defaultFilename: 'main.py'},
  {id: 'c', label: 'C', defaultFilename: 'main.c'},
  {id: 'cpp', label: 'C++', defaultFilename: 'main.cpp'},
  {id: 'java', label: 'Java', defaultFilename: 'Main.java'},
  {id: 'javascript', label: 'JavaScript', defaultFilename: 'script.js'},
  {id: 'typescript', label: 'TypeScript', defaultFilename: 'app.ts'},
  {id: 'sql', label: 'SQL', defaultFilename: 'query.sql'},
  {id: 'html', label: 'HTML', defaultFilename: 'index.html'},
  {id: 'css', label: 'CSS', defaultFilename: 'styles.css'},
  {id: 'bash', label: 'Bash', defaultFilename: 'run.sh'},
];

const KEYWORDS: Record<CodeLanguage, Set<string>> = {
  c: new Set([
    'auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum',
    'extern', 'for', 'goto', 'if', 'inline', 'register', 'restrict', 'return',
    'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'volatile', 'while',
    'include', 'define', 'ifdef', 'ifndef', 'endif', 'NULL',
  ]),
  cpp: new Set([
    'alignas', 'alignof', 'auto', 'break', 'case', 'catch', 'class', 'const',
    'constexpr', 'continue', 'default', 'delete', 'do', 'else', 'enum', 'explicit',
    'export', 'extern', 'false', 'for', 'friend', 'goto', 'if', 'inline', 'mutable',
    'namespace', 'new', 'noexcept', 'nullptr', 'operator', 'override', 'private',
    'protected', 'public', 'return', 'sizeof', 'static', 'struct', 'switch',
    'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename', 'union',
    'using', 'virtual', 'volatile', 'while', 'include', 'define', 'std', 'cout', 'cin', 'endl',
  ]),
  python: new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
    'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global',
    'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass',
    'raise', 'return', 'True', 'try', 'while', 'with', 'yield', 'self',
  ]),
  java: new Set([
    'abstract', 'assert', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'default', 'do', 'else', 'enum', 'extends', 'false', 'final', 'finally', 'for',
    'if', 'implements', 'import', 'instanceof', 'interface', 'native', 'new', 'null',
    'package', 'private', 'protected', 'public', 'return', 'static', 'strictfp',
    'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient',
    'true', 'try', 'volatile', 'while', 'record', 'var',
  ]),
  javascript: new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'false',
    'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let',
    'new', 'null', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw',
    'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield',
  ]),
  typescript: new Set([
    'abstract', 'any', 'as', 'async', 'await', 'break', 'case', 'catch', 'class',
    'const', 'continue', 'declare', 'default', 'delete', 'do', 'else', 'enum',
    'export', 'extends', 'false', 'finally', 'for', 'from', 'function', 'if',
    'implements', 'import', 'in', 'infer', 'instanceof', 'interface', 'is', 'keyof',
    'let', 'module', 'namespace', 'never', 'new', 'null', 'of', 'private',
    'protected', 'public', 'readonly', 'return', 'satisfies', 'static', 'super',
    'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined',
    'unknown', 'var', 'void', 'while', 'yield',
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
    'DELETE', 'CREATE', 'TABLE', 'DROP', 'ALTER', 'ADD', 'JOIN', 'INNER', 'LEFT',
    'RIGHT', 'FULL', 'OUTER', 'ON', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL',
    'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'DISTINCT', 'UNION',
    'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'PRIMARY', 'KEY', 'FOREIGN',
    'REFERENCES', 'INDEX', 'VIEW', 'ASC', 'DESC', 'BETWEEN', 'LIKE', 'EXISTS',
  ]),
  html: new Set([]),
  css: new Set([
    '@media', '@import', '@keyframes', '@supports', '@layer', '@font-face',
    'important', 'from', 'to', 'and', 'not', 'only',
  ]),
  bash: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while',
    'until', 'case', 'esac', 'function', 'return', 'local', 'export', 'unset',
    'readonly', 'shift', 'exit', 'break', 'continue', 'echo', 'printf', 'cd',
    'pwd', 'ls', 'cat', 'grep', 'sed', 'awk', 'find', 'chmod', 'mkdir', 'rm', 'cp', 'mv',
  ]),
};

const TYPES: Record<CodeLanguage, Set<string>> = {
  c: new Set(['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', 'bool', 'size_t', 'FILE']),
  cpp: new Set(['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', 'bool', 'size_t', 'string', 'vector', 'map', 'set', 'pair']),
  python: new Set(['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes', 'object', 'print', 'len', 'range', 'sum', 'min', 'max', 'enumerate', 'zip']),
  java: new Set(['void', 'boolean', 'byte', 'char', 'short', 'int', 'long', 'float', 'double', 'String', 'Integer', 'Double', 'List', 'Map', 'Set', 'ArrayList', 'HashMap', 'System', 'Math']),
  javascript: new Set(['Array', 'Object', 'String', 'Number', 'Boolean', 'Map', 'Set', 'Promise', 'Date', 'Math', 'JSON', 'console', 'window', 'document']),
  typescript: new Set(['string', 'number', 'boolean', 'symbol', 'bigint', 'object', 'Array', 'Record', 'Partial', 'Required', 'Omit', 'Pick', 'Promise', 'Map', 'Set', 'Date', 'Math', 'JSON', 'console']),
  sql: new Set(['INT', 'INTEGER', 'BIGINT', 'VARCHAR', 'CHAR', 'TEXT', 'BOOLEAN', 'DATE', 'TIMESTAMP', 'DECIMAL', 'NUMERIC', 'FLOAT', 'REAL', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX']),
  html: new Set([]),
  css: new Set(['px', 'rem', 'em', 'vh', 'vw', 'fr', 'deg', 'rgb', 'rgba', 'hsl', 'var', 'calc', 'clamp']),
  bash: new Set(['true', 'false']),
};

function tokenizeHtmlLine(line: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let i = 0;
  const len = line.length;
  while (i < len) {
    // HTML comment
    if (line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      tokens.push({kind: 'comment', text: line.slice(i, stop)});
      i = stop;
      continue;
    }
    // Tag
    if (line[i] === '<') {
      const closeIdx = line.indexOf('>', i + 1);
      const end = closeIdx === -1 ? len : closeIdx + 1;
      const chunk = line.slice(i, end);
      const tagMatch = /^(<\/?[A-Za-z0-9-]+)([\s\S]*?)(\/?>?)$/.exec(chunk);
      if (tagMatch) {
        tokens.push({kind: 'tag', text: tagMatch[1]});
        const attrPart = tagMatch[2];
        let aIdx = 0;
        while (aIdx < attrPart.length) {
          const m = /(\s*)([A-Za-z0-9:-]+)(=)("[^"]*"|'[^']*'|[^\s>]+)/.exec(
            attrPart.slice(aIdx)
          );
          if (!m) {
            tokens.push({kind: 'plain', text: attrPart.slice(aIdx)});
            break;
          }
          if (m.index > 0) {
            tokens.push({kind: 'plain', text: attrPart.slice(aIdx, aIdx + m.index)});
          }
          if (m[1]) tokens.push({kind: 'plain', text: m[1]});
          tokens.push({kind: 'attr', text: m[2]});
          tokens.push({kind: 'operator', text: m[3]});
          tokens.push({kind: 'string', text: m[4]});
          aIdx += m.index + m[0].length;
        }
        if (tagMatch[3]) tokens.push({kind: 'tag', text: tagMatch[3]});
      } else {
        tokens.push({kind: 'tag', text: chunk});
      }
      i = end;
      continue;
    }
    const nextTag = line.indexOf('<', i);
    const stop = nextTag === -1 ? len : nextTag;
    tokens.push({kind: 'plain', text: line.slice(i, stop)});
    i = stop;
  }
  return tokens;
}

function tokenizeCssLine(line: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let i = 0;
  const len = line.length;
  while (i < len) {
    if (line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      tokens.push({kind: 'comment', text: line.slice(i, stop)});
      i = stop;
      continue;
    }
    if (line[i] === '"' || line[i] === "'") {
      const q = line[i];
      let j = i + 1;
      while (j < len && line[j] !== q) {
        if (line[j] === '\\') j++;
        j++;
      }
      const stop = Math.min(len, j + 1);
      tokens.push({kind: 'string', text: line.slice(i, stop)});
      i = stop;
      continue;
    }
    // Hex color
    if (line[i] === '#' && /[0-9a-fA-F]{3,8}/.test(line.slice(i + 1, i + 9))) {
      const m = /^#[0-9a-fA-F]{3,8}/.exec(line.slice(i));
      if (m) {
        tokens.push({kind: 'number', text: m[0]});
        i += m[0].length;
        continue;
      }
    }
    // CSS property name before ':'
    const propMatch = /^([a-z-]+)(\s*:)/.exec(line.slice(i));
    if (propMatch) {
      tokens.push({kind: 'property', text: propMatch[1]});
      tokens.push({kind: 'operator', text: propMatch[2]});
      i += propMatch[0].length;
      continue;
    }
    // Selector / at-rule
    if (line[i] === '@' || line[i] === '.') {
      const m = /^[@.][A-Za-z0-9_-]+/.exec(line.slice(i));
      if (m) {
        tokens.push({kind: line[i] === '@' ? 'keyword' : 'tag', text: m[0]});
        i += m[0].length;
        continue;
      }
    }
    // Number with optional unit
    const numMatch = /^\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|fr|s|ms|deg)?/.exec(line.slice(i));
    if (numMatch) {
      tokens.push({kind: 'number', text: numMatch[0]});
      i += numMatch[0].length;
      continue;
    }
    tokens.push({kind: 'plain', text: line[i]});
    i++;
  }
  return tokens;
}

/**
 * Tokenize a single line of source code for the given language.
 * Pure, synchronous, deterministic, zero DOM/regex-backtracking risk.
 */
export function tokenizeCodeLine(
  line: string,
  language: CodeLanguage
): SyntaxToken[] {
  if (!line) return [{kind: 'plain', text: ''}];
  if (language === 'html') return tokenizeHtmlLine(line);
  if (language === 'css') return tokenizeCssLine(line);

  const kwSet = KEYWORDS[language];
  const typeSet = TYPES[language];
  const isSql = language === 'sql';
  const hashComment = language === 'python' || language === 'bash';
  const dashComment = language === 'sql';
  const slashComment =
    language === 'c' ||
    language === 'cpp' ||
    language === 'java' ||
    language === 'javascript' ||
    language === 'typescript';

  const tokens: SyntaxToken[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i];

    // Single-line comments
    if (hashComment && ch === '#') {
      tokens.push({kind: 'comment', text: line.slice(i)});
      break;
    }
    if (dashComment && line.startsWith('--', i)) {
      tokens.push({kind: 'comment', text: line.slice(i)});
      break;
    }
    if (slashComment && line.startsWith('//', i)) {
      tokens.push({kind: 'comment', text: line.slice(i)});
      break;
    }
    if (slashComment && line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      const stop = end === -1 ? len : end + 2;
      tokens.push({kind: 'comment', text: line.slice(i, stop)});
      i = stop;
      continue;
    }

    // C/C++ preprocessor directive (#include, #define)
    if ((language === 'c' || language === 'cpp') && ch === '#') {
      const m = /^#[A-Za-z_]+/.exec(line.slice(i));
      if (m) {
        tokens.push({kind: 'keyword', text: m[0]});
        i += m[0].length;
        continue;
      }
    }

    // Bash variable ($VAR, ${VAR})
    if (language === 'bash' && ch === '$') {
      const m = /^\$(?:\{[A-Za-z0-9_@#?*!-]+\}|[A-Za-z0-9_@#?*!-]+)/.exec(line.slice(i));
      if (m) {
        tokens.push({kind: 'variable', text: m[0]});
        i += m[0].length;
        continue;
      }
    }

    // Strings ('...', "...", `...`)
    if (ch === '"' || ch === "'" || (ch === '`' && (language === 'javascript' || language === 'typescript' || language === 'bash'))) {
      let j = i + 1;
      while (j < len && line[j] !== ch) {
        if (line[j] === '\\') j++;
        j++;
      }
      const stop = Math.min(len, j + 1);
      tokens.push({kind: 'string', text: line.slice(i, stop)});
      i = stop;
      continue;
    }

    // Numbers (hex, float, int)
    if (/[0-9]/.test(ch)) {
      const m = /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[fFlLuU]?)/.exec(line.slice(i));
      if (m) {
        tokens.push({kind: 'number', text: m[0]});
        i += m[0].length;
        continue;
      }
    }

    // Identifiers, keywords, types, function calls
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(i));
      if (m) {
        const word = m[0];
        const lookup = isSql ? word.toUpperCase() : word;
        const nextNonSpace = line.slice(i + word.length).match(/^\s*\(/);
        let kind: SyntaxTokenKind = 'plain';
        if (kwSet.has(lookup)) {
          kind = 'keyword';
        } else if (typeSet.has(lookup)) {
          kind = 'type';
        } else if (nextNonSpace) {
          kind = 'function';
        }
        tokens.push({kind, text: word});
        i += word.length;
        continue;
      }
    }

    // Operators & punctuation
    if (/[=+\-*/<>!&|%^~?:;,.()[\]{}]/.test(ch)) {
      tokens.push({kind: 'operator', text: ch});
      i++;
      continue;
    }

    // Plain whitespace or other characters (batch consecutive plain chars)
    let j = i + 1;
    while (j < len && /\s/.test(line[j]) && /\s/.test(ch)) j++;
    tokens.push({kind: 'plain', text: line.slice(i, j)});
    i = j;
  }

  return tokens;
}

/** Tokenize a full multi-line code snippet into lines of SyntaxTokens. */
export function tokenizeCode(
  code: string,
  language: CodeLanguage
): SyntaxToken[][] {
  return code.split('\n').map((line) => tokenizeCodeLine(line, language));
}

/** High-contrast Tailwind colour classes per syntax token (Light + Dark). */
export function getSyntaxTokenClass(kind: SyntaxTokenKind): string {
  switch (kind) {
    case 'keyword':
      return 'text-[#B91C1C] dark:text-[#F87171] font-semibold';
    case 'type':
      return 'text-[#0F766E] dark:text-[#2DD4BF]';
    case 'string':
      return 'text-[#15803D] dark:text-[#86EFAC]';
    case 'number':
      return 'text-[#B45309] dark:text-[#FBBF24]';
    case 'comment':
      return 'text-[#64748B] dark:text-[#94A3B8] italic';
    case 'function':
      return 'text-[#1D4ED8] dark:text-[#60A5FA]';
    case 'tag':
      return 'text-[#9F1239] dark:text-[#FB7185] font-medium';
    case 'attr':
    case 'property':
      return 'text-[#6D28D9] dark:text-[#C4B5FD]';
    case 'variable':
      return 'text-[#0369A1] dark:text-[#38BDF8]';
    case 'operator':
      return 'text-[#475569] dark:text-[#CBD5E1]';
    case 'plain':
    default:
      return 'text-[#141B29] dark:text-[#E2E8F0]';
  }
}
