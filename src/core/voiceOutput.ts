import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultLipSyncEngine,
  type LipSyncMouthState,
} from '../lip-sync/LipSyncEngine';
import type { AIProviderId, ExpressionId, VoiceName } from '../types/mina';
import { getClientProvider } from './aiProviderClient';

export interface UseVoiceOutputOptions {
  providerId: AIProviderId;
  voiceName: VoiceName;
  voiceVolume: number;
  onSpeakingChange?: (isSpeaking: boolean) => void;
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
    expression?: ExpressionId
  ) => Promise<void>;
  stopSpeaking: () => void;
}

export function useVoiceOutput({
  providerId,
  voiceName,
  voiceVolume,
  onSpeakingChange,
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
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const analyserRafRef = useRef<number | null>(null);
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
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setSpeechAmplitude(0);
    setMouthState('closed');
  }, []);

  const stopSpeaking = useCallback(() => {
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

    setIsSynthesizing(false);
    setIsPlaying(false);
    setSpeakingMessageId(null);
    onSpeakingChange?.(false);
  }, [onSpeakingChange, stopAudioMeter]);

  useEffect(() => {
    return () => {
      stopSpeaking();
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

  const speakMessage = useCallback(
    async (messageId: string, text: string, expression?: ExpressionId) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      stopSpeaking();

      const controller = new AbortController();
      abortRef.current = controller;
      setSpeakingMessageId(messageId);
      setIsSynthesizing(true);

      try {
        const cacheKey = `${voiceName}:${expression ?? 'normal'}:${trimmed}`;
        let dataUrl = audioCacheRef.current.get(cacheKey);

        if (!dataUrl) {
          const provider = getClientProvider(providerId);
          if (!provider.synthesizeSpeech) {
            throw new Error('O provedor selecionado não suporta síntese de voz.');
          }

          const result = await provider.synthesizeSpeech(
            trimmed,
            expression,
            voiceName,
            controller.signal
          );
          dataUrl = `data:${result.mimeType};base64,${result.audioBase64}`;
          if (audioCacheRef.current.size > 16) {
            const oldestKey = audioCacheRef.current.keys().next().value;
            if (oldestKey) {
              audioCacheRef.current.delete(oldestKey);
            }
          }
          audioCacheRef.current.set(cacheKey, dataUrl);
        }

        if (controller.signal.aborted) {
          return;
        }

        setIsSynthesizing(false);

        const audio = new Audio(dataUrl);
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
        if (controller.signal.aborted) {
          return;
        }
        stopAudioMeter();
        setIsSynthesizing(false);
        setIsPlaying(false);
        setSpeakingMessageId(null);
        onSpeakingChange?.(false);

        const message =
          err instanceof Error
            ? err.message
            : 'Falha ao reproduzir a voz da Mina.';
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
      onError,
      onSpeakingChange,
      providerId,
      startLipSyncMeter,
      stopAudioMeter,
      stopSpeaking,
      voiceName,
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
