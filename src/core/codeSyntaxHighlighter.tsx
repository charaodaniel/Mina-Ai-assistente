import type { CSSProperties } from 'react';

export interface HighlightToken {
  text: string;
  className?: string;
  style?: CSSProperties;
  colorValue?: string;
}

export interface HighlightedLine {
  tokens: HighlightToken[];
  colors: string[];
}

const COLOR_LITERAL_REGEX =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|\d{1,3}%))?\s*\)|hsla?\(\s*\d{1,3}(?:deg|rad|turn)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|\d{1,3}%))?\s*\)/gi;

const JS_KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'of',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'with',
  'yield',
]);

const JS_BUILTINS = new Set([
  'Array',
  'Boolean',
  'Date',
  'Error',
  'JSON',
  'Map',
  'Math',
  'Number',
  'Object',
  'Promise',
  'RegExp',
  'Set',
  'String',
  'console',
  'document',
  'fetch',
  'localStorage',
  'navigator',
  'sessionStorage',
  'setInterval',
  'setTimeout',
  'window',
]);

const PYTHON_KEYWORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'CREATE',
  'TABLE',
  'DROP',
  'ALTER',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'ON',
  'GROUP',
  'BY',
  'ORDER',
  'LIMIT',
  'AS',
  'AND',
  'OR',
  'NOT',
  'NULL',
  'PRIMARY',
  'KEY',
]);

function makeColorToken(literal: string): HighlightToken {
  return {
    text: literal,
    colorValue: literal,
    className: 'text-[#F5F0FF] rounded-[2px]',
    style: {
      boxShadow: `inset 0 -2px 0 ${literal}`,
      backgroundColor: 'rgba(255, 255, 255, 0.06)',
    },
  };
}

function splitTextWithColors(
  text: string,
  baseClassName: string,
  foundColors: string[]
): HighlightToken[] {
  if (!text) return [];
  COLOR_LITERAL_REGEX.lastIndex = 0;
  const tokens: HighlightToken[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = COLOR_LITERAL_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({
        text: text.slice(lastIdx, match.index),
        className: baseClassName,
      });
    }
    const color = match[0];
    foundColors.push(color);
    tokens.push(makeColorToken(color));
    lastIdx = COLOR_LITERAL_REGEX.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push({
      text: text.slice(lastIdx),
      className: baseClassName,
    });
  }

  return tokens;
}

