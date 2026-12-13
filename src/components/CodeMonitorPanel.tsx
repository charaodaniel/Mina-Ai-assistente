import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FolderOpen,
  FolderX,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  SplitSquareVertical,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildProjectSlug,
  createProjectZipBlob,
} from '../core/codeProjectArchive';
import {
  extractUniqueColorsFromLines,
  highlightCodeLines,
} from '../core/codeSyntaxHighlighter';
import {
  composeWebPreviewDocument,
  getLanguageDisplayName,
  type CodeFileItem,
  type CodeWorkspaceSnapshot,
} from '../core/codeWorkspace';

interface CodeMonitorPanelProps {
  snapshots: CodeWorkspaceSnapshot[];
  selectedMessageId: string | null;
  isCodeClosed: boolean;
  onSelectMessageId: (messageId: string) => void;
  onCloseCode: () => void;
  onDeleteSnapshot: (snapshot: CodeWorkspaceSnapshot) => void;
  onDeletePreviousSnapshots: (keepSnapshotId: string) => void;
  onClearAllSnapshots: () => void;
  onDeleteFile: (snapshot: CodeWorkspaceSnapshot, fileId: string) => void;
  editedOverrides: Record<string, string>;
  onChangeFileCode: (fileId: string, nextCode: string) => void;
  onResetFileCode: (fileId: string) => void;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
  onOpenChat: () => void;
  onRequestCodeSample: (prompt: string) => Promise<void>;
}

type MonitorViewMode = 'split' | 'preview' | 'code';
type MonitorWallpaperId = 'sakura' | 'studio';

interface MonitorWallpaperOption {
  id: MonitorWallpaperId;
  label: string;
  src: string;
  alt: string;
}

const MONITOR_WALLPAPER_STORAGE_KEY = 'mina_monitor_wallpaper_v1';

const MONITOR_WALLPAPERS: MonitorWallpaperOption[] = [
  {
    id: 'sakura',
    label: 'Cerejeiras',
    src: '/src/assets/images/monitor_wallpaper_sakura_1797181164590.jpg',
    alt: 'Papel de parede anime do monitor da Mina com cerejeiras ao entardecer sobre a cidade e o lago',
  },
  {
    id: 'studio',
    label: 'Estrelado',
    src: '/src/assets/images/monitor_wallpaper_studio_1797181166082.jpg',
    alt: 'Papel de parede anime do monitor da Mina com céu noturno estrelado, lua crescente e fitas de luz lilás',
  },
];

function loadSavedWallpaperId(): MonitorWallpaperId {
  try {
    const saved = window.localStorage.getItem(MONITOR_WALLPAPER_STORAGE_KEY);
    if (saved === 'sakura' || saved === 'studio') {
      return saved;
    }
  } catch {
    // Armazenamento local indisponível
  }
  return 'sakura';
}

interface ConsoleEntry {
  id: number;
  level: 'log' | 'warn' | 'error';
  message: string;
}

function formatSnapshotTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function CodeMonitorPanel({
  snapshots,
  selectedMessageId,
  isCodeClosed,
  onSelectMessageId,
  onCloseCode,
  onDeleteSnapshot,
  onDeletePreviousSnapshots,
  onClearAllSnapshots,
  onDeleteFile,
  editedOverrides,
  onChangeFileCode,
  onResetFileCode,
  isExpanded,
  onToggleExpanded,
  onClose,
  onOpenChat,
  onRequestCodeSample,
}: CodeMonitorPanelProps) {
  const activeSnapshot = useMemo(() => {
    if (isCodeClosed || snapshots.length === 0) return null;
    if (selectedMessageId) {
      const match = snapshots.find((s) => s.messageId === selectedMessageId);
      if (match) return match;
    }
    return snapshots[snapshots.length - 1] ?? null;
  }, [snapshots, selectedMessageId, isCodeClosed]);

  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [viewMode, setViewMode] = useState<MonitorViewMode>('split');
  const [copiedFileId, setCopiedFileId] = useState<string | null>(null);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [showFileManager, setShowFileManager] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [wallpaperId, setWallpaperId] = useState<MonitorWallpaperId>(
    loadSavedWallpaperId
  );
  const [failedWallpapers, setFailedWallpapers] = useState<
    Record<string, boolean>
  >({});
  const [desktopClock, setDesktopClock] = useState<Date>(() => new Date());

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const consoleSeqRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const colorCopyTimerRef = useRef<number | null>(null);
  const clearConfirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeSnapshot) return;
    setDesktopClock(new Date());
    const timer = window.setInterval(() => {
      setDesktopClock(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [activeSnapshot]);

  useEffect(() => {
    setSelectedFileIndex(0);
    setConsoleLogs([]);
  }, [activeSnapshot?.id]);

  useEffect(() => {
    if (!activeSnapshot) return;
    if (!activeSnapshot.isWebRenderable && viewMode !== 'code') {
      setViewMode('code');
    } else if (activeSnapshot.isWebRenderable && viewMode === 'code') {
      setViewMode('split');
    }
    // Apenas ajusta modo padrão ao trocar o projeto ativo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSnapshot?.id, activeSnapshot?.isWebRenderable]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (colorCopyTimerRef.current !== null) {
        window.clearTimeout(colorCopyTimerRef.current);
      }
      if (clearConfirmTimerRef.current !== null) {
        window.clearTimeout(clearConfirmTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data as unknown;
      if (!data || typeof data !== 'object') return;
      const payload = data as {
        source?: unknown;
        level?: unknown;
        message?: unknown;
      };
      if (payload.source !== 'mina-code-preview') return;
      if (typeof payload.message !== 'string') return;
      const level =
        payload.level === 'error' || payload.level === 'warn'
          ? payload.level
          : 'log';

      consoleSeqRef.current += 1;
      const entryId = consoleSeqRef.current;
      setConsoleLogs((prev) => [
        ...prev.slice(-24),
        { id: entryId, level, message: payload.message as string },
      ]);
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const getEffectiveFiles = (snapshot: CodeWorkspaceSnapshot): CodeFileItem[] =>
    snapshot.files.map((file) => {
      const override = editedOverrides[file.id];
      if (typeof override === 'string') {
        return {
          ...file,
          code: override,
          lineCount: override ? override.split(/\r?\n/).length : 1,
        };
      }
      return file;
    });

  const effectiveFiles: CodeFileItem[] = useMemo(() => {
    if (!activeSnapshot) return [];
    return getEffectiveFiles(activeSnapshot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSnapshot, editedOverrides]);

  const safeFileIndex = Math.min(
    selectedFileIndex,
    Math.max(0, effectiveFiles.length - 1)
  );
  const activeFile = effectiveFiles[safeFileIndex] ?? null;
  const originalFile = activeSnapshot?.files[safeFileIndex] ?? null;
  const isActiveFileEdited =
    Boolean(activeFile && originalFile) &&
    activeFile!.code !== originalFile!.code;

  const highlightedLines = useMemo(() => {
    if (!activeFile) return [];
    return highlightCodeLines(activeFile.code, activeFile.language);
  }, [activeFile]);

  const fileDetectedColors = useMemo(
    () => extractUniqueColorsFromLines(highlightedLines),
    [highlightedLines]
  );

  const previewDocument = useMemo(() => {
    if (!activeSnapshot?.isWebRenderable) return null;
    if (
      activeSnapshot.isStreaming &&
      effectiveFiles.every((f) => f.code.trim().length < 8)
    ) {
      return null;
    }
    return composeWebPreviewDocument(effectiveFiles);
  }, [activeSnapshot?.isWebRenderable, activeSnapshot?.isStreaming, effectiveFiles]);

  const reversedSnapshots = useMemo(
    () => [...snapshots].reverse(),
    [snapshots]
  );

  const handleCopyCode = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopiedFileId(activeFile.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedFileId(null);
      }, 1800);
    } catch {
      // Clipboard bloqueado pelo navegador
    }
  };

  const handleCopyColor = async (colorValue: string) => {
    try {
      await navigator.clipboard.writeText(colorValue);
      setCopiedColor(colorValue);
      if (colorCopyTimerRef.current !== null) {
        window.clearTimeout(colorCopyTimerRef.current);
      }
      colorCopyTimerRef.current = window.setTimeout(() => {
        setCopiedColor(null);
      }, 1500);
    } catch {
      // Clipboard bloqueado pelo navegador
    }
  };

  const handleDownloadFile = (file: CodeFileItem) => {
    const safeName =
      file.filename.replace(/[^a-zA-Z0-9_.-]/g, '') || 'codigo.txt';
    const blob = new Blob([file.code], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, safeName);
  };

  const handleDownloadProjectZip = (snapshot: CodeWorkspaceSnapshot) => {
    const files = getEffectiveFiles(snapshot);
    if (files.length === 0) return;
    const blob = createProjectZipBlob(
      files.map((f) => ({ name: f.filename, content: f.code }))
    );
    triggerBlobDownload(blob, `${buildProjectSlug(snapshot.title)}.zip`);
  };

  const handleResetEdits = () => {
    if (!activeFile) return;
    onResetFileCode(activeFile.id);
    setConsoleLogs([]);
    setPreviewNonce((n) => n + 1);
  };

  const handleRefreshPreview = () => {
    setConsoleLogs([]);
    setPreviewNonce((n) => n + 1);
  };

  const handleRequestClearAll = () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      if (clearConfirmTimerRef.current !== null) {
        window.clearTimeout(clearConfirmTimerRef.current);
      }
      clearConfirmTimerRef.current = window.setTimeout(() => {
        setConfirmClearAll(false);
      }, 4000);
      return;
    }
    setConfirmClearAll(false);
    onClearAllSnapshots();
  };

  const effectiveViewMode: MonitorViewMode =
    activeSnapshot?.isWebRenderable ? viewMode : 'code';

  const errorCount = consoleLogs.filter((l) => l.level === 'error').length;

  const activeWallpaper =
    MONITOR_WALLPAPERS.find((item) => item.id === wallpaperId) ??
    MONITOR_WALLPAPERS[0];

  const handleSelectWallpaper = (nextId: MonitorWallpaperId) => {
    setWallpaperId(nextId);
    try {
      window.localStorage.setItem(MONITOR_WALLPAPER_STORAGE_KEY, nextId);
    } catch {
      // Ignora erro de escrita em modo privado
    }
  };

  const formattedClockTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(desktopClock);
    } catch {
      return '';
    }
  }, [desktopClock]);

  const formattedClockDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(desktopClock);
    } catch {
      return '';
    }
  }, [desktopClock]);

  return (
    <section
      aria-label="Monitor da Mina"
      className="flex h-full min-h-0 flex-col justify-between"
    >
      {/* Moldura principal do monitor da estação da Mina */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#C4A7FF]/28 bg-[#0E091E]/92 backdrop-blur-xl shadow-[0_22px_56px_rgba(6,4,14,0.78)]">
        {/* Barra superior do monitor */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#C4A7FF]/14 bg-[#140D2A]/90 px-4 py-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C4A7FF]/25 bg-[#1D143B] text-[#F5A8D5]">
              <Monitor className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold leading-tight text-[#F5F0FF] truncate">
                Monitor da Mina
              </h2>
              {activeSnapshot ? (
                <p className="mt-0.5 text-xs text-[#C4A7FF]/75 truncate">
                  {activeSnapshot.files.length}{' '}
                  {activeSnapshot.files.length === 1 ? 'arquivo' : 'arquivos'}
                  {activeSnapshot.isWebRenderable ? ' · Render web' : ''}
                  {activeSnapshot.timestamp
                    ? ` · ${formatSnapshotTime(activeSnapshot.timestamp)}`
                    : ''}
                  {activeSnapshot.isStreaming ? ' · Escrevendo...' : ''}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-[#C4A7FF]/75 truncate">
                  {snapshots.length > 0
                    ? `Área de trabalho · ${snapshots.length} ${
                        snapshots.length === 1 ? 'projeto salvo' : 'projetos salvos'
                      }`
                    : 'Área de código e visualização ao vivo'}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowFileManager((v) => !v)}
              aria-pressed={showFileManager}
              title="Gerenciador de arquivos e projetos"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                showFileManager
                  ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/30 text-white'
                  : 'border-[#C4A7FF]/20 bg-[#1B1336] text-[#E5DAFF] hover:border-[#F5A8D5]/45 hover:text-white'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
              <span>
                Arquivos{snapshots.length > 0 ? ` (${snapshots.length})` : ''}
              </span>
            </button>

            {activeSnapshot && (
              <button
                type="button"
                onClick={onCloseCode}
                title="Fechar código aberto e voltar ao papel de parede sem fechar o monitor"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4A7FF]/20 bg-[#1B1336] px-2.5 py-1.5 text-xs font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 transition-colors hover:border-[#F5A8D5]/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
              >
                <FolderX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fechar código</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleExpanded}
              title={isExpanded ? 'Reduzir largura do monitor' : 'Expandir monitor'}
              aria-label={isExpanded ? 'Reduzir largura do monitor' : 'Expandir monitor'}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-[#C4A7FF]/20 bg-[#1B1336] px-2.5 py-1.5 text-xs font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 transition-colors hover:border-[#F5A8D5]/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
            >
              {isExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isExpanded ? 'Reduzir' : 'Expandir'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar monitor"
              title="Fechar monitor"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#C4A7FF]/20 bg-[#1B1336] text-[#C4A7FF] transition-colors hover:border-[#F5A8D5]/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Corpo interno: Gerenciador de arquivos lateral + Área de trabalho / Editor */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row overflow-hidden">
          {showFileManager && (
            <aside
              aria-label="Gerenciador de arquivos e projetos"
              className="flex max-h-[240px] sm:max-h-none w-full sm:w-[235px] md:w-[255px] shrink-0 flex-col border-b sm:border-b-0 sm:border-r border-[#C4A7FF]/14 bg-[#0D081C]"
            >
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#C4A7FF]/12 px-3 py-2.5">
                <span className="text-xs font-semibold text-[#F5F0FF] truncate">
                  Projetos e arquivos
                </span>
                {snapshots.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRequestClearAll}
                    className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                      confirmClearAll
                        ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                        : 'text-[#C4A7FF]/80 hover:bg-rose-500/15 hover:text-rose-200'
                    }`}
                  >
                    {confirmClearAll ? 'Confirmar exclusão' : 'Limpar tudo'}
                  </button>
                )}
              </div>

              {activeSnapshot && snapshots.length > 1 && (
                <div className="shrink-0 border-b border-[#C4A7FF]/10 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onDeletePreviousSnapshots(activeSnapshot.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#C4A7FF]/18 bg-[#160F2E] px-2.5 py-1.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
                  >
                    <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Apagar itens anteriores</span>
                  </button>
                </div>
              )}

              <div className="mina-scroll min-h-0 flex-1 overflow-y-auto divide-y divide-[#C4A7FF]/10">
                {reversedSnapshots.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-[#C4A7FF]/65">
                    Nenhum projeto de código salvo no momento.
                  </div>
                ) : (
                  reversedSnapshots.map((snap) => {
                    const isActiveSnap = activeSnapshot?.id === snap.id;
                    const snapFiles = getEffectiveFiles(snap);
                    return (
                      <div
                        key={snap.id}
                        className={`px-3 py-2.5 transition-colors ${
                          isActiveSnap ? 'bg-[#171030]/90' : 'hover:bg-[#130D28]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectMessageId(snap.messageId)}
                            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] rounded"
                          >
                            <p
                              className={`text-xs font-medium truncate ${
                                isActiveSnap ? 'text-[#F5A8D5]' : 'text-[#F5F0FF]'
                              }`}
                            >
                              {snap.title}
                            </p>
                            <p className="mt-0.5 font-mono-tabular text-[11px] text-[#C4A7FF]/65 truncate">
                              {snapFiles.length}{' '}
                              {snapFiles.length === 1 ? 'arq' : 'arqs'}
                              {snap.timestamp
                                ? ` · ${formatSnapshotTime(snap.timestamp)}`
                                : ''}
                            </p>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDownloadProjectZip(snap)}
                              title="Baixar projeto completo (.zip)"
                              aria-label={`Baixar projeto ${snap.title} em ZIP`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#C4A7FF]/80 transition-colors hover:bg-[#8B5CF6]/25 hover:text-white"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSnapshot(snap)}
                              title="Excluir este projeto"
                              aria-label={`Excluir projeto ${snap.title}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#C4A7FF]/75 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 space-y-1 pl-2 border-l border-[#C4A7FF]/14">
                          {snapFiles.map((file, fileIdx) => {
                            const isCurrentFile =
                              isActiveSnap && fileIdx === safeFileIndex;
                            return (
                              <div
                                key={file.id}
                                className={`flex items-center justify-between gap-1 rounded px-1.5 py-1 text-[11px] ${
                                  isCurrentFile
                                    ? 'bg-[#8B5CF6]/25 text-white'
                                    : 'text-[#C4A7FF]/80 hover:bg-[#1B1336]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectMessageId(snap.messageId);
                                    setSelectedFileIndex(fileIdx);
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                >
                                  <FileCode2
                                    className="h-3 w-3 shrink-0 text-[#F5A8D5]/80"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{file.filename}</span>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadFile(file)}
                                    title={`Baixar ${file.filename}`}
                                    aria-label={`Baixar ${file.filename}`}
                                    className="inline-flex h-5 w-5 items-center justify-center rounded text-[#C4A7FF]/70 hover:text-white"
                                  >
                                    <Download className="h-2.5 w-2.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteFile(snap, file.id)}
                                    title={`Excluir ${file.filename}`}
                                    aria-label={`Excluir ${file.filename}`}
                                    className="inline-flex h-5 w-5 items-center justify-center rounded text-[#C4A7FF]/70 hover:text-rose-200"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Área de trabalho com papel de parede quando não há código aberto */}
          {!activeSnapshot ? (
            <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#0B0718]">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(196,167,255,0.24),transparent_48%),radial-gradient(circle_at_82%_26%,rgba(245,168,213,0.22),transparent_44%),linear-gradient(180deg,#1B1138_0%,#110B26_55%,#090612_100%)]"
              />
              {!failedWallpapers[activeWallpaper.id] && (
                <img
                  key={activeWallpaper.id}
                  src={activeWallpaper.src}
                  alt={activeWallpaper.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedWallpapers((prev) => ({
                      ...prev,
                      [activeWallpaper.id]: true,
                    }))
                  }
                  className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#080512]/94 via-[#0B0718]/44 to-[#090614]/42"
              />

              {/* Faixa superior da área de trabalho: relógio e seletor de papel de parede */}
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
                <div>
                  <p className="font-mono-tabular text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F0FF] drop-shadow-[0_2px_10px_rgba(8,5,18,0.65)]">
                    {formattedClockTime}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#E5DAFF]/85 capitalize drop-shadow-[0_1px_6px_rgba(8,5,18,0.7)]">
                    {formattedClockDate}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Escolher papel de parede do monitor"
                  className="flex items-center gap-1 rounded-lg border border-[#C4A7FF]/22 bg-[#0F0920]/75 p-1 backdrop-blur-md"
                >
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center px-1.5 text-[#F5A8D5]/90"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                  </span>
                  {MONITOR_WALLPAPERS.map((wp) => {
                    const isSelected = wp.id === activeWallpaper.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => handleSelectWallpaper(wp.id)}
                        aria-pressed={isSelected}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                          isSelected
                            ? 'bg-[#8B5CF6] text-white'
                            : 'text-[#E5DAFF]/80 hover:bg-[#1E153B]/80 hover:text-white'
                        }`}
                      >
                        {wp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Faixa inferior limpa sobre o scrim medido */}
              <div className="relative z-10 px-5 pb-6 pt-8 sm:px-6">
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#F5F0FF] [text-wrap:balance]">
                  {snapshots.length > 0
                    ? 'Nenhum código aberto no momento'
                    : 'O monitor da Mina está pronto'}
                </h3>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[#E5DAFF]/90">
                  {snapshots.length > 0
                    ? 'Você pode reabrir, baixar em ZIP ou apagar projetos anteriores pelo botão Arquivos acima, ou pedir um novo código para a Mina.'
                    : 'Quando você pedir para a Mina escrever um código, ela mostra tudo aqui sem ler as linhas em voz alta. Se for HTML, CSS ou JavaScript, o resultado aparece renderizado ao vivo.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  {snapshots.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectMessageId(snapshots[snapshots.length - 1].messageId)
                      }
                      className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
                    >
                      Reabrir último código
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void onRequestCodeSample(
                        'Mina, escreve um cartão interativo bonito com botão animado usando HTML, CSS e JavaScript para eu ver no seu monitor.'
                      )
                    }
                    className={`rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                      snapshots.length > 0
                        ? 'border border-[#C4A7FF]/28 bg-[#140D2A]/82 text-[#F5F0FF] backdrop-blur-md hover:border-[#F5A8D5]/55'
                        : 'bg-[#8B5CF6] text-white hover:bg-[#7C3AED]'
                    }`}
                  >
                    Pedir exemplo HTML, CSS e JS
                  </button>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="rounded-lg border border-[#C4A7FF]/28 bg-[#140D2A]/82 px-4 py-2 text-xs font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 backdrop-blur-md transition-colors hover:border-[#F5A8D5]/55 hover:bg-[#1B1336]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
                  >
                    Abrir conversa
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#090612]">
              {/* Barra de abas de arquivos, modos de tela e ações */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#C4A7FF]/12 bg-[#120C24] px-3 py-2">
                <div className="mina-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                  {effectiveFiles.map((file, index) => {
                    const isActive = index === safeFileIndex;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setSelectedFileIndex(index)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                          isActive
                            ? 'bg-[#8B5CF6]/28 text-[#F5F0FF] border border-[#F5A8D5]/40'
                            : 'text-[#C4A7FF]/75 hover:bg-[#1E153B] hover:text-white border border-transparent'
                        }`}
                      >
                        <span>{file.filename}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeSnapshot.isWebRenderable && (
                    <div
                      role="group"
                      aria-label="Modo de visualização do monitor"
                      className="flex items-center gap-0.5 rounded-lg border border-[#C4A7FF]/18 bg-[#18102F] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('split')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          effectiveViewMode === 'split'
                            ? 'bg-[#8B5CF6] text-white'
                            : 'text-[#C4A7FF]/80 hover:text-white'
                        }`}
                      >
                        <SplitSquareVertical className="h-3 w-3" aria-hidden="true" />
                        <span>Dividido</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          effectiveViewMode === 'preview'
                            ? 'bg-[#8B5CF6] text-white'
                            : 'text-[#C4A7FF]/80 hover:text-white'
                        }`}
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('code')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          effectiveViewMode === 'code'
                            ? 'bg-[#8B5CF6] text-white'
                            : 'text-[#C4A7FF]/80 hover:text-white'
                        }`}
                      >
                        <Code2 className="h-3 w-3" aria-hidden="true" />
                        <span>Código</span>
                      </button>
                    </div>
                  )}

                  {activeFile && (
                    <>
                      {isActiveFileEdited && (
                        <button
                          type="button"
                          onClick={handleResetEdits}
                          title="Restaurar código original da Mina"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/20 bg-[#18102F] px-2 py-1.5 text-[11px] font-medium text-[#F5A8D5] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Restaurar</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        title="Copiar código do arquivo atual"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/20 bg-[#18102F] px-2 py-1.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                      >
                        {copiedFileId === activeFile.id ? (
                          <Check className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {copiedFileId === activeFile.id ? 'Copiado' : 'Copiar'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadFile(activeFile)}
                        title="Baixar apenas este arquivo"
                        aria-label="Baixar arquivo"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/20 bg-[#18102F] px-2 py-1.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span className="hidden sm:inline">Arquivo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadProjectZip(activeSnapshot)}
                        title="Baixar todo o projeto em arquivo ZIP"
                        aria-label="Baixar projeto completo em ZIP"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/20 bg-[#18102F] px-2 py-1.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                      >
                        <Archive className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
                        <span>ZIP</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(activeSnapshot)}
                        title="Excluir este projeto de código"
                        aria-label="Excluir projeto de código atual"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/25 bg-[#18102F] px-2 py-1.5 text-[11px] font-medium text-rose-200 whitespace-nowrap shrink-0 hover:border-rose-400/60 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span className="hidden sm:inline">Excluir</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Área útil da tela do monitor (Preview + Código) */}
              <div
                className={`min-h-0 flex-1 grid overflow-hidden ${
                  effectiveViewMode === 'split'
                    ? isExpanded
                      ? 'grid-cols-1 lg:grid-cols-2'
                      : 'grid-rows-[minmax(190px,1fr)_minmax(170px,1fr)]'
                    : 'grid-cols-1'
                }`}
              >
                {/* Renderização ao vivo HTML / CSS / JavaScript isolada em sandbox */}
                {activeSnapshot.isWebRenderable &&
                  (effectiveViewMode === 'split' || effectiveViewMode === 'preview') && (
                    <div
                      className={`flex min-h-0 flex-col overflow-hidden ${
                        effectiveViewMode === 'split'
                          ? isExpanded
                            ? 'border-b lg:border-b-0 lg:border-r border-[#C4A7FF]/14'
                            : 'border-b border-[#C4A7FF]/14'
                          : ''
                      }`}
                    >
                      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#C4A7FF]/10 bg-[#100B20] px-3 py-1.5 text-[11px] text-[#C4A7FF]/75">
                        <span className="truncate">
                          Visualização ao vivo · HTML / CSS / JS
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {(consoleLogs.length > 0 || showConsole) && (
                            <button
                              type="button"
                              onClick={() => setShowConsole((v) => !v)}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition-colors ${
                                errorCount > 0
                                  ? 'text-rose-300 hover:bg-rose-500/15'
                                  : 'text-[#C4A7FF] hover:text-white'
                              }`}
                            >
                              <Terminal className="h-3 w-3" aria-hidden="true" />
                              <span className="font-mono-tabular">
                                Console ({consoleLogs.length})
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleRefreshPreview}
                            title="Recarregar renderização"
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#C4A7FF] hover:text-white"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Recarregar</span>
                          </button>
                        </div>
                      </div>

                      <div className="relative min-h-0 flex-1 bg-white">
                        {previewDocument ? (
                          <iframe
                            ref={iframeRef}
                            key={`${activeSnapshot.id}-${previewNonce}`}
                            title="Preview ao vivo do código da Mina"
                            srcDoc={previewDocument}
                            sandbox="allow-scripts"
                            referrerPolicy="no-referrer"
                            className="h-full w-full border-0 bg-white"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-[#0B0718] px-4 text-xs text-[#C4A7FF]/75">
                            Preparando visualização do código...
                          </div>
                        )}
                      </div>

                      {showConsole && consoleLogs.length > 0 && (
                        <div className="mina-scroll shrink-0 max-h-[110px] overflow-y-auto border-t border-[#C4A7FF]/14 bg-[#0B0716] px-3 py-2 font-mono-tabular text-[11px]">
                          {consoleLogs.map((entry) => (
                            <div
                              key={entry.id}
                              className={`py-0.5 break-words ${
                                entry.level === 'error'
                                  ? 'text-rose-300'
                                  : entry.level === 'warn'
                                    ? 'text-amber-300'
                                    : 'text-[#E5DAFF]/90'
                              }`}
                            >
                              {entry.message}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                {/* Editor com destaque de sintaxe real + preview de cores */}
                {(effectiveViewMode === 'split' || effectiveViewMode === 'code') &&
                  activeFile && (
                    <div className="flex min-h-0 flex-col overflow-hidden bg-[#090612]">
                      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#C4A7FF]/10 bg-[#100B20] px-3 py-1.5 text-[11px] text-[#C4A7FF]/75">
                        <span className="truncate">
                          {getLanguageDisplayName(activeFile.language)} ·{' '}
                          <span className="font-mono-tabular">
                            {activeFile.lineCount}{' '}
                            {activeFile.lineCount === 1 ? 'linha' : 'linhas'}
                          </span>
                        </span>

                        <div className="flex items-center gap-3 text-[11px] shrink-0">
                          <span className="hidden sm:inline text-[#F472B6]">
                            Tags
                          </span>
                          <span className="hidden sm:inline text-[#34D399]">
                            Classes
                          </span>
                          <span className="hidden sm:inline text-[#38BDF8]">
                            IDs
                          </span>
                          <span className="text-[#C4A7FF]/60">
                            Editável ao vivo
                          </span>
                        </div>
                      </div>

                      {fileDetectedColors.length > 0 && (
                        <div className="mina-scroll shrink-0 flex items-center gap-1.5 overflow-x-auto border-b border-[#C4A7FF]/10 bg-[#0C0818] px-3 py-1.5">
                          <span className="text-[11px] text-[#C4A7FF]/65 whitespace-nowrap shrink-0">
                            Cores:
                          </span>
                          {fileDetectedColors.map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => void handleCopyColor(color)}
                              title={`Copiar cor ${color}`}
                              className="inline-flex items-center gap-1.5 rounded border border-[#C4A7FF]/16 bg-[#140E29] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#E5DAFF] whitespace-nowrap shrink-0 transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
                            >
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 rounded-[2px] border border-white/30 shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <span>
                                {copiedColor === color ? 'Copiado' : color}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Container único rolável mantendo gutter, código colorido e textarea 100% alinhados */}
                      <div className="mina-scroll relative flex min-h-0 flex-1 overflow-auto bg-[#090612]">
                        <div className="flex min-h-full min-w-full items-stretch">
                          {/* Coluna de números de linha + amostras de cor da linha */}
                          <div
                            aria-hidden="true"
                            className="select-none sticky left-0 z-10 shrink-0 border-r border-[#C4A7FF]/10 bg-[#0C0818] px-2 py-3 font-mono-tabular text-xs leading-6 text-[#C4A7FF]/45"
                          >
                            {highlightedLines.map((line, idx) => (
                              <div
                                key={idx}
                                className="flex h-6 items-center justify-end gap-1.5"
                              >
                                {line.colors.length > 0 && (
                                  <span className="flex items-center gap-0.5">
                                    {line.colors.slice(0, 2).map((c, cIdx) => (
                                      <span
                                        key={`${idx}-${cIdx}`}
                                        className="inline-block h-2.5 w-2.5 rounded-[2px] border border-white/30"
                                        style={{ backgroundColor: c }}
                                      />
                                    ))}
                                  </span>
                                )}
                                <span className="min-w-[1.5rem] text-right">
                                  {idx + 1}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Camada de texto colorido + textarea transparente sincronizado */}
                          <div className="relative min-h-full min-w-0 flex-1">
                            <pre
                              aria-hidden="true"
                              className="pointer-events-none m-0 min-h-full px-3.5 py-3 font-mono-tabular text-xs leading-6 whitespace-pre [tab-size:2]"
                            >
                              {highlightedLines.map((line, lineIdx) => (
                                <div key={lineIdx} className="min-h-[24px]">
                                  {line.tokens.map((tok, tokIdx) => (
                                    <span
                                      key={tokIdx}
                                      className={tok.className}
                                      style={tok.style}
                                    >
                                      {tok.text}
                                    </span>
                                  ))}
                                </div>
                              ))}
                            </pre>

                            <textarea
                              ref={textareaRef}
                              aria-label={`Código do arquivo ${activeFile.filename}`}
                              spellCheck={false}
                              wrap="off"
                              value={activeFile.code}
                              onChange={(e) => {
                                onChangeFileCode(activeFile.id, e.target.value);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Tab') {
                                  e.preventDefault();
                                  const el = e.currentTarget;
                                  const start = el.selectionStart;
                                  const end = el.selectionEnd;
                                  const next =
                                    activeFile.code.slice(0, start) +
                                    '  ' +
                                    activeFile.code.slice(end);
                                  onChangeFileCode(activeFile.id, next);
                                  window.requestAnimationFrame(() => {
                                    if (textareaRef.current) {
                                      textareaRef.current.selectionStart =
                                        start + 2;
                                      textareaRef.current.selectionEnd =
                                        start + 2;
                                    }
                                  });
                                }
                              }}
                              className="absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent px-3.5 py-3 font-mono-tabular text-xs leading-6 whitespace-pre [tab-size:2] text-transparent caret-[#F5A8D5] selection:bg-[#8B5CF6]/40 selection:text-transparent focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Base discreta evocando o suporte do monitor na mesa da Mina */}
      <div
        aria-hidden="true"
        className="hidden sm:flex shrink-0 flex-col items-center pt-0.5"
      >
        <div className="h-2.5 w-16 border-x border-[#C4A7FF]/22 bg-[#140D2A]/85" />
        <div className="h-1.5 w-40 rounded-b-lg border border-[#C4A7FF]/22 bg-[#191134]/90 shadow-[0_6px_18px_rgba(6,4,14,0.65)]" />
      </div>
    </section>
  );
}
