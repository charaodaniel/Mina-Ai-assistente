import type { ChatMessage } from '../types/mina';

export interface CodeFileItem {
  id: string;
  filename: string;
  language: string;
  code: string;
  lineCount: number;
}

export interface CodeWorkspaceSnapshot {
  id: string;
  messageId: string;
  title: string;
  timestamp: number;
  files: CodeFileItem[];
  isWebRenderable: boolean;
  isStreaming: boolean;
  summaryText: string;
}

const LANGUAGE_ALIASES: Record<string, string> = {
  htm: 'html',
  html: 'html',
  svg: 'svg',
  css: 'css',
  scss: 'css',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'tsx',
  jsx: 'jsx',
  py: 'python',
  python: 'python',
  json: 'json',
  sql: 'sql',
  sh: 'bash',
  bash: 'bash',
  shell: 'bash',
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
};

const DEFAULT_FILENAMES: Record<string, string> = {
  html: 'index.html',
  svg: 'graphic.svg',
  css: 'style.css',
  javascript: 'script.js',
  typescript: 'index.ts',
  tsx: 'App.tsx',
  jsx: 'App.jsx',
  python: 'main.py',
  json: 'data.json',
  sql: 'query.sql',
  bash: 'script.sh',
  markdown: 'README.md',
  text: 'snippet.txt',
};

const LANGUAGE_DISPLAY_NAMES: Record<string, string> = {
  html: 'HTML',
  svg: 'SVG',
  css: 'CSS',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  python: 'Python',
  json: 'JSON',
  sql: 'SQL',
  bash: 'Shell',
  markdown: 'Markdown',
  text: 'Texto',
};

const WEB_LANGUAGES = new Set(['html', 'css', 'javascript', 'svg']);

export function getLanguageDisplayName(language: string): string {
  return LANGUAGE_DISPLAY_NAMES[language] ?? language.toUpperCase();
}

function normalizeLanguage(rawLang: string): string {
  const token = rawLang.trim().toLowerCase().split(/[\s:;,]+/)[0] ?? '';
  if (!token) return 'text';
  return LANGUAGE_ALIASES[token] ?? token;
}

function extractFilenameHint(
  fenceHeader: string,
  code: string,
  language: string,
  usedNames: Set<string>
): string {
  const headerMatch =
    fenceHeader.match(/(?:file|filename|title|path)\s*=\s*["']?([^"'\s]+)["']?/i) ??
    fenceHeader.match(/^[a-z0-9_+-]+[:\s]+([a-z0-9_./-]+\.[a-z0-9]+)$/i);

  let candidate = headerMatch?.[1]?.trim();

  if (!candidate) {
    const firstLine = code.split(/\r?\n/)[0]?.trim() ?? '';
    const commentMatch = firstLine.match(
      /^(?:\/\/|\/\*|<!--|#)\s*([a-z0-9_.-]+\.[a-z0-9]+)\s*(?:\*\/|-->)?$/i
    );
    if (commentMatch?.[1]) {
      candidate = commentMatch[1];
    }
  }

  if (!candidate) {
    candidate = DEFAULT_FILENAMES[language] ?? `codigo.${language || 'txt'}`;
  }

  const safeBase = candidate.replace(/[^a-zA-Z0-9_.-]/g, '') || 'codigo.txt';
  if (!usedNames.has(safeBase)) {
    usedNames.add(safeBase);
    return safeBase;
  }

  const dotIdx = safeBase.lastIndexOf('.');
  const stem = dotIdx > 0 ? safeBase.slice(0, dotIdx) : safeBase;
  const ext = dotIdx > 0 ? safeBase.slice(dotIdx) : '';
  let counter = 2;
  while (usedNames.has(`${stem}-${counter}${ext}`)) {
    counter += 1;
  }
  const uniqueName = `${stem}-${counter}${ext}`;
  usedNames.add(uniqueName);
  return uniqueName;
}

interface ParsedFenceBlock {
  header: string;
  language: string;
  code: string;
  closed: boolean;
}

function parseMarkdownFences(
  content: string,
  allowUnclosedTrailing: boolean
): ParsedFenceBlock[] {
  if (!content || !content.includes('```')) return [];

  const blocks: ParsedFenceBlock[] = [];
  const closedRegex = /```([^\r\n`]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = closedRegex.exec(content)) !== null) {
    const header = (match[1] ?? '').trim();
    const code = (match[2] ?? '').replace(/\n$/, '');
    blocks.push({
      header,
      language: normalizeLanguage(header),
      code,
      closed: true,
    });
    lastIndex = closedRegex.lastIndex;
  }

  if (allowUnclosedTrailing) {
    const tail = content.slice(lastIndex);
    const openMatch = tail.match(/```([^\r\n`]*)\r?\n([\s\S]*)$/);
    if (openMatch) {
      const header = (openMatch[1] ?? '').trim();
      blocks.push({
        header,
        language: normalizeLanguage(header),
        code: openMatch[2] ?? '',
        closed: false,
      });
    }
  }

  return blocks;
}