function tokenizeCssLine(line: string, inComment: boolean): {
  tokens: HighlightToken[];
  colors: string[];
  inComment: boolean;
} {
  const tokens: HighlightToken[] = [];
  const colors: string[] = [];
  let i = 0;
  let commentState = inComment;

  const pushText = (text: string, className: string) => {
    if (!text) return;
    tokens.push({ text, className });
  };

  // Detecta se existe ':' fora de seletores pseudo antes de '{' (regra simples por linha)
  const trimmed = line.trim();
  const looksLikePropertyLine =
    !trimmed.startsWith('@') &&
    !trimmed.endsWith('{') &&
    /^[a-zA-Z-]+\s*:/.test(trimmed);

  while (i < line.length) {
    if (commentState) {
      const end = line.indexOf('*/', i);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, inComment: true };
      }
      pushText(line.slice(i, end + 2), 'text-[#7C6FA0]');
      i = end + 2;
      commentState = false;
      continue;
    }

    if (line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, inComment: true };
      }
      pushText(line.slice(i, end + 2), 'text-[#7C6FA0]');
      i = end + 2;
      continue;
    }

    // Cores hex e rgb/hsl
    COLOR_LITERAL_REGEX.lastIndex = i;
    const colorMatch = COLOR_LITERAL_REGEX.exec(line);
    if (colorMatch && colorMatch.index === i) {
      const color = colorMatch[0];
      colors.push(color);
      tokens.push(makeColorToken(color));
      i += color.length;
      continue;
    }

    const ch = line[i];

    // Strings em CSS
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) {
        if (line[j] === '\\') j += 1;
        j += 1;
      }
      const rawStr = line.slice(i, Math.min(line.length, j + 1));
      tokens.push(...splitTextWithColors(rawStr, 'text-[#A3E635]', colors));
      i = Math.min(line.length, j + 1);
      continue;
    }

    // At-rules (@media, @keyframes, etc.)
    if (ch === '@') {
      const m = line.slice(i).match(/^@[a-zA-Z-]+/);
      if (m) {
        pushText(m[0], 'text-[#C084FC]');
        i += m[0].length;
        continue;
      }
    }

    // Seletor de ID (#id) quando não for hex de cor
    if (ch === '#') {
      const m = line.slice(i).match(/^#[a-zA-Z_-][a-zA-Z0-9_-]*/);
      if (m) {
        pushText(m[0], 'text-[#38BDF8]');
        i += m[0].length;
        continue;
      }
    }

    // Seletor de classe (.classe)
    if (ch === '.') {
      const m = line.slice(i).match(/^\.[a-zA-Z_-][a-zA-Z0-9_-]*/);
      if (m) {
        pushText(m[0], 'text-[#34D399]');
        i += m[0].length;
        continue;
      }
    }

    // Pseudo-classes/elementos (:hover, ::before) quando não for propriedade
    if (ch === ':' && !looksLikePropertyLine) {
      const m = line.slice(i).match(/^::?[a-zA-Z-]+/);
      if (m) {
        pushText(m[0], 'text-[#FBBF24]');
        i += m[0].length;
        continue;
      }
    }

    // Números com unidades (16px, 0.5s, 100%)
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(line[i + 1] ?? ''))) {
      const m = line.slice(i).match(/^(?:\d*\.\d+|\d+)(?:px|rem|em|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch)?/);
      if (m) {
        pushText(m[0], 'text-[#FCD34D]');
        i += m[0].length;
        continue;
      }
    }

    // Identificadores: propriedade CSS, função CSS, ou tag seletora
    if (/[a-zA-Z_-]/.test(ch)) {
      const m = line.slice(i).match(/^[a-zA-Z_-][a-zA-Z0-9_-]*/);
      if (m) {
        const word = m[0];
        const after = line.slice(i + word.length);
        if (word.startsWith('--')) {
          pushText(word, 'text-[#38BDF8]');
        } else if (/^\s*\(/.test(after)) {
          pushText(word, 'text-[#93C5FD]');
        } else if (looksLikePropertyLine && /^\s*:/.test(after)) {
          pushText(word, 'text-[#7DD3FC]');
        } else if (!looksLikePropertyLine && /[,{>\s+~]/.test(after[0] ?? '{')) {
          pushText(word, 'text-[#F472B6]');
        } else {
          pushText(word, 'text-[#E5DAFF]');
        }
        i += word.length;
        continue;
      }
    }

    // Pontuação / chaves
    if (/[{}();:,>~+]/.test(ch)) {
      pushText(ch, 'text-[#94A3B8]');
      i += 1;
      continue;
    }

    pushText(ch, 'text-[#F5F0FF]');
    i += 1;
  }

  return { tokens, colors, inComment: commentState };
}

