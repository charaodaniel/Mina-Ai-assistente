import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultLipSyncEngine,
  type LipSyncMouthState,
} from '../lip-sync/LipSyncEngine';
import type {
  AIProviderId,
  ExpressionId,
  VoiceName,
  VoiceProviderId,
  VoiceProviderPreference,
} from '../types/mina';
import { getClientProvider } from './aiProviderClient';
import { synthesizeSpeechLocally } from './localVoiceEngine';
import { recordUsageEvent } from './usageTracker';
import { getVoicePitchHint, inferVoiceProvider } from './voiceCatalog';

export interface UseVoiceOutputOptions {
  providerId: AIProviderId;
  voiceProvider: VoiceProviderPreference;
  autoFallbackEnabled: boolean;
  localVoiceFallbackEnabled: boolean;
  avoidBrowserNarrator: boolean;
  voiceName: VoiceName;
  voiceVolume: number;
  onSpeakingChange?: (isSpeaking: boolean) => void;
  onProviderNotice?: (notice: string) => void;
  onError?: (message: string) => void;
}

export interface UseVoiceOutputResult {
  speakingMessageId: string | null;
  isSynthesizing: boolean;
  isPlaying: boolean;
  speechAmplitude: number;
  mouthState: LipSyncMouthState;
  speakMessage: (
    messageId: string,
    text: string,
    expression?: ExpressionId,
    overrideVoiceName?: VoiceName,
    overrideProviderId?: VoiceProviderId
  ) => Promise<void>;
  stopSpeaking: () => void;
}

function pickPtBrYouthfulVoice(
  avoidGoogleNarrator: boolean
): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  const ptVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('pt')
  );
  if (ptVoices.length === 0) return null;

  const candidates = avoidGoogleNarrator
    ? ptVoices.filter(
        (v) => !/google\s+portugu|espeak/i.test(v.name)
      )
    : ptVoices;

  if (candidates.length === 0) {
    return null;
  }

  const preferredFemale = candidates.find((v) =>
    /francisca|thalita|maria|luciana|raquel|vitória|vitoria|camila|fernanda|helena|female|natural/i.test(
      v.name
    )
  );
  return preferredFemale ?? candidates[0] ?? null;
}

function shouldFallbackToBrowserSpeech(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('limite') ||
    lower.includes('quota') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('indispon') ||
    lower.includes('não está configurada') ||
    lower.includes('não está configurado') ||
    lower.includes('não possui síntese') ||
    lower.includes('nenhum provedor') ||
    lower.includes('inválida') ||
    lower.includes('falha') ||
    lower.includes('suporta síntese')
  );
}

