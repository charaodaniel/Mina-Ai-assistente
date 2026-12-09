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
    expression?: ExpressionId,
    overrideVoiceName?: VoiceName
  ) => Promise<void>;
  stopSpeaking: () => void;
}

const VOICE_PITCH_HINTS: Record<VoiceName, number> = {
  Leda: 1.15,
  Laomedeia: 1.18,
  Aoede: 1.12,
  Despina: 1.1,
  Achernar: 1.13,
  Autonoe: 1.16,
  Vindemiatrix: 1.09,
  Sulafat: 1.08,
  Zephyr: 1.14,
  Kore: 1.04,
  Puck: 1.12,
};

function pickPtBrYouthfulVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  const ptVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('pt')
  );
  if (ptVoices.length === 0) return null;

  const preferredFemale = ptVoices.find((v) =>
    /francisca|thalita|maria|luciana|raquel|vitória|vitoria|camila|fernanda|helena|female|natural/i.test(
      v.name
    )
  );
  return preferredFemale ?? ptVoices[0] ?? null;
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
    lower.includes('falha') ||
    lower.includes('suporta síntese')
  );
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

  const playBrowserSpeechFallback = useCallback(
    (text: string, targetVoice: VoiceName): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return false;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'pt-BR';
        const picked = pickPtBrYouthfulVoice();
        if (picked) {
          utterance.voice = picked;
        }
        utterance.pitch = VOICE_PITCH_HINTS[targetVoice] ?? 1.12;
        utterance.rate = 1.04;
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
        return true;
      } catch {
        return false;
      }
    },
    [onSpeakingChange, stopAudioMeter]
  );

  const speakMessage = useCallback(
    async (
      messageId: string,
      text: string,
      expression?: ExpressionId,
      overrideVoiceName?: VoiceName
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const targetVoice = overrideVoiceName ?? voiceName;

      stopSpeaking();

      const controller = new AbortController();
      abortRef.current = controller;
      setSpeakingMessageId(messageId);
      setIsSynthesizing(true);

      try {
        const cacheKey = `${targetVoice}:${expression ?? 'normal'}:${trimmed}`;
        let dataUrl = audioCacheRef.current.get(cacheKey);

        if (!dataUrl) {
          const provider = getClientProvider(providerId);
          if (!provider.synthesizeSpeech) {
            throw new Error('O provedor selecionado não suporta síntese de voz.');
          }

          const result = await provider.synthesizeSpeech(
            trimmed,
            expression,
            targetVoice,
            controller.signal
          );
          dataUrl = `data:${result.mimeType};base64,${result.audioBase64}`;
          if (audioCacheRef.current.size > 20) {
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

        const message =
          err instanceof Error
            ? err.message
            : 'Falha ao reproduzir a voz da Mina.';

        if (
          shouldFallbackToBrowserSpeech(message) &&
          playBrowserSpeechFallback(trimmed, targetVoice)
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
      onError,
      onSpeakingChange,
      playBrowserSpeechFallback,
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