function tokenizeScriptLine(
  line: string,
  language: string,
  inBlockComment: boolean
): {
  tokens: HighlightToken[];
  colors: string[];
  inBlockComment: boolean;
} {
  const tokens: HighlightToken[] = [];
  const colors: string[] = [];
  let i = 0;
  let commentState = inBlockComment;
  const isPython = language === 'python';
  const isSql = language === 'sql';
  const isJson = language === 'json';

  const pushText = (text: string, className: string) => {
    if (!text) return;
    tokens.push({ text, className });
  };

  while (i < line.length) {
    if (commentState) {
      const end = line.indexOf('*/', i);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, inBlockComment: true };
      }
      pushText(line.slice(i, end + 2), 'text-[#7C6FA0]');
      i = end + 2;
      commentState = false;
      continue;
    }

    if (!isPython && !isSql && line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, inBlockComment: true };
      }
      pushText(line.slice(i, end + 2), 'text-[#7C6FA0]');
      i = end + 2;
      continue;
    }

    if (
      (!isPython && !isSql && line.startsWith('//', i)) ||
      (isPython && line[i] === '#') ||
      (language === 'bash' && line[i] === '#') ||
      (isSql && line.startsWith('--', i))
    ) {
      pushText(line.slice(i), 'text-[#7C6FA0]');
      return { tokens, colors, inBlockComment: false };
    }

    COLOR_LITERAL_REGEX.lastIndex = i;
    const colorMatch = COLOR_LITERAL_REGEX.exec(line);
    if (colorMatch && colorMatch.index === i) {
      const color = colorMatch[0];
      colors.push(color);
      tokens.push(makeColorToken(color));
      i += color.length;
      continue;
    }

    const ch = line[i];

    // Strings e template literals
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) {
        if (line[j] === '\\') j += 1;
        j += 1;
      }
      const rawStr = line.slice(i, Math.min(line.length, j + 1));
      const isJsonKey =
        isJson && /^\s*:/.test(line.slice(Math.min(line.length, j + 1)));
      if (isJsonKey) {
        pushText(rawStr, 'text-[#7DD3FC]');
      } else {
        tokens.push(...splitTextWithColors(rawStr, 'text-[#A3E635]', colors));
      }
      i = Math.min(line.length, j + 1);
      continue;
    }

    // JSX Tags simples (<Component ou </div)
    if (
      (language === 'jsx' || language === 'tsx') &&
      ch === '<' &&
      /^<\/?[A-Za-z]/.test(line.slice(i))
    ) {
      const bracket = line.startsWith('</', i) ? '</' : '<';
      pushText(bracket, 'text-[#94A3B8]');
      i += bracket.length;
      const tagMatch = line.slice(i).match(/^[A-Za-z0-9_.$]+/);
      if (tagMatch) {
        pushText(tagMatch[0], 'text-[#F472B6]');
        i += tagMatch[0].length;
      }
      continue;
    }

    // Números
    if (/\d/.test(ch)) {
      const m = line.slice(i).match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
      if (m) {
        pushText(m[0], 'text-[#FCD34D]');
        i += m[0].length;
        continue;
      }
    }

    // Identificadores / palavras-chave / atributos JSX
    if (/[A-Za-z_$]/.test(ch)) {
      const m = line.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (m) {
        const word = m[0];
        const after = line.slice(i + word.length);
        if (isPython && PYTHON_KEYWORDS.has(word)) {
          pushText(word, 'text-[#C084FC]');
        } else if (isSql && SQL_KEYWORDS.has(word.toUpperCase())) {
          pushText(word, 'text-[#C084FC]');
        } else if (!isPython && !isSql && !isJson && JS_KEYWORDS.has(word)) {
          pushText(word, 'text-[#C084FC]');
        } else if (!isPython && !isSql && !isJson && JS_BUILTINS.has(word)) {
          pushText(word, 'text-[#FBBF24]');
        } else if (
          (language === 'jsx' || language === 'tsx') &&
          word === 'className' &&
          /^\s*=/.test(after)
        ) {
          pushText(word, 'text-[#FBBF24]');
          i += word.length;
          const eqMatch = after.match(/^(\s*=\s*)(["'])([^"']*)(["'])/);
          if (eqMatch) {
            pushText(eqMatch[1], 'text-[#94A3B8]');
            pushText(eqMatch[2], 'text-[#94A3B8]');
            pushText(eqMatch[3], 'text-[#34D399]');
            pushText(eqMatch[4], 'text-[#94A3B8]');
            i += eqMatch[0].length;
          }
          continue;
        } else if (
          (language === 'jsx' || language === 'tsx') &&
          word === 'id' &&
          /^\s*=/.test(after)
        ) {
          pushText(word, 'text-[#FBBF24]');
          i += word.length;
          const eqMatch = after.match(/^(\s*=\s*)(["'])([^"']*)(["'])/);
          if (eqMatch) {
            pushText(eqMatch[1], 'text-[#94A3B8]');
            pushText(eqMatch[2], 'text-[#94A3B8]');
            pushText(eqMatch[3], 'text-[#38BDF8]');
            pushText(eqMatch[4], 'text-[#94A3B8]');
            i += eqMatch[0].length;
          }
          continue;
        } else if (/^\s*\(/.test(after)) {
          pushText(word, 'text-[#93C5FD]');
        } else if (/^[A-Z]/.test(word)) {
          pushText(word, 'text-[#FDE68A]');
        } else {
          pushText(word, 'text-[#F5F0FF]');
        }
        i += word.length;
        continue;
      }
    }

    if (/[{}()[\].,:;?+\-*/=<>!&|]/.test(ch)) {
      pushText(ch, 'text-[#94A3B8]');
      i += 1;
      continue;
    }

    pushText(ch, 'text-[#F5F0FF]');
    i += 1;
  }

  return { tokens, colors, inBlockComment: commentState };
}