export function messageHasCodeBlocks(
  content: string,
  includeOpenStreamFence = false
): boolean {
  return parseMarkdownFences(content, includeOpenStreamFence).length > 0;
}

export function extractCodeSnapshotsFromMessages(
  messages: ChatMessage[],
  streamingMessageId: string | null
): CodeWorkspaceSnapshot[] {
  const snapshots: CodeWorkspaceSnapshot[] = [];

  for (const msg of messages) {
    if (msg.role !== 'assistant' || msg.error || !msg.content) continue;
    const isStreaming = msg.id === streamingMessageId;
    const fences = parseMarkdownFences(msg.content, isStreaming);
    if (fences.length === 0) continue;

    const usedNames = new Set<string>();
    const files: CodeFileItem[] = fences
      .filter((f) => f.code.trim().length > 0 || isStreaming)
      .map((fence, idx) => {
        const filename = extractFilenameHint(
          fence.header,
          fence.code,
          fence.language,
          usedNames
        );
        return {
          id: `${msg.id}-file-${idx}`,
          filename,
          language: fence.language,
          code: fence.code,
          lineCount: fence.code ? fence.code.split(/\r?\n/).length : 1,
        };
      });

    if (files.length === 0) continue;

    const isWebRenderable = files.some((f) => WEB_LANGUAGES.has(f.language));
    const summaryText = stripCodeForDisplay(msg.content);
    const firstSentence = summaryText
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .find((s) => s.length >= 4);

    const title = firstSentence
      ? firstSentence.slice(0, 56)
      : files.length === 1
        ? files[0].filename
        : `${files[0].filename} (+${files.length - 1})`;

    snapshots.push({
      id: `monitor-${msg.id}`,
      messageId: msg.id,
      title,
      timestamp: msg.timestamp,
      files,
      isWebRenderable,
      isStreaming,
      summaryText,
    });
  }

  return snapshots;
}

/**
 * Remove blocos de código extensos da bolha de conversa para exibir apenas
 * a explicação humana da Mina junto do atalho para o Monitor.
 */
