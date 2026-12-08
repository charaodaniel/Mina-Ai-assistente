import { useMemo, useState } from 'react';
import {
  Download,
  FolderClock,
  MessageSquare,
  MessageSquarePlus,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, SavedConversationSession } from '../types/mina';

interface HistoryViewProps {
  messages: ChatMessage[];
  savedSessions: SavedConversationSession[];
  persistenceEnabled: boolean;
  onGoToChat: () => void;
  onClearConversation: () => void;
  onStartNewConversation: () => void;
  onResumeSession: (session: SavedConversationSession) => void;
  onDeleteSession: (id: string) => void;
  onClearAllSessions: () => void;
}

function formatFullTimestamp(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function HistoryView({
  messages,
  savedSessions,
  persistenceEnabled,
  onGoToChat,
  onClearConversation,
  onStartNewConversation,
  onResumeSession,
  onDeleteSession,
  onClearAllSessions,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredMessages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [messages, query]);

  const handleExportTxt = () => {
    const lines = messages.map((msg) => {
      const sender = msg.role === 'user' ? 'Você' : 'Mina';
      return `[${formatFullTimestamp(msg.timestamp)}] ${sender}: ${msg.content}`;
    });
    const blob = new Blob([lines.join('\n\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mina-conversa-daily.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#C4A7FF]/12 pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
            Histórico e sessões
          </h2>
          <p className="mt-1 text-sm text-[#C4A7FF]/75">
            {persistenceEnabled
              ? 'Registros locais do Daily Mode salvos automaticamente neste navegador.'
              : 'Persistência local pausada: apenas a sessão aberta permanece ativa.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onStartNewConversation();
              onGoToChat();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 hover:bg-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            <span>Nova conversa</span>
          </button>

          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/18 bg-[#16102D]/80 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 hover:bg-[#8B5CF6]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A7FF]"
          >
            <Download className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
            <span>Exportar</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/18 bg-[#16102D]/80 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#C4A7FF] whitespace-nowrap shrink-0 hover:border-rose-400/35 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A7FF]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Limpar atual</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClearConversation();
                setConfirmClear(false);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-500/85 px-3.5 py-2 text-xs sm:text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-rose-500"
            >
              Confirmar limpeza
            </button>
          )}
        </div>
      </div>

      {/* Sessões anteriores salvas */}
      {savedSessions.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderClock
                className="h-4 w-4 text-[#F5A8D5]"
                aria-hidden="true"
              />
              <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
                Conversas salvas ({savedSessions.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={onClearAllSessions}
              className="text-xs text-[#C4A7FF]/70 hover:text-rose-200 whitespace-nowrap"
            >
              Limpar arquivo de sessões
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {savedSessions.map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs sm:text-sm font-medium text-[#F5F0FF]">
                    {session.title}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-[#C4A7FF]/65">
                    <span>{session.messages.length} msgs</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {formatFullTimestamp(session.updatedAt)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onResumeSession(session);
                      onGoToChat();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#C4A7FF]/22 bg-[#8B5CF6]/22 px-2.5 py-1.5 text-xs font-medium text-[#F5F0FF] whitespace-nowrap hover:bg-[#8B5CF6]/35"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Retomar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    aria-label={`Excluir sessão ${session.title}`}
                    className="rounded-xl p-1.5 text-[#C4A7FF]/65 hover:bg-rose-950/35 hover:text-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filtro de busca */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C4A7FF]/55"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar mensagens na conversa atual..."
          aria-label="Buscar mensagens na conversa atual"
          className="w-full rounded-xl border border-[#C4A7FF]/16 bg-[#120D24]/85 py-2.5 pl-10 pr-4 text-sm text-[#F5F0FF] placeholder:text-[#C4A7FF]/45 focus:border-[#C4A7FF]/50 focus:outline-none"
        />
      </div>

      {/* Lista do histórico */}
      <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 divide-y divide-[#C4A7FF]/10">
        {filteredMessages.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[#C4A7FF]/75">
              Nenhuma mensagem corresponde à sua busca.
            </p>
            <button
              type="button"
              onClick={onGoToChat}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span>Voltar para a conversa</span>
            </button>
          </div>
        ) : (
          filteredMessages.map((msg) => (
            <article key={msg.id} className="px-5 py-4">
              <div className="flex items-center justify-between gap-4 text-xs text-[#C4A7FF]/65">
                <span className="font-semibold text-[#E5DAFF]">
                  {msg.role === 'user' ? 'Você' : 'Mina'}
                </span>
                <span className="font-mono-tabular">
                  {formatFullTimestamp(msg.timestamp)}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[#F5F0FF]/92 whitespace-pre-wrap break-words">
                {msg.content}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