type HtmlContextMode = 'html' | 'style' | 'script' | 'html-comment';

function tokenizeHtmlLine(
  line: string,
  mode: HtmlContextMode,
  subComment: boolean
): {
  tokens: HighlightToken[];
  colors: string[];
  mode: HtmlContextMode;
  subComment: boolean;
} {
  let currentMode = mode;
  let currentSubComment = subComment;
  const tokens: HighlightToken[] = [];
  const colors: string[] = [];

  const pushText = (text: string, className: string) => {
    if (!text) return;
    tokens.push({ text, className });
  };

  if (currentMode === 'style') {
    const closeIdx = line.search(/<\/style\s*>/i);
    if (closeIdx === -1) {
      const cssRes = tokenizeCssLine(line, currentSubComment);
      return {
        tokens: cssRes.tokens,
        colors: cssRes.colors,
        mode: 'style',
        subComment: cssRes.inComment,
      };
    }
    const beforeClose = line.slice(0, closeIdx);
    const cssRes = tokenizeCssLine(beforeClose, currentSubComment);
    tokens.push(...cssRes.tokens);
    colors.push(...cssRes.colors);
    const rest = line.slice(closeIdx);
    const restRes = tokenizeHtmlLine(rest, 'html', false);
    tokens.push(...restRes.tokens);
    colors.push(...restRes.colors);
    return {
      tokens,
      colors,
      mode: restRes.mode,
      subComment: restRes.subComment,
    };
  }

  if (currentMode === 'script') {
    const closeIdx = line.search(/<\/script\s*>/i);
    if (closeIdx === -1) {
      const jsRes = tokenizeScriptLine(line, 'javascript', currentSubComment);
      return {
        tokens: jsRes.tokens,
        colors: jsRes.colors,
        mode: 'script',
        subComment: jsRes.inBlockComment,
      };
    }
    const beforeClose = line.slice(0, closeIdx);
    const jsRes = tokenizeScriptLine(beforeClose, 'javascript', currentSubComment);
    tokens.push(...jsRes.tokens);
    colors.push(...jsRes.colors);
    const rest = line.slice(closeIdx);
    const restRes = tokenizeHtmlLine(rest, 'html', false);
    tokens.push(...restRes.tokens);
    colors.push(...restRes.colors);
    return {
      tokens,
      colors,
      mode: restRes.mode,
      subComment: restRes.subComment,
    };
  }

  let i = 0;
  while (i < line.length) {
    if (currentMode === 'html-comment') {
      const end = line.indexOf('-->', i);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, mode: 'html-comment', subComment: false };
      }
      pushText(line.slice(i, end + 3), 'text-[#7C6FA0]');
      i = end + 3;
      currentMode = 'html';
      continue;
    }

    if (line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      if (end === -1) {
        pushText(line.slice(i), 'text-[#7C6FA0]');
        return { tokens, colors, mode: 'html-comment', subComment: false };
      }
      pushText(line.slice(i, end + 3), 'text-[#7C6FA0]');
      i = end + 3;
      continue;
    }

    if (line[i] === '<') {
      const doctypeMatch = line.slice(i).match(/^<!DOCTYPE[^>]*>/i);
      if (doctypeMatch) {
        pushText(doctypeMatch[0], 'text-[#C084FC]');
        i += doctypeMatch[0].length;
        continue;
      }

      const tagStartMatch = line.slice(i).match(/^(<\/?)([a-zA-Z][a-zA-Z0-9:-]*)/);
      if (tagStartMatch) {
        const isClosing = tagStartMatch[1] === '</';
        const tagName = tagStartMatch[2];
        pushText(tagStartMatch[1], 'text-[#94A3B8]');
        pushText(tagName, 'text-[#F472B6]');
        i += tagStartMatch[0].length;

        // Lê atributos até '>' ou fim da linha
        while (i < line.length) {
          if (line.startsWith('/>', i)) {
            pushText('/>', 'text-[#94A3B8]');
            i += 2;
            break;
          }
          if (line[i] === '>') {
            pushText('>', 'text-[#94A3B8]');
            i += 1;
            const lowerTag = tagName.toLowerCase();
            if (!isClosing && lowerTag === 'style') {
              currentMode = 'style';
              currentSubComment = false;
            } else if (!isClosing && lowerTag === 'script') {
              currentMode = 'script';
              currentSubComment = false;
            }
            break;
          }

          if (/\s/.test(line[i])) {
            const ws = line.slice(i).match(/^\s+/)?.[0] ?? ' ';
            pushText(ws, 'text-[#F5F0FF]');
            i += ws.length;
            continue;
          }

          const attrMatch = line.slice(i).match(/^[a-zA-Z_:.-][a-zA-Z0-9_:.-]*/);
          if (attrMatch) {
            const attrName = attrMatch[0];
            pushText(attrName, 'text-[#FBBF24]');
            i += attrName.length;

            const eqMatch = line.slice(i).match(/^(\s*=\s*)(["'])([^"']*)(["']?)/);
            if (eqMatch) {
              pushText(eqMatch[1], 'text-[#94A3B8]');
              pushText(eqMatch[2], 'text-[#94A3B8]');
              const val = eqMatch[3];
              const lowerAttr = attrName.toLowerCase();
              if (lowerAttr === 'class' || lowerAttr === 'classname') {
                pushText(val, 'text-[#34D399]');
              } else if (lowerAttr === 'id') {
                pushText(val, 'text-[#38BDF8]');
              } else {
                tokens.push(...splitTextWithColors(val, 'text-[#A3E635]', colors));
              }
              if (eqMatch[4]) {
                pushText(eqMatch[4], 'text-[#94A3B8]');
              }
              i += eqMatch[0].length;
            }
            continue;
          }

          pushText(line[i], 'text-[#94A3B8]');
          i += 1;
        }

        if (currentMode === 'style' && i < line.length) {
          const restRes = tokenizeHtmlLine(line.slice(i), 'style', false);
          tokens.push(...restRes.tokens);
          colors.push(...restRes.colors);
          return {
            tokens,
            colors,
            mode: restRes.mode,
            subComment: restRes.subComment,
          };
        }
        if (currentMode === 'script' && i < line.length) {
          const restRes = tokenizeHtmlLine(line.slice(i), 'script', false);
          tokens.push(...restRes.tokens);
          colors.push(...restRes.colors);
          return {
            tokens,
            colors,
            mode: restRes.mode,
            subComment: restRes.subComment,
          };
        }

        continue;
      }
    }

    const nextTag = line.indexOf('<', i + 1);
    const textChunk = nextTag === -1 ? line.slice(i) : line.slice(i, nextTag);
    tokens.push(...splitTextWithColors(textChunk, 'text-[#EFE8FF]', colors));
    i += textChunk.length;
  }

  return { tokens, colors, mode: currentMode, subComment: currentSubComment };
}