export function stripCodeForDisplay(content: string): string {
  if (!content) return '';
  let text = content.replace(/```[^\r\n`]*\r?\n[\s\S]*?```/g, '\n');
  text = text.replace(/```[^\r\n`]*\r?\n[\s\S]*$/g, '\n');
  text = text
    .replace(/\n{3,}/g, '\n\n')
    .replace(/:\s*$/, '.')
    .trim();
  return text;
}

/**
 * Remove blocos e trechos técnicos de código antes da síntese de voz (TTS)
 * para que a Mina não leia tags, chaves ou linhas de código em voz alta.
 */
export function stripCodeForSpeech(content: string): {
  spokenText: string;
  hadCode: boolean;
} {
  if (!content) return { spokenText: '', hadCode: false };

  const hadFencedCode = /```[\s\S]*/.test(content);
  let text = content.replace(/```[^\r\n`]*\r?\n[\s\S]*?```/g, ' ');
  text = text.replace(/```[^\r\n`]*\r?\n[\s\S]*$/g, ' ');

  // Remove trechos inline que parecem sintaxe de código (<tag>, func(), obj.prop, etc.)
  text = text.replace(/`([^`]+)`/g, (_full, inner: string) => {
    const looksLikeSyntax = /[<>{}()[\];=/\\]/.test(inner);
    return looksLikeSyntax ? '' : inner;
  });

  // Limpa formatação Markdown residual, links e URLs para fala limpa
  text = text
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[(\d+(?:,\s*\d+)*)\]/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*$/g, '.')
    .trim();

  return {
    spokenText: text,
    hadCode: hadFencedCode,
  };
}

function escapeStyleCloseTag(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

function escapeScriptCloseTag(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script');
}

const PREVIEW_CONSOLE_BRIDGE_SCRIPT = `<script>
(function(){
  function send(level, args) {
    try {
      var parts = [];
      for (var i = 0; i < args.length; i++) {
        var item = args[i];
        if (typeof item === 'string') parts.push(item);
        else {
          try { parts.push(JSON.stringify(item)); }
          catch (e) { parts.push(String(item)); }
        }
      }
      window.parent.postMessage({
        source: 'mina-code-preview',
        level: level,
        message: parts.join(' ').slice(0, 500)
      }, '*');
    } catch (err) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origError = console.error;
  console.log = function(){ send('log', arguments); if (origLog) origLog.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); if (origWarn) origWarn.apply(console, arguments); };
  console.error = function(){ send('error', arguments); if (origError) origError.apply(console, arguments); };
  window.addEventListener('error', function(e){
    send('error', [e && e.message ? e.message : 'Erro de execução']);
  });
})();
</script>`;

/**
 * Combina arquivos HTML, CSS, SVG e JavaScript em um documento único
 * isolado para renderização segura via <iframe sandbox="allow-scripts" srcDoc={...} />.
 */
export function composeWebPreviewDocument(files: CodeFileItem[]): string | null {
  const htmlFiles = files.filter((f) => f.language === 'html');
  const svgFiles = files.filter((f) => f.language === 'svg');
  const cssFiles = files.filter((f) => f.language === 'css');
  const jsFiles = files.filter((f) => f.language === 'javascript');

  if (
    htmlFiles.length === 0 &&
    svgFiles.length === 0 &&
    cssFiles.length === 0 &&
    jsFiles.length === 0
  ) {
    return null;
  }

  const combinedCss = cssFiles.map((f) => f.code).join('\n\n');
  const combinedJs = jsFiles.map((f) => f.code).join('\n\n');
  const styleBlock = combinedCss.trim()
    ? `<style>\n${escapeStyleCloseTag(combinedCss)}\n</style>`
    : '';
  const scriptBlock = combinedJs.trim()
    ? `<script>\n${escapeScriptCloseTag(combinedJs)}\n</script>`
    : '';

  const rawHtml = [
    ...htmlFiles.map((f) => f.code),
    ...svgFiles.map((f) => f.code),
  ]
    .join('\n\n')
    .trim();

  const isFullDocument = /<!doctype\s+html|<html[\s>]/i.test(rawHtml);

  if (isFullDocument) {
    let doc = rawHtml;
    const headAdditions = `${PREVIEW_CONSOLE_BRIDGE_SCRIPT}\n${styleBlock}`;
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${headAdditions}\n</head>`);
    } else if (/<head[^>]*>/i.test(doc)) {
      doc = doc.replace(/<head[^>]*>/i, (m) => `${m}\n${headAdditions}`);
    } else {
      doc = doc.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${headAdditions}</head>`);
    }

    if (scriptBlock) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
      } else {
        doc = `${doc}\n${scriptBlock}`;
      }
    }
    return doc;
  }

  const jsOnlyFallbackBody =
    !rawHtml && !combinedCss.trim() && combinedJs.trim()
      ? `<div id="app" style="font-family:system-ui,sans-serif;padding:20px;color:#0f172a;">
  <p style="margin:0 0 8px;font-size:13px;color:#475569;">Saída do script JavaScript:</p>
  <pre id="mina-js-out" style="margin:0;padding:12px;border-radius:10px;background:#f1f5f9;font-family:monospace;font-size:13px;white-space:pre-wrap;"></pre>
</div>
<script>
(function(){
  var out = document.getElementById('mina-js-out');
  var prevLog = console.log;
  console.log = function(){
    if (prevLog) prevLog.apply(console, arguments);
    if (!out) return;
    var text = Array.prototype.slice.call(arguments).map(function(x){
      return typeof x === 'string' ? x : JSON.stringify(x);
    }).join(' ');
    out.textContent += (out.textContent ? '\\n' : '') + text;
  };
})();
</script>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${PREVIEW_CONSOLE_BRIDGE_SCRIPT}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; min-height: 100%; font-family: system-ui, -apple-system, sans-serif; }
</style>
${styleBlock}
</head>
<body>
${rawHtml || jsOnlyFallbackBody}
${scriptBlock}
</body>
</html>`;
}
