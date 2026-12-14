import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronUp,
  Maximize2,
  MessageSquare,
  Minus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { EXPRESSIONS_CATALOG } from '../core/expressionsManager';
import { BubbleRenderer } from '../dialogue/BubbleRenderer';
import { TypingIndicator } from '../dialogue/TypingIndicator';
import type {
  ChatMessage,
  InteractionState,
  PersonalityConciseness,
  SpontaneousReaction,
} from '../types/mina';

interface FloatingDialogueOverlayProps {
  mode: 'bubble' | 'drawer';
  messages: ChatMessage[];
  interactionState: InteractionState;
  streamingMessageId: string | null;
  spontaneousReaction?: SpontaneousReaction | null;
  errorMessage: string | null;
  voiceOutputError: string | null;
  infoNotice?: string | null;
  speakingMessageId: string | null;
  isSynthesizingVoice: boolean;
  isPlayingVoice: boolean;
  isMinimized?: boolean;
  onToggleMinimize?: () => void;
  onOpenChat: () => void;
  onCollapseChat?: () => void;
  onSendSuggestion: (text: string) => Promise<void>;
  onRetry: () => Promise<void>;
  onClearConversation: () => void;
  onDismissError: () => void;
  onDismissSpontaneousReaction?: () => void;
  onReplayVoiceMessage: (message: ChatMessage) => Promise<void>;
  onOpenCodeMonitor?: (messageId: string) => void;
  onOpenPhoneBridgeSettings?: () => void;
  responseConciseness?: PersonalityConciseness;
  onChangeConciseness?: (mode: PersonalityConciseness) => void;
}

const SUGGESTION_PROMPTS = [
  'Oii Mina! No que você está trabalhando aí no seu quarto hoje?',
  'Vamos trocar ideias sobre um projeto sem deixar o dia monótono?',
  'Me diz com sinceridade: o que você acha do visual que está usando agora?',
];