export function useVoiceOutput({
  providerId,
  voiceProvider,
  autoFallbackEnabled,
  localVoiceFallbackEnabled,
  avoidBrowserNarrator,
  voiceName,
  voiceVolume,
  onSpeakingChange,
  onProviderNotice,
  onError,
}: UseVoiceOutputOptions): UseVoiceOutputResult {
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speechAmplitude, setSpeechAmplitude] = useState(0);
  const [mouthState, setMouthState] = useState<LipSyncMouthState>('closed');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const analyserRafRef = useRef<number | null>(null);
  const fallbackPulseRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const volumeRef = useRef(voiceVolume);

  volumeRef.current = Math.max(0, Math.min(1, voiceVolume));

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volumeRef.current;
    }
  }, [voiceVolume]);

  const stopAudioMeter = useCallback(() => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (fallbackPulseRef.current !== null) {
      window.clearInterval(fallbackPulseRef.current);
      fallbackPulseRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setSpeechAmplitude(0);
    setMouthState('closed');
  }, []);

  const stopSpeaking = useCallback(() => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;

    stopAudioMeter();

    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignorar se navegador bloquear cancelamento
      }
    }

    setIsSynthesizing(false);
    setIsPlaying(false);
    setSpeakingMessageId(null);
    onSpeakingChange?.(false);
  }, [onSpeakingChange, stopAudioMeter]);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopSpeaking();
      for (const value of cache.values()) {
        if (value.startsWith('blob:')) {
          URL.revokeObjectURL(value);
        }
      }
      cache.clear();
    };
  }, [stopSpeaking]);

  const startLipSyncMeter = useCallback((audio: HTMLAudioElement) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!audioRef.current || audioRef.current.paused || audioRef.current.ended) {
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const scaled = Math.min(1, rms * 3.8);
        const snap = defaultLipSyncEngine.analyze(scaled);
        setSpeechAmplitude(snap.amplitude);
        setMouthState(snap.mouthState);
        analyserRafRef.current = window.requestAnimationFrame(tick);
      };
      analyserRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Caso AudioContext não esteja disponível, mantém reprodução normal
    }
  }, []);

  const playBrowserSpeechFallback = useCallback(
    (
      text: string,
      targetVoice: VoiceName,
      allowDeviceFallback = false,
      expression?: ExpressionId
    ): boolean => {
      if (
        (avoidBrowserNarrator && !allowDeviceFallback) ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return false;
      }

      const picked = pickPtBrYouthfulVoice(
        allowDeviceFallback ? false : avoidBrowserNarrator
      );
      if (!picked) {
        return false;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'pt-BR';
        utterance.voice = picked;
        let pitchOffset = 0;
        let rateVal = 1.04;
        switch (expression) {
          case 'excited':
          case 'surprised':
            pitchOffset = 0.08;
            rateVal = 1.12;
            break;
          case 'happy':
          case 'smiling':
            pitchOffset = 0.04;
            rateVal = 1.07;
            break;
          case 'curious':
            pitchOffset = 0.05;
            rateVal = 1.04;
            break;
          case 'shy':
          case 'affectionate':
            pitchOffset = -0.02;
            rateVal = 0.97;
            break;
          case 'sad':
          case 'sleepy':
            pitchOffset = -0.06;
            rateVal = 0.92;
            break;
          case 'angry':
            pitchOffset = 0.02;
            rateVal = 1.08;
            break;
          default:
            break;
        }
        utterance.pitch = Math.max(
          0.7,
          Math.min(1.5, getVoicePitchHint(targetVoice) + pitchOffset)
        );
        utterance.rate = rateVal;
        utterance.volume = volumeRef.current;

        let step = 0;
        const finish = () => {
          stopAudioMeter();
          setIsPlaying(false);
          setSpeakingMessageId(null);
          onSpeakingChange?.(false);
        };

        utterance.onstart = () => {
          setIsSynthesizing(false);
          setIsPlaying(true);
          onSpeakingChange?.(true);
          fallbackPulseRef.current = window.setInterval(() => {
            step += 1;
            const amp = 0.28 + Math.abs(Math.sin(step * 0.85)) * 0.52;
            const snap = defaultLipSyncEngine.analyze(amp);
            setSpeechAmplitude(snap.amplitude);
            setMouthState(snap.mouthState);
          }, 95);
        };

        utterance.onend = finish;
        utterance.onerror = finish;

        setIsSynthesizing(false);
        setIsPlaying(true);
        onSpeakingChange?.(true);
        window.speechSynthesis.speak(utterance);
        recordUsageEvent({
          category: 'voice',
          provider: 'browser',
          providerLabel: 'Narrador do navegador',
          model: picked.name,
          apiRequests: 0,
          detail: `Voz ${targetVoice}`,
        });
        return true;
      } catch {
        return false;
      }
    },
    [avoidBrowserNarrator, onSpeakingChange, stopAudioMeter]
  );

  const cacheAudioUrl = useCallback((key: string, url: string) => {
    const cache = audioCacheRef.current;
    if (cache.size > 20) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) {
        const oldestVal = cache.get(oldestKey);
        if (oldestVal?.startsWith('blob:')) {
          URL.revokeObjectURL(oldestVal);
        }
        cache.delete(oldestKey);
      }
    }
    cache.set(key, url);
  }, []);

  const speakMessage = useCallback(
    async (
      messageId: string,
      text: string,
      expression?: ExpressionId,
      overrideVoiceName?: VoiceName,
      overrideProviderId?: VoiceProviderId
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const targetVoice = overrideVoiceName ?? voiceName;
      const targetTtsProvider: VoiceProviderId =
        overrideProviderId ??
        (voiceProvider !== 'auto'
          ? voiceProvider
          : inferVoiceProvider(targetVoice));

      stopSpeaking();
      const reqId = requestIdRef.current;

      const controller = new AbortController();
      abortRef.current = controller;
      setSpeakingMessageId(messageId);
      setIsSynthesizing(true);

      const synthesizeCloudUrl = async (
        cloudProviderId: AIProviderId,
        allowCloudFallback: boolean
      ): Promise<string> => {
        const provider = getClientProvider(cloudProviderId);
        if (!provider.synthesizeSpeech) {
          throw new Error('O provedor selecionado não suporta síntese de voz.');
        }

        const result = await provider.synthesizeSpeech(
          trimmed,
          expression,
          targetVoice,
          {
            ttsProviderId: cloudProviderId,
            autoFallback: allowCloudFallback,
            signal: controller.signal,
          }
        );
        if (result.fallbackNotice) {
          onProviderNotice?.(result.fallbackNotice);
        }
        const usedProvider = result.provider ?? cloudProviderId;
        const usedProviderLabel =
          result.providerLabel ?? getClientProvider(usedProvider).label;
        const estPrompt = Math.max(1, Math.ceil(trimmed.length / 4));
        recordUsageEvent({
          category: 'voice',
          provider: usedProvider,
          providerLabel: usedProviderLabel,
          model: result.model,
          apiRequests: 1,
          usage: result.usage ?? {
            promptTokens: estPrompt,
            completionTokens: 0,
            totalTokens: estPrompt,
            estimated: true,
          },
          detail: `Voz ${targetVoice}`,
        });
        return `data:${result.mimeType};base64,${result.audioBase64}`;
      };

      const synthesizeLocalUrl = async (): Promise<string> => {
        const { objectUrl } = await synthesizeSpeechLocally(trimmed, {
          voiceName: targetVoice,
          expression,
          signal: controller.signal,
          onStatus: (status) => {
            if (!controller.signal.aborted && reqId === requestIdRef.current) {
              onProviderNotice?.(status);
            }
          },
        });
        recordUsageEvent({
          category: 'voice',
          provider: 'local',
          providerLabel: 'Voz Neural Local',
          model: 'supertonic-tts-2-onnx',
          apiRequests: 0,
          detail: `Voz ${targetVoice}`,
        });
        return objectUrl;
      };

      try {
        const cacheKey = `${targetTtsProvider}:${targetVoice}:${expression ?? 'normal'}:${trimmed}`;
        let audioUrl = audioCacheRef.current.get(cacheKey);

        if (!audioUrl) {
          if (targetTtsProvider === 'local') {
            try {
              audioUrl = await synthesizeLocalUrl();
            } catch (localErr) {
              if (controller.signal.aborted || reqId !== requestIdRef.current) {
                throw localErr;
              }
              if (playBrowserSpeechFallback(trimmed, targetVoice, true, expression)) {
                onProviderNotice?.(
                  'Voz neural local indisponível — usando voz local do dispositivo (0 req).'
                );
                return;
              }
              throw localErr;
            }
          } else {
            try {
              audioUrl = await synthesizeCloudUrl(
                targetTtsProvider,
                autoFallbackEnabled
              );
            } catch (cloudErr) {
              if (controller.signal.aborted || reqId !== requestIdRef.current) {
                throw cloudErr;
              }
              if (localVoiceFallbackEnabled) {
                onProviderNotice?.(
                  'Voz em nuvem indisponível — usando voz neural local (0 req).'
                );
                audioUrl = await synthesizeLocalUrl();
              } else {
                throw cloudErr;
              }
            }
          }

          if (controller.signal.aborted || reqId !== requestIdRef.current) {
            if (audioUrl.startsWith('blob:')) {
              URL.revokeObjectURL(audioUrl);
            }
            return;
          }

          cacheAudioUrl(cacheKey, audioUrl);
        }

        if (controller.signal.aborted || reqId !== requestIdRef.current) {
          return;
        }

        setIsSynthesizing(false);

        const audio = new Audio(audioUrl);
        audio.volume = volumeRef.current;
        audioRef.current = audio;

        audio.onended = () => {
          if (audioRef.current === audio) {
            stopAudioMeter();
            audioRef.current = null;
            setIsPlaying(false);
            setSpeakingMessageId(null);
            onSpeakingChange?.(false);
          }
        };

        audio.onerror = () => {
          if (audioRef.current === audio) {
            stopAudioMeter();
            audioRef.current = null;
            setIsPlaying(false);
            setSpeakingMessageId(null);
            onSpeakingChange?.(false);
            onError?.('Não foi possível reproduzir o áudio da resposta.');
          }
        };

        setIsPlaying(true);
        onSpeakingChange?.(true);
        startLipSyncMeter(audio);
        await audio.play();
      } catch (err) {
        if (controller.signal.aborted || reqId !== requestIdRef.current) {
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Falha ao reproduzir a voz da Mina.';

        if (
          shouldFallbackToBrowserSpeech(message) &&
          playBrowserSpeechFallback(trimmed, targetVoice, false, expression)
        ) {
          return;
        }

        stopAudioMeter();
        setIsSynthesizing(false);
        setIsPlaying(false);
        setSpeakingMessageId(null);
        onSpeakingChange?.(false);

        if (message.toLowerCase().includes('play()')) {
          onError?.(
            'Clique no ícone de alto-falante da mensagem para ouvir a voz da Mina.'
          );
        } else {
          onError?.(message);
        }
      }
    },
    [
      autoFallbackEnabled,
      cacheAudioUrl,
      localVoiceFallbackEnabled,
      onError,
      onProviderNotice,
      onSpeakingChange,
      playBrowserSpeechFallback,
      providerId,
      startLipSyncMeter,
      stopAudioMeter,
      stopSpeaking,
      voiceName,
      voiceProvider,
    ]
  );

  return {
    speakingMessageId,
    isSynthesizing,
    isPlaying,
    speechAmplitude,
    mouthState,
    speakMessage,
    stopSpeaking,
  };
}
