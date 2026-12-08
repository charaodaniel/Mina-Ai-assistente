import { useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Ear,
  Loader2,
  Mic,
  PhoneCall,
  PhoneOff,
  Square,
} from 'lucide-react';
import type { WakeWordStatus } from '../core/useWakeWord';
import type { HandsFreePhase, VoiceStatus } from '../core/voiceInput';
import type { HudMenuItem } from './HolographicHud';

interface BottomComposerBarProps {
  voiceStatus: VoiceStatus;
  handsFreeActive: boolean;
  handsFreePhase: HandsFreePhase;
  elapsedSeconds: number;
  audioLevel: number;
  isMicSupported: boolean;
  isBusy: boolean;
  wakeWordStatus?: WakeWordStatus;
  onToggleWakeWord?: () => void;
  quickMenuItems?: HudMenuItem[];
  onSendMessage: (text: string) => Promise<void>;
  onCancelGeneration: () => void;
  onListeningChange: (isListening: boolean) => void;
  onToggleMic: () => void;
  onCancelMic: () => void;
  onStopAndSendMic: () => void;
  onToggleHandsFree: () => void;
  onStopHandsFree: () => void;
  draft: string;
  onDraftChange: (value: string) => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getHandsFreeLabel(phase: HandsFreePhase): string {
  switch (phase) {
    case 'hearing_speech':
      return 'Ouvindo você… pode pausar quando terminar';
    case 'pause_detected':
    case 'transcribing':
      return 'Pausa detectada — entendendo sua fala…';
    case 'waiting_mina':
      return 'Mina está respondendo… aguarde para falar';
    case 'waiting_speech':
    default:
      return 'Conversa contínua ativa — pode falar naturalmente';
  }
}

export function BottomComposerBar({
  voiceStatus,
  handsFreeActive,
  handsFreePhase,
  elapsedSeconds,
  audioLevel,
  isMicSupported,
  isBusy,
  wakeWordStatus = 'off',
  onToggleWakeWord,
  quickMenuItems = [],
  onSendMessage,
  onCancelGeneration,
  onListeningChange,
  onToggleMic,
  onCancelMic,
  onStopAndSendMic,
  onToggleHandsFree,
  onStopHandsFree,
  draft,
  onDraftChange,
}: BottomComposerBarProps) {
  const [focused, setFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isRecording = voiceStatus === 'recording';
  const isTranscribing = voiceStatus === 'transcribing';
  const inputDisabled = isBusy || isRecording || isTranscribing;

  const handleSubmit = async () => {
    if (isBusy) {
      onCancelGeneration();
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) {
      if (!inputDisabled) {
        await onSendMessage('');
      }
      return;
    }
    if (inputDisabled) return;
    onDraftChange('');
    onListeningChange(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSendMessage(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isBusy) {
        void handleSubmit();
      }
    }
  };

  const handleTextChange = (value: string) => {
    onDraftChange(value);
    onListeningChange(value.trim().length > 0);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        104
      )}px`;
    }
  };

  const showHandsFreeBanner = handsFreeActive;
  const showManualVoiceBanner = !handsFreeActive && (isRecording || isTranscribing);

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-2">
      {showHandsFreeBanner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs sm:text-sm backdrop-blur-xl transition-colors ${
            handsFreePhase === 'hearing_speech'
              ? 'border-emerald-400/50 bg-[#121F2B]/90 shadow-[0_0_24px_rgba(52,211,153,0.18)]'
              : 'border-[#F5A8D5]/42 bg-[#181033]/90 shadow-[0_0_24px_rgba(245,168,213,0.2)]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {handsFreePhase === 'transcribing' ||
            handsFreePhase === 'pause_detected' ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-[#F5A8D5]"
                aria-hidden="true"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-5 items-center gap-0.5 shrink-0"
              >
                {[0.45, 0.85, 1, 0.7, 0.4].map((weight, idx) => {
                  const activeBoost =
                    handsFreePhase === 'waiting_mina' ? 0.15 : audioLevel;
                  const h = Math.max(
                    4,
                    Math.round(4 + activeBoost * 16 * weight)
                  );
                  return (
                    <span
                      key={idx}
                      className={`w-1 rounded-full transition-all duration-75 ${
                        handsFreePhase === 'hearing_speech'
                          ? 'bg-emerald-300'
                          : handsFreePhase === 'waiting_mina'
                            ? 'bg-[#C4A7FF]/60'
                            : 'bg-[#F5A8D5]'
                      }`}
                      style={{ height: `${h}px` }}
                    />
                  );
                })}
              </div>
            )}

            <span className="truncate font-medium text-[#F5F0FF]">
              {getHandsFreeLabel(handsFreePhase)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRecording && handsFreePhase === 'hearing_speech' && (
              <button
                type="button"
                onClick={onStopAndSendMic}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-100 whitespace-nowrap hover:bg-emerald-500/32"
              >
                <span>Enviar agora</span>
              </button>
            )}
            <button
              type="button"
              onClick={onStopHandsFree}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 whitespace-nowrap hover:bg-rose-500/35"
            >
              <PhoneOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Encerrar</span>
            </button>
          </div>
        </div>
      )}

      {showManualVoiceBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5A8D5]/40 bg-[#181033]/90 px-3.5 py-2 text-xs sm:text-sm backdrop-blur-xl shadow-[0_0_24px_rgba(245,168,213,0.2)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {isTranscribing ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-[#F5A8D5]"
                aria-hidden="true"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-5 items-center gap-0.5 shrink-0"
              >
                {[0.45, 0.85, 1, 0.7, 0.4].map((weight, idx) => {
                  const h = Math.max(4, Math.round(4 + audioLevel * 16 * weight));
                  return (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[#F5A8D5] transition-all duration-75"
                      style={{ height: `${h}px` }}
                    />
                  );
                })}
              </div>
            )}
            <span className="truncate font-medium text-[#F5F0FF]">
              {isTranscribing
                ? 'Ouvindo e transcrevendo sua fala...'
                : 'Mina está ouvindo você...'}
            </span>
            {isRecording && (
              <span className="font-mono-tabular text-xs text-[#C4A7FF] shrink-0">
                {formatDuration(elapsedSeconds)}
              </span>
            )}
          </div>

          {isRecording && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCancelMic}
                className="rounded-lg border border-[#C4A7FF]/25 px-2.5 py-1 text-xs font-medium text-[#C4A7FF] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onStopAndSendMic}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5A8D5]/45 bg-[#F5A8D5]/25 px-3 py-1 text-xs font-medium text-[#F5F0FF] hover:bg-[#F5A8D5]/38"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Concluir</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div
        className={`flex items-end gap-2 rounded-2xl border px-2.5 py-1.5 sm:px-3 sm:py-2 backdrop-blur-xl transition-colors shadow-[0_10px_35px_rgba(8,5,18,0.65)] ${
          focused
            ? 'border-[#C4A7FF]/55 bg-[#191136]/86'
            : 'border-[#C4A7FF]/28 bg-[#160E2E]/78'
        }`}
      >
        {isMicSupported && (
          <>
            <button
              type="button"
              onClick={onToggleHandsFree}
              aria-pressed={handsFreeActive}
              title={
                handsFreeActive
                  ? 'Encerrar conversa contínua por voz'
                  : 'Conversa contínua (detecta pausas automaticamente)'
              }
              aria-label={
                handsFreeActive
                  ? 'Encerrar conversa contínua por voz'
                  : 'Iniciar conversa contínua por voz'
              }
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                handsFreeActive
                  ? 'border-emerald-400/55 bg-emerald-500/25 text-emerald-100 shadow-[0_0_16px_rgba(52,211,153,0.22)]'
                  : 'border-[#C4A7FF]/22 bg-[#231942]/80 text-[#E5DAFF] hover:border-[#F5A8D5]/45 hover:text-white'
              }`}
            >
              {handsFreeActive ? (
                <PhoneOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <PhoneCall className="h-4 w-4 shrink-0 text-[#F5A8D5]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {handsFreeActive ? 'Em chamada' : 'Conversar'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMic}
              disabled={handsFreeActive || isBusy || isTranscribing}
              title={
                isRecording
                  ? 'Concluir gravação'
                  : 'Gravar mensagem rápida pelo microfone'
              }
              aria-label={
                isRecording
                  ? 'Concluir gravação de voz'
                  : 'Gravar mensagem rápida pelo microfone'
              }
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] disabled:opacity-45 ${
                isRecording && !handsFreeActive
                  ? 'border-[#F5A8D5]/60 bg-[#F5A8D5]/28 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/22 bg-[#231942]/80 text-[#E5DAFF] hover:border-[#F5A8D5]/45 hover:text-white'
              }`}
            >
              {isRecording && !handsFreeActive ? (
                <Square
                  className="h-4 w-4 fill-current text-[#F5A8D5]"
                  aria-hidden="true"
                />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {onToggleWakeWord && wakeWordStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={onToggleWakeWord}
                aria-pressed={
                  wakeWordStatus === 'listening' || wakeWordStatus === 'paused'
                }
                title={
                  wakeWordStatus === 'listening'
                    ? 'Ouvindo em espera: diga "Oi, Mina, você está aí?" (clique para pausar)'
                    : wakeWordStatus === 'needs_permission'
                      ? 'Autorizar microfone para ouvir "Oi, Mina, você está aí?"'
                      : wakeWordStatus === 'paused'
                        ? 'Chamada "Oi, Mina" pausada enquanto conversa (clique para desligar)'
                        : 'Ativar resposta automática ao dizer "Oi, Mina, você está aí?"'
                }
                aria-label={
                  wakeWordStatus === 'listening'
                    ? 'Pausar escuta de Oi Mina'
                    : 'Ativar escuta de Oi Mina'
                }
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                  wakeWordStatus === 'listening'
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF] shadow-[0_0_16px_rgba(245,168,213,0.2)]'
                    : wakeWordStatus === 'paused'
                      ? 'border-[#C4A7FF]/35 bg-[#8B5CF6]/18 text-[#E5DAFF]'
                      : 'border-[#C4A7FF]/22 bg-[#231942]/80 text-[#C4A7FF] hover:border-[#F5A8D5]/45 hover:text-white'
                }`}
              >
                <Ear
                  className={`h-4 w-4 shrink-0 ${
                    wakeWordStatus === 'listening'
                      ? 'text-[#F5A8D5]'
                      : 'text-current'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">
                  {wakeWordStatus === 'needs_permission'
                    ? 'Ativar "Oi, Mina"'
                    : 'Oi, Mina'}
                </span>
              </button>
            )}
          </>
        )}

        {quickMenuItems.length > 0 && (
          <div
            aria-label="Atalhos rápidos do menu"
            className="hidden sm:flex items-center gap-1 shrink-0 border-l border-[#C4A7FF]/18 pl-2"
          >
            {quickMenuItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={item.active ? 'page' : undefined}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                    item.active
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/30 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/18 bg-[#231942]/70 text-[#C4A7FF] hover:border-[#F5A8D5]/40 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={draft}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (!draft.trim() && !isRecording) onListeningChange(false);
          }}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            handsFreeActive
              ? 'Conversa contínua ativa — fale naturalmente com a Mina...'
              : 'Digite sua mensagem aqui...'
          }
          aria-label="Digite sua mensagem para a Mina"
          disabled={inputDisabled}
          className="mina-scroll min-w-0 max-h-[104px] min-h-[26px] flex-1 resize-none bg-transparent py-1.5 text-sm sm:text-[15px] text-[#F5F0FF] placeholder:text-[#C4A7FF]/55 focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={isTranscribing || isRecording}
          title={isBusy ? 'Interromper geração da resposta' : 'Enviar mensagem'}
          aria-label={isBusy ? 'Interromper geração' : 'Enviar mensagem'}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#F5F0FF] transition-transform duration-150 hover:brightness-110 active:scale-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
            isBusy
              ? 'border border-rose-400/50 bg-rose-500/35 shadow-[0_0_16px_rgba(244,63,94,0.3)]'
              : 'bg-gradient-to-br from-[#8B5CF6] to-[#A855F7] shadow-[0_0_18px_rgba(139,92,246,0.45)]'
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isBusy ? (
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