export function highlightCodeLines(
  code: string,
  language: string
): HighlightedLine[] {
  const rawLines = code.split(/\r?\n/);
  const result: HighlightedLine[] = [];

  if (language === 'html' || language === 'svg') {
    let mode: HtmlContextMode = 'html';
    let subComment = false;
    for (const line of rawLines) {
      const res = tokenizeHtmlLine(line, mode, subComment);
      mode = res.mode;
      subComment = res.subComment;
      result.push({
        tokens: res.tokens.length > 0 ? res.tokens : [{ text: '' }],
        colors: res.colors,
      });
    }
    return result;
  }

  if (language === 'css') {
    let inComment = false;
    for (const line of rawLines) {
      const res = tokenizeCssLine(line, inComment);
      inComment = res.inComment;
      result.push({
        tokens: res.tokens.length > 0 ? res.tokens : [{ text: '' }],
        colors: res.colors,
      });
    }
    return result;
  }

  let inBlockComment = false;
  for (const line of rawLines) {
    const res = tokenizeScriptLine(line, language, inBlockComment);
    inBlockComment = res.inBlockComment;
    result.push({
      tokens: res.tokens.length > 0 ? res.tokens : [{ text: '' }],
      colors: res.colors,
    });
  }

  return result;
}

export function extractUniqueColorsFromLines(lines: HighlightedLine[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const line of lines) {
    for (const raw of line.colors) {
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(raw);
      if (unique.length >= 16) return unique;
    }
  }
  return unique;
}
