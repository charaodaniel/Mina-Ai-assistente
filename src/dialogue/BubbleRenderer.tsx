import { Loader2, Square, Volume2 } from 'lucide-react';
import { EXPRESSIONS_CATALOG } from '../core/expressionsManager';
import type { ChatMessage } from '../types/mina';

interface BubbleRendererProps {
  message: ChatMessage;
  isStreaming: boolean;
  isVoiceTarget: boolean;
  isSynthesizingVoice: boolean;
  isPlayingVoice: boolean;
  compact?: boolean;
  onReplayVoice: (message: ChatMessage) => Promise<void>;
}

function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function BubbleRenderer({
  message,
  isStreaming,
  isVoiceTarget,
  isSynthesizingVoice,
  isPlayingVoice,
  compact = false,
  onReplayVoice,
}: BubbleRendererProps) {
  const isUser = message.role === 'user';
  const exprLabel =
    !isUser && message.expressionHint
      ? EXPRESSIONS_CATALOG[message.expressionHint]?.label
      : undefined;

  return (
    <div
      className={`mina-bubble-in flex flex-col ${
        isUser ? 'items-end' : 'items-start'
      }`}
    >
      <div className="mb-1 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-[#C4A7FF]/75">
        <span className="font-semibold text-[#F5F0FF]">
          {isUser ? 'Você' : 'Mina'}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-tabular">{formatTime(message.timestamp)}</span>
        {exprLabel && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#F5A8D5]">{exprLabel}</span>
          </>
        )}
        {!isUser && !isStreaming && (
          <button
            type="button"
            onClick={() => void onReplayVoice(message)}
            aria-label="Ouvir mensagem da Mina"
            className="ml-0.5 rounded p-0.5 text-[#C4A7FF] transition-colors hover:bg-[#8B5CF6]/25 hover:text-white"
          >
            {isVoiceTarget && isSynthesizingVoice ? (
              <Loader2
                className="h-3 w-3 animate-spin text-[#F5A8D5]"
                aria-hidden="true"
              />
            ) : isVoiceTarget && isPlayingVoice ? (
              <Square
                className="h-3 w-3 fill-current text-[#F5A8D5]"
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <div
        className={`mina-scroll max-w-[92%] overflow-y-auto rounded-2xl leading-relaxed whitespace-pre-wrap break-words backdrop-blur-xl ${
          compact
            ? 'max-h-[120px] px-3 py-2 text-xs sm:text-[13px]'
            : 'max-h-[260px] px-3.5 py-2.5 text-sm'
        } ${
          isUser
            ? 'rounded-tr-sm border border-[#8B5CF6]/45 bg-[#8B5CF6]/30 text-[#F5F0FF] shadow-[0_6px_20px_rgba(88,45,175,0.22)]'
            : 'rounded-tl-sm border border-[#C4A7FF]/24 bg-[#191134]/86 text-[#F5F0FF] shadow-[0_6px_22px_rgba(12,8,26,0.35)]'
        }`}
      >
        {message.content}
        {isStreaming && (
          <span
            aria-hidden="true"
            className="ml-1 inline-block h-3.5 w-1.5 align-middle rounded-xs bg-[#F5A8D5] animate-pulse"
          />
        )}
      </div>
    </div>
  );
}