export function FloatingDialogueOverlay({
  mode,
  messages,
  interactionState,
  streamingMessageId,
  spontaneousReaction = null,
  errorMessage,
  voiceOutputError,
  infoNotice,
  speakingMessageId,
  isSynthesizingVoice,
  isPlayingVoice,
  isMinimized = false,
  onToggleMinimize,
  onOpenChat,
  onCollapseChat,
  onSendSuggestion,
  onRetry,
  onClearConversation,
  onDismissError,
  onDismissSpontaneousReaction,
  onReplayVoiceMessage,
  onOpenCodeMonitor,
  onOpenPhoneBridgeSettings,
  responseConciseness = 'natural',
  onChangeConciseness,
}: FloatingDialogueOverlayProps) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeError = errorMessage || voiceOutputError;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || isMinimized) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, interactionState, mode, isMinimized]);

  if (mode === 'bubble') {
    const recentMessages = messages.slice(-3);
    const latestMessage = messages[messages.length - 1];
    const minimizedPreview =
      interactionState === 'thinking' && !streamingMessageId
        ? 'Mina está pensando...'
        : latestMessage
          ? `${latestMessage.role === 'assistant' ? 'Mina' : 'Você'}: ${latestMessage.content.replace(/\s+/g, ' ').trim()}`
          : 'Diálogo minimizado';

    return (
      <div
        data-mina-ui="true"
        className="mt-auto mb-0.5 flex max-h-full min-h-0 w-full max-w-[420px] flex-col gap-1.5 sm:gap-2 self-center lg:self-start"
      >
        {activeError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2.5 rounded-2xl border border-rose-400/40 bg-rose-950/78 px-3.5 py-2.5 text-xs text-rose-100 backdrop-blur-xl"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300"
                aria-hidden="true"
              />
              <span className="break-words">{activeError}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {errorMessage && (
                <button
                  type="button"
                  onClick={() => void onRetry()}
                  className="inline-flex items-center gap-1 rounded border border-rose-300/30 px-2 py-0.5 text-[11px] hover:bg-rose-500/25"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Repetir</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Fechar aviso"
                className="rounded p-0.5 text-rose-200 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {!activeError && infoNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#C4A7FF]/30 bg-[#1B1238]/85 px-3 py-1.5 text-[11px] text-[#E5DAFF] backdrop-blur-xl"
          >
            <span className="truncate">{infoNotice}</span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Fechar aviso de provedor"
              className="rounded p-0.5 text-[#C4A7FF] hover:text-white shrink-0"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {spontaneousReaction && (
          <div
            key={spontaneousReaction.id}
            role="status"
            aria-live="polite"
            className="mina-entrance flex items-start justify-between gap-2.5 rounded-2xl border border-[#F5A8D5]/45 bg-[#1B1136]/90 px-3.5 py-2.5 text-xs sm:text-[13px] text-[#F5F0FF] backdrop-blur-xl shadow-[0_10px_30px_rgba(245,168,213,0.16)]"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#F5A8D5]">
                <span>Mina</span>
                <span aria-hidden="true">·</span>
                <span>
                  {EXPRESSIONS_CATALOG[spontaneousReaction.expression]?.label ??
                    'Espontânea'}
                </span>
              </div>
              <p className="leading-relaxed text-[#F5F0FF]">
                {spontaneousReaction.text}
              </p>
            </div>
            {onDismissSpontaneousReaction && (
              <button
                type="button"
                onClick={onDismissSpontaneousReaction}
                aria-label="Fechar reação espontânea"
                className="rounded p-0.5 text-[#C4A7FF]/80 hover:text-white shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {isMinimized ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C4A7FF]/28 bg-[#140D2A]/74 px-3 py-2 backdrop-blur-xl shadow-[0_10px_28px_rgba(8,5,18,0.5)]">
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Restaurar diálogo na tela inicial"
              className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-[#E5DAFF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] rounded-lg"
            >
              <MessageSquare
                className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                aria-hidden="true"
              />
              <span className="truncate font-medium">{minimizedPreview}</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {onToggleMinimize && (
                <button
                  type="button"
                  onClick={onToggleMinimize}
                  aria-label="Mostrar diálogo"
                  className="inline-flex items-center gap-1 rounded-md border border-[#C4A7FF]/22 bg-[#231942]/75 px-2 py-1 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                >
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  <span>Mostrar</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenChat}
                aria-label="Expandir conversa completa"
                className="inline-flex items-center gap-1 rounded-md border border-[#C4A7FF]/22 bg-[#231942]/75 px-2 py-1 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                <span>Expandir</span>
              </button>
            </div>
          </div>
        ) : (
          /* Balões de conversa de ambos os lados visíveis no ambiente principal */
          <div className="w-full rounded-2xl border border-[#C4A7FF]/28 bg-[#140D2A]/70 p-3 backdrop-blur-xl shadow-[0_12px_36px_rgba(8,5,18,0.55)]">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#C4A7FF]/12 pb-1.5 text-[11px] text-[#C4A7FF]/80">
              <div className="flex items-center gap-1.5 min-w-0">
                <MessageSquare
                  className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                  aria-hidden="true"
                />
                <span className="font-semibold text-[#F5F0FF] truncate">
                  Diálogo em tempo real
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onToggleMinimize && (
                  <button
                    type="button"
                    onClick={onToggleMinimize}
                    aria-label="Minimizar diálogo"
                    title="Minimizar diálogo para liberar espaço"
                    className="inline-flex items-center gap-1 rounded-md border border-[#C4A7FF]/22 bg-[#231942]/75 px-2 py-0.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                  >
                    <Minus className="h-3 w-3" aria-hidden="true" />
                    <span>Minimizar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="inline-flex items-center gap-1 rounded-md border border-[#C4A7FF]/22 bg-[#231942]/75 px-2 py-0.5 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 hover:border-[#F5A8D5]/45 hover:text-white"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  <span>Expandir</span>
                </button>
              </div>
            </div>

            <div
              ref={scrollRef}
              className="mina-scroll min-h-0 max-h-[min(156px,26dvh)] sm:max-h-[210px] space-y-2.5 overflow-y-auto pr-1"
            >
              {recentMessages.map((msg) => (
                <BubbleRenderer
                  key={msg.id}
                  message={msg}
                  compact
                  isStreaming={msg.id === streamingMessageId}
                  isVoiceTarget={speakingMessageId === msg.id}
                  isSynthesizingVoice={isSynthesizingVoice}
                  isPlayingVoice={isPlayingVoice}
                  onReplayVoice={onReplayVoiceMessage}
                  onOpenCodeMonitor={onOpenCodeMonitor}
                  onOpenPhoneBridgeSettings={onOpenPhoneBridgeSettings}
                />
              ))}

              {interactionState === 'thinking' && !streamingMessageId && (
                <TypingIndicator compact />
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      data-mina-ui="true"
      aria-label="Conversa com a Mina"
      className="flex h-full min-h-0 w-full lg:max-w-[420px] xl:max-w-[460px] flex-col overflow-hidden rounded-2xl border border-[#C4A7FF]/28 bg-[#130C28]/80 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.65)]"
    >
      {/* Cabeçalho do diálogo flutuante */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#C4A7FF]/16 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-[#F5F0FF] truncate">
            Conversa com a Mina
          </h2>
          <p className="text-[11px] text-[#C4A7FF]/75 truncate">
            Daily Mode · {messages.length}{' '}
            {messages.length === 1 ? 'mensagem' : 'mensagens'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!confirmingClear ? (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              disabled={interactionState === 'thinking'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4A7FF]/20 bg-[#1B1336]/75 px-2.5 py-1.5 text-xs font-medium text-[#C4A7FF] hover:border-rose-400/40 hover:text-white disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpar</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-950/50 px-2 py-1 text-xs text-white">
              <span>Limpar?</span>
              <button
                type="button"
                onClick={() => {
                  onClearConversation();
                  setConfirmingClear(false);
                }}
                aria-label="Confirmar limpeza"
                className="rounded bg-rose-500 px-1.5 py-0.5 text-[11px] font-medium hover:bg-rose-400"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                aria-label="Cancelar"
                className="rounded p-0.5 text-[#C4A7FF] hover:text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}

          {onCollapseChat && (
            <button
              type="button"
              onClick={onCollapseChat}
              aria-label="Recolher conversa"
              title="Recolher conversa"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#C4A7FF]/20 bg-[#1B1336]/75 text-[#C4A7FF] hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {onChangeConciseness && (
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#C4A7FF]/12 bg-[#0F0922]/55 px-4 py-1.5">
          <span className="text-[11px] text-[#C4A7FF]/80 whitespace-nowrap">
            Jeito da resposta
          </span>
          <div
            role="group"
            aria-label="Jeito da resposta da Mina"
            className="flex items-center gap-0.5 rounded-lg border border-[#C4A7FF]/18 bg-[#160E2E]/85 p-0.5"
          >
            {(
              [
                { id: 'short', label: 'Simples' },
                { id: 'natural', label: 'Natural' },
                { id: 'detailed', label: 'Detalhado' },
              ] as const
            ).map((opt) => {
              const selected = responseConciseness === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeConciseness(opt.id)}
                  aria-pressed={selected}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                    selected
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mensagens */}
      <div
        ref={scrollRef}
        className="mina-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3.5 sm:px-4 sm:py-4"
      >
        {messages.map((msg) => (
          <BubbleRenderer
            key={msg.id}
            message={msg}
            isStreaming={msg.id === streamingMessageId}
            isVoiceTarget={speakingMessageId === msg.id}
            isSynthesizingVoice={isSynthesizingVoice}
            isPlayingVoice={isPlayingVoice}
            onReplayVoice={onReplayVoiceMessage}
            onOpenCodeMonitor={onOpenCodeMonitor}
            onOpenPhoneBridgeSettings={onOpenPhoneBridgeSettings}
          />
        ))}

        {interactionState === 'thinking' && !streamingMessageId && (
          <TypingIndicator />
        )}

        {messages.length <= 1 && interactionState === 'idle' && (
          <div className="space-y-2 pt-1">
            <p className="px-1 text-[11px] text-[#C4A7FF]/70">
              Sugestões rápidas
            </p>
            {SUGGESTION_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void onSendSuggestion(prompt)}
                className="w-full rounded-xl border border-[#C4A7FF]/18 bg-[#191134]/75 px-3 py-2 text-left text-xs text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/40 hover:bg-[#8B5CF6]/22"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Aviso de alternância automática de provedor na gaveta */}
      {!activeError && infoNotice && (
        <div
          role="status"
          className="shrink-0 mx-3.5 mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#C4A7FF]/30 bg-[#1B1238]/85 px-3 py-1.5 text-[11px] text-[#E5DAFF]"
        >
          <span className="truncate">{infoNotice}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Fechar aviso de provedor"
            className="rounded p-0.5 text-[#C4A7FF] hover:text-white shrink-0"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Erro dentro da gaveta de conversa */}
      {activeError && (
        <div
          role="alert"
          className="shrink-0 mx-3.5 mb-3 flex items-start justify-between gap-2 rounded-xl border border-rose-400/35 bg-rose-950/65 px-3 py-2 text-xs text-rose-100"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300"
              aria-hidden="true"
            />
            <span className="break-words">{activeError}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {errorMessage && (
              <button
                type="button"
                onClick={() => void onRetry()}
                className="inline-flex items-center gap-1 rounded border border-rose-300/30 px-2 py-0.5 text-[11px] hover:bg-rose-500/25"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Repetir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Fechar erro"
              className="rounded p-0.5 text-rose-200 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
