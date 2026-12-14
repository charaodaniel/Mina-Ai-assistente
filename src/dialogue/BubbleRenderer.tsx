import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Monitor,
  Music2,
  RotateCw,
  Search,
  Settings,
  Smartphone,
  Square,
  Volume2,
} from 'lucide-react';
import { extractCodeSnapshotsFromMessages } from '../core/codeWorkspace';
import {
  executeDeviceCommand,
  isSafeExternalUrl,
} from '../core/deviceBridge';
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
  onOpenCodeMonitor?: (messageId: string) => void;
  onOpenPhoneBridgeSettings?: () => void;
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
  onOpenCodeMonitor,
  onOpenPhoneBridgeSettings,
}: BubbleRendererProps) {
  const [retriggerStatus, setRetriggerStatus] = useState<string | null>(null);
  const isUser = message.role === 'user';
  const exprLabel =
    !isUser && message.expressionHint
      ? EXPRESSIONS_CATALOG[message.expressionHint]?.label
      : undefined;

  const codeSnapshot = !isUser
    ? extractCodeSnapshotsFromMessages(
        [message],
        isStreaming ? message.id : null
      )[0]
    : undefined;

  const displayBody = codeSnapshot
    ? codeSnapshot.summaryText ||
      (isStreaming
        ? 'Escrevendo o código no meu monitor...'
        : 'Coloquei o código no meu monitor para você ver.')
    : message.content;

  const groundingSources =
    !isUser && Array.isArray(message.groundingSources)
      ? message.groundingSources
      : [];

  const deviceAction = !isUser ? message.deviceAction : undefined;
  const safePrimaryUrl =
    deviceAction?.primaryUrl && isSafeExternalUrl(deviceAction.primaryUrl)
      ? deviceAction.primaryUrl
      : undefined;
  const safeFallbackUrl =
    deviceAction?.fallbackUrl && isSafeExternalUrl(deviceAction.fallbackUrl)
      ? deviceAction.fallbackUrl
      : undefined;

  const handleRetriggerDeviceAction = async () => {
    if (!deviceAction) return;
    const res = await executeDeviceCommand(deviceAction.command, undefined, {
      forceLaunch: true,
    });
    setRetriggerStatus(
      res.status === 'webhook_sent'
        ? 'Enviado novamente'
        : res.status === 'launched'
          ? 'Acionado'
          : res.subtitle
    );
  };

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
            ? 'max-h-[144px] px-3 py-2 text-xs sm:text-[13px]'
            : 'max-h-[290px] px-3.5 py-2.5 text-sm'
        } ${
          isUser
            ? 'rounded-tr-sm border border-[#8B5CF6]/45 bg-[#8B5CF6]/30 text-[#F5F0FF] shadow-[0_6px_20px_rgba(88,45,175,0.22)]'
            : 'rounded-tl-sm border border-[#C4A7FF]/24 bg-[#191134]/86 text-[#F5F0FF] shadow-[0_6px_22px_rgba(12,8,26,0.35)]'
        }`}
      >
        <div>
          {displayBody}
          {isStreaming && (
            <span
              aria-hidden="true"
              className="ml-1 inline-block h-3.5 w-1.5 align-middle rounded-xs bg-[#F5A8D5] animate-pulse"
            />
          )}
        </div>

        {deviceAction && (
          <div className="mt-2.5 border-t border-[#C4A7FF]/16 pt-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 font-semibold text-[#F5F0FF]">
                {deviceAction.command.action === 'system_volume' ? (
                  <Volume2
                    className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                ) : deviceAction.command.action === 'open_media' ? (
                  <Music2
                    className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                ) : (
                  <Smartphone
                    className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{deviceAction.title}</span>
              </div>
              {deviceAction.status === 'webhook_sent' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300 whitespace-nowrap shrink-0">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Enviado</span>
                </span>
              )}
            </div>

            <p className="mt-1 text-[11px] leading-snug text-[#C4A7FF]/80">
              {retriggerStatus ?? deviceAction.subtitle}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {safePrimaryUrl && (
                <a
                  href={safePrimaryUrl}
                  target={
                    safePrimaryUrl.startsWith('http') ? '_blank' : undefined
                  }
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#F5A8D5]/45 bg-[#8B5CF6]/30 px-2.5 py-1 text-[11px] font-medium text-[#F5F0FF] whitespace-nowrap transition-colors hover:bg-[#8B5CF6]/48"
                >
                  <span>{deviceAction.primaryLabel || 'Abrir aplicativo'}</span>
                  <ExternalLink
                    className="h-3 w-3 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                </a>
              )}

              {safeFallbackUrl && (
                <a
                  href={safeFallbackUrl}
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#C4A7FF]/25 bg-[#120B26]/80 px-2.5 py-1 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
                >
                  <span>{deviceAction.fallbackLabel || 'Abrir direto'}</span>
                </a>
              )}

              {deviceAction.status === 'webhook_sent' && !safePrimaryUrl && (
                <button
                  type="button"
                  onClick={() => void handleRetriggerDeviceAction()}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#C4A7FF]/25 bg-[#120B26]/80 px-2.5 py-1 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
                >
                  <RotateCw className="h-3 w-3" aria-hidden="true" />
                  <span>Executar de novo</span>
                </button>
              )}

              {deviceAction.status === 'needs_bridge' &&
                onOpenPhoneBridgeSettings && (
                  <button
                    type="button"
                    onClick={onOpenPhoneBridgeSettings}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#F5A8D5]/45 bg-[#8B5CF6]/28 px-2.5 py-1 text-[11px] font-medium text-[#F5F0FF] whitespace-nowrap transition-colors hover:bg-[#8B5CF6]/45"
                  >
                    <Settings className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
                    <span>Configurar ponte do celular</span>
                  </button>
                )}
            </div>
          </div>
        )}

        {groundingSources.length > 0 && (
          <div className="mt-2 border-t border-[#C4A7FF]/14 pt-2">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-[#C4A7FF]/80">
              <Search className="h-2.5 w-2.5 text-[#F5A8D5]" aria-hidden="true" />
              <span>Buscado no Google</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {groundingSources.slice(0, compact ? 3 : 5).map((source) => (
                <a
                  key={source.uri}
                  href={source.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-[190px] items-center gap-1 rounded-md border border-[#C4A7FF]/22 bg-[#120B26]/82 px-2 py-0.5 text-[11px] text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
                  title={source.title}
                >
                  <span className="truncate">{source.title}</span>
                  <ExternalLink
                    className="h-2.5 w-2.5 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        {codeSnapshot && onOpenCodeMonitor && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#C4A7FF]/16 pt-2 text-[11px]">
            <span className="min-w-0 truncate text-[#C4A7FF]/85">
              {codeSnapshot.files.map((f) => f.filename).join(' · ')}
            </span>
            <button
              type="button"
              onClick={() => onOpenCodeMonitor(message.id)}
              className="inline-flex items-center gap-1 rounded-md border border-[#F5A8D5]/38 bg-[#8B5CF6]/25 px-2 py-1 text-[11px] font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 transition-colors hover:bg-[#8B5CF6]/42"
            >
              <Monitor className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
              <span>{isStreaming ? 'Acompanhar' : 'Ver no monitor'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
