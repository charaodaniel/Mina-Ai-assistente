import { useCallback, useEffect, useRef, useState } from 'react';
import type { AIProviderId, SttMode } from '../types/mina';
import { getClientProvider } from './aiProviderClient';
import { transcribeAudioLocally } from './localVoiceEngine';

export type VoiceStatus = 'idle' | 'recording' | 'transcribing';

export type HandsFreePhase =
  | 'off'
  | 'waiting_speech'
  | 'hearing_speech'
  | 'pause_detected'
  | 'transcribing'
  | 'waiting_mina';

export interface TranscriptReadyMeta {
  fromHandsFree?: boolean;
}

export interface UseVoiceInputOptions {
  providerId: AIProviderId;
  sttMode?: SttMode;
  autoFallbackEnabled?: boolean;
  isAssistantBusy?: boolean;
  onListeningChange?: (isListening: boolean) => void;
  onSttStatus?: (status: string | null) => void;
  onTranscriptReady: (
    text: string,
    meta?: TranscriptReadyMeta
  ) => void | Promise<void>;
  onError: (message: string) => void;
}

export interface UseVoiceInputResult {
  voiceStatus: VoiceStatus;
  handsFreeActive: boolean;
  handsFreePhase: HandsFreePhase;
  elapsedSeconds: number;
  audioLevel: number;
  isSupported: boolean;
  startListening: () => Promise<void>;
  stopAndTranscribe: () => void;
  cancelListening: () => void;
  toggleHandsFree: () => Promise<void>;
  stopHandsFree: () => void;
}

const PAUSE_SILENCE_MS = 1350;
const SILENT_CYCLE_MS = 12000;
const MAX_UTTERANCE_MS = 45000;
const ECHO_COOLDOWN_MS = 420;

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Falha ao ler o áudio capturado.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () =>
      reject(new Error('Erro ao processar o arquivo de áudio.'));
    reader.readAsDataURL(blob);
  });
}

function mapMicErrorToPortuguese(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permissão de microfone negada. Autorize o acesso ao microfone no navegador para falar com a Mina.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Nenhum microfone foi encontrado neste dispositivo.';
  }
  if (name === 'NotReadableError') {
    return 'O microfone está ocupado por outro aplicativo no momento.';
  }
  return err instanceof Error
    ? err.message
    : 'Não foi possível acessar o microfone.';
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function useVoiceInput({
  providerId,
  sttMode = 'local-whisper',
  autoFallbackEnabled = true,
  isAssistantBusy = false,
  onListeningChange,
  onSttStatus,
  onTranscriptReady,
  onError,
}: UseVoiceInputOptions): UseVoiceInputResult {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle');
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const [handsFreePhase, setHandsFreePhase] = useState<HandsFreePhase>('off');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const discardSegmentRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const peakLevelRef = useRef(0);
  const meterActiveRef = useRef(false);
  const noiseFloorRef = useRef(0.012);
  const resumeTimeoutRef = useRef<number | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const browserTranscriptRef = useRef('');

  const handsFreeActiveRef = useRef(false);
  const voiceStatusRef = useRef<VoiceStatus>('idle');
  const isAssistantBusyRef = useRef(isAssistantBusy);
  const providerIdRef = useRef(providerId);
  const sttModeRef = useRef<SttMode>(sttMode);
  const autoFallbackRef = useRef(autoFallbackEnabled);
  const onListeningChangeRef = useRef(onListeningChange);
  const onSttStatusRef = useRef(onSttStatus);
  const onTranscriptReadyRef = useRef(onTranscriptReady);
  const onErrorRef = useRef(onError);

  isAssistantBusyRef.current = isAssistantBusy;
  providerIdRef.current = providerId;
  sttModeRef.current = sttMode;
  autoFallbackRef.current = autoFallbackEnabled;
  onListeningChangeRef.current = onListeningChange;
  onSttStatusRef.current = onSttStatus;
  onTranscriptReadyRef.current = onTranscriptReady;
  onErrorRef.current = onError;

  const setStatus = useCallback((next: VoiceStatus) => {
    voiceStatusRef.current = next;
    setVoiceStatus(next);
  }, []);

  const isSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const stopSegmentTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
  }, []);

  const stopBrowserRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // Ignorar erro ao encerrar SpeechRecognition
      }
      recognitionRef.current = null;
    }
  }, []);

  const startBrowserRecognitionIfWanted = useCallback(() => {
    browserTranscriptRef.current = '';
    if (sttModeRef.current !== 'browser') return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = 'pt-BR';
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) parts.push(item.trim());
        }
        const combined = parts.join(' ').trim();
        if (combined) {
          browserTranscriptRef.current = combined;
        }
      };
      rec.onerror = () => {
        // Silencioso: gravação de áudio segue via Whisper local se precisar
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
    }
  }, []);

  const transcribeRecordedBlob = useCallback(
    async (
      blob: Blob,
      recordedMime: string,
      browserTranscript?: string
    ): Promise<string> => {
      const mode = sttModeRef.current;

      if (mode === 'browser' && browserTranscript?.trim()) {
        return browserTranscript.trim();
      }

      const cleanMime = recordedMime.split(';')[0] || 'audio/webm';

      if (mode === 'local-whisper' || mode === 'browser') {
        try {
          const localText = await transcribeAudioLocally(blob, {
            onStatus: (status) => onSttStatusRef.current?.(status),
          });
          return localText.trim();
        } catch (localErr) {
          if (!autoFallbackRef.current) {
            throw localErr;
          }
          onSttStatusRef.current?.(
            'Transcrição local indisponível — usando nuvem...'
          );
          const provider = getClientProvider(providerIdRef.current);
          if (!provider.transcribeAudio) {
            throw localErr;
          }
          const base64 = await blobToBase64(blob);
          const result = await provider.transcribeAudio(base64, cleanMime);
          return (result.text ?? '').trim();
        } finally {
          onSttStatusRef.current?.(null);
        }
      }

      try {
        const provider = getClientProvider(providerIdRef.current);
        if (!provider.transcribeAudio) {
          throw new Error('O provedor selecionado não suporta entrada por voz.');
        }
        const base64 = await blobToBase64(blob);
        const result = await provider.transcribeAudio(base64, cleanMime);
        return (result.text ?? '').trim();
      } catch (cloudErr) {
        if (!autoFallbackRef.current) {
          throw cloudErr;
        }
        onSttStatusRef.current?.(
          'Nuvem indisponível — transcrevendo via Whisper local (0 req)...'
        );
        try {
          const localText = await transcribeAudioLocally(blob, {
            onStatus: (status) => onSttStatusRef.current?.(status),
          });
          return localText.trim();
        } finally {
          onSttStatusRef.current?.(null);
        }
      }
    },
    []
  );

  const cleanupMedia = useCallback(() => {
    stopSegmentTimers();
    stopBrowserRecognition();
    if (resumeTimeoutRef.current !== null) {
      window.clearTimeout(resumeTimeoutRef.current);
      resumeTimeoutRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    setAudioLevel(0);
  }, [stopBrowserRecognition, stopSegmentTimers]);

  useEffect(() => {
    return () => {
      handsFreeActiveRef.current = false;
      cancelledRef.current = true;
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const ensureAudioAnalyser = useCallback((stream: MediaStream) => {
    if (analyserRef.current && audioCtxRef.current) {
      return analyserRef.current;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      const audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;
      source.connect(analyser);
      analyserRef.current = analyser;
      return analyser;
    } catch {
      return null;
    }
  }, []);

  const startHandsFreeSegmentRef = useRef<() => void>(() => {});

  const startHandsFreeSegment = useCallback(() => {
    if (
      !handsFreeActiveRef.current ||
      isAssistantBusyRef.current ||
      !streamRef.current ||
      recorderRef.current ||
      voiceStatusRef.current === 'transcribing'
    ) {
      return;
    }

    const stream = streamRef.current;
    const mimeType = pickSupportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch (err) {
      handsFreeActiveRef.current = false;
      setHandsFreeActive(false);
      setHandsFreePhase('off');
      cleanupMedia();
      setStatus('idle');
      onErrorRef.current(mapMicErrorToPortuguese(err));
      return;
    }

    recorderRef.current = recorder;
    chunksRef.current = [];
    cancelledRef.current = false;
    discardSegmentRef.current = false;
    peakLevelRef.current = 0;
    meterActiveRef.current = false;
    setElapsedSeconds(0);

    const analyser = ensureAudioAnalyser(stream);
    const timeData = analyser ? new Uint8Array(analyser.fftSize) : null;

    let speechDetected = false;
    let speechFrames = 0;
    let lastSpeechAt = 0;
    const segmentStartedAt = Date.now();
    let lastSampleAt = 0;

    const sampleVad = () => {
      if (!handsFreeActiveRef.current || recorderRef.current !== recorder) {
        return;
      }

      const now = Date.now();

      // Se a Mina começou a responder ou falar antes do usuário iniciar a frase, pausa captura
      if (isAssistantBusyRef.current && !speechDetected) {
        discardSegmentRef.current = true;
        if (recorder.state === 'recording') {
          recorder.stop();
        }
        return;
      }

      if (analyser && timeData && now - lastSampleAt >= 45) {
        lastSampleAt = now;
        meterActiveRef.current = true;
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const centered = (timeData[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const visualLevel = Math.min(1, rms * 5.2);
        if (visualLevel > peakLevelRef.current) {
          peakLevelRef.current = visualLevel;
        }
        setAudioLevel(visualLevel);

        const onsetThreshold = Math.max(0.032, noiseFloorRef.current * 2.45);
        const sustainThreshold = Math.max(0.023, noiseFloorRef.current * 1.85);

        if (!speechDetected) {
          if (rms < 0.035) {
            noiseFloorRef.current =
              noiseFloorRef.current * 0.96 + rms * 0.04;
          }

          if (rms >= onsetThreshold) {
            speechFrames += 1;
            if (speechFrames >= 2) {
              speechDetected = true;
              lastSpeechAt = now;
              setHandsFreePhase('hearing_speech');
            }
          } else {
            speechFrames = Math.max(0, speechFrames - 1);
          }

          if (!speechDetected && now - segmentStartedAt >= SILENT_CYCLE_MS) {
            discardSegmentRef.current = true;
            if (recorder.state === 'recording') {
              recorder.stop();
            }
            return;
          }
        } else {
          if (rms >= sustainThreshold) {
            lastSpeechAt = now;
            setHandsFreePhase('hearing_speech');
          } else if (now - lastSpeechAt >= PAUSE_SILENCE_MS) {
            setHandsFreePhase('pause_detected');
            discardSegmentRef.current = false;
            if (recorder.state === 'recording') {
              recorder.stop();
            }
            return;
          }

          if (now - segmentStartedAt >= MAX_UTTERANCE_MS) {
            setHandsFreePhase('pause_detected');
            discardSegmentRef.current = false;
            if (recorder.state === 'recording') {
              recorder.stop();
            }
            return;
          }
        }
      }

      meterRafRef.current = window.requestAnimationFrame(sampleVad);
    };

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      stopSegmentTimers();
      const shouldDiscard =
        cancelledRef.current ||
        discardSegmentRef.current ||
        !handsFreeActiveRef.current;
      const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
      const recordedChunks = [...chunksRef.current];
      chunksRef.current = [];
      recorderRef.current = null;
      setAudioLevel(0);

      if (!handsFreeActiveRef.current) {
        cleanupMedia();
        onListeningChangeRef.current?.(false);
        setStatus('idle');
        setHandsFreePhase('off');
        return;
      }

      if (shouldDiscard) {
        onListeningChangeRef.current?.(false);
        setStatus('idle');
        if (isAssistantBusyRef.current) {
          setHandsFreePhase('waiting_mina');
        } else {
          setHandsFreePhase('waiting_speech');
          resumeTimeoutRef.current = window.setTimeout(() => {
            resumeTimeoutRef.current = null;
            startHandsFreeSegmentRef.current();
          }, 120);
        }
        return;
      }

      const blob = new Blob(recordedChunks, { type: recordedMime });
      if (
        blob.size < 450 ||
        (meterActiveRef.current && peakLevelRef.current < 0.04)
      ) {
        onListeningChangeRef.current?.(false);
        setStatus('idle');
        if (isAssistantBusyRef.current) {
          setHandsFreePhase('waiting_mina');
        } else {
          setHandsFreePhase('waiting_speech');
          resumeTimeoutRef.current = window.setTimeout(() => {
            resumeTimeoutRef.current = null;
            startHandsFreeSegmentRef.current();
          }, 140);
        }
        return;
      }

      onListeningChangeRef.current?.(false);
      setStatus('transcribing');
      setHandsFreePhase('transcribing');

      try {
        const transcript = await transcribeRecordedBlob(blob, recordedMime);

        if (!handsFreeActiveRef.current) {
          cleanupMedia();
          setStatus('idle');
          setHandsFreePhase('off');
          return;
        }

        if (!transcript) {
          setStatus('idle');
          if (isAssistantBusyRef.current) {
            setHandsFreePhase('waiting_mina');
          } else {
            setHandsFreePhase('waiting_speech');
            resumeTimeoutRef.current = window.setTimeout(() => {
              resumeTimeoutRef.current = null;
              startHandsFreeSegmentRef.current();
            }, 150);
          }
          return;
        }

        setStatus('idle');
        setHandsFreePhase('waiting_mina');
        await onTranscriptReadyRef.current(transcript, {
          fromHandsFree: true,
        });
      } catch (err) {
        setStatus('idle');
        onErrorRef.current(
          err instanceof Error
            ? err.message
            : 'Erro ao transcrever sua fala.'
        );
        if (handsFreeActiveRef.current && !isAssistantBusyRef.current) {
          setHandsFreePhase('waiting_speech');
          resumeTimeoutRef.current = window.setTimeout(() => {
            resumeTimeoutRef.current = null;
            startHandsFreeSegmentRef.current();
          }, 600);
        }
      }
    };

    recorder.start(250);
    setStatus('recording');
    setHandsFreePhase('waiting_speech');
    onListeningChangeRef.current?.(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - segmentStartedAt) / 1000));
    }, 250);

    if (analyser && timeData) {
      meterRafRef.current = window.requestAnimationFrame(sampleVad);
    }
  }, [
    cleanupMedia,
    ensureAudioAnalyser,
    setStatus,
    stopSegmentTimers,
    transcribeRecordedBlob,
  ]);

  startHandsFreeSegmentRef.current = startHandsFreeSegment;

  // Turn-taking automático: pausa enquanto a Mina pensa/fala e retoma escuta após ela terminar
  useEffect(() => {
    if (!handsFreeActive) return;

    if (isAssistantBusy) {
      if (resumeTimeoutRef.current !== null) {
        window.clearTimeout(resumeTimeoutRef.current);
        resumeTimeoutRef.current = null;
      }
      if (voiceStatus !== 'transcribing') {
        setHandsFreePhase('waiting_mina');
      }
      return;
    }

    if (voiceStatus === 'idle' && !recorderRef.current) {
      setHandsFreePhase('waiting_speech');
      resumeTimeoutRef.current = window.setTimeout(() => {
        resumeTimeoutRef.current = null;
        startHandsFreeSegmentRef.current();
      }, ECHO_COOLDOWN_MS);
    }

    return () => {
      if (resumeTimeoutRef.current !== null) {
        window.clearTimeout(resumeTimeoutRef.current);
        resumeTimeoutRef.current = null;
      }
    };
  }, [handsFreeActive, isAssistantBusy, voiceStatus]);

  const stopHandsFree = useCallback(() => {
    handsFreeActiveRef.current = false;
    setHandsFreeActive(false);
    setHandsFreePhase('off');
    cancelledRef.current = true;
    discardSegmentRef.current = true;

    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    } else {
      cleanupMedia();
      onListeningChangeRef.current?.(false);
      setStatus('idle');
    }
  }, [cleanupMedia, setStatus]);

  const startHandsFree = useCallback(async () => {
    if (!isSupported) {
      onErrorRef.current(
        'Seu navegador não oferece suporte à captura de microfone.'
      );
      return;
    }

    if (handsFreeActiveRef.current) return;

    // Se havia gravação manual em andamento, cancela antes de abrir chamada contínua
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      cancelledRef.current = true;
      recorderRef.current.stop();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      ensureAudioAnalyser(stream);
      handsFreeActiveRef.current = true;
      setHandsFreeActive(true);

      if (isAssistantBusyRef.current) {
        setHandsFreePhase('waiting_mina');
      } else {
        startHandsFreeSegmentRef.current();
      }
    } catch (err) {
      handsFreeActiveRef.current = false;
      setHandsFreeActive(false);
      setHandsFreePhase('off');
      cleanupMedia();
      onListeningChangeRef.current?.(false);
      setStatus('idle');
      onErrorRef.current(mapMicErrorToPortuguese(err));
    }
  }, [cleanupMedia, ensureAudioAnalyser, isSupported, setStatus]);

  const toggleHandsFree = useCallback(async () => {
    if (handsFreeActiveRef.current) {
      stopHandsFree();
    } else {
      await startHandsFree();
    }
  }, [startHandsFree, stopHandsFree]);

  // Gravação manual pontual (clique único)
  const startListening = useCallback(async () => {
    if (!isSupported) {
      onErrorRef.current(
        'Seu navegador não oferece suporte à captura de microfone.'
      );
      return;
    }

    if (handsFreeActiveRef.current) {
      stopHandsFree();
      return;
    }

    if (voiceStatusRef.current !== 'idle') {
      return;
    }

    cancelledRef.current = false;
    discardSegmentRef.current = false;
    chunksRef.current = [];
    peakLevelRef.current = 0;
    meterActiveRef.current = false;
    setElapsedSeconds(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      const analyser = ensureAudioAnalyser(stream);
      if (analyser) {
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateLevel = () => {
          meterActiveRef.current = true;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            sum += dataArray[i];
          }
          const normalized = Math.min(1, sum / dataArray.length / 128);
          if (normalized > peakLevelRef.current) {
            peakLevelRef.current = normalized;
          }
          setAudioLevel(normalized);
          meterRafRef.current = window.requestAnimationFrame(updateLevel);
        };
        meterRafRef.current = window.requestAnimationFrame(updateLevel);
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const recordedChunks = [...chunksRef.current];
        const capturedBrowserText = browserTranscriptRef.current;
        browserTranscriptRef.current = '';
        chunksRef.current = [];

        cleanupMedia();
        onListeningChangeRef.current?.(false);

        if (wasCancelled) {
          setStatus('idle');
          return;
        }

        const blob = new Blob(recordedChunks, { type: recordedMime });
        if (blob.size < 400 && !capturedBrowserText.trim()) {
          setStatus('idle');
          onErrorRef.current(
            'A gravação ficou curta demais. Fale um pouco mais perto do microfone.'
          );
          return;
        }

        if (
          meterActiveRef.current &&
          peakLevelRef.current < 0.015 &&
          !capturedBrowserText.trim()
        ) {
          setStatus('idle');
          onErrorRef.current(
            'Não detectei áudio no microfone. Verifique se o microfone não está silenciado e tente falar novamente.'
          );
          return;
        }

        setStatus('transcribing');

        try {
          const transcript = await transcribeRecordedBlob(
            blob,
            recordedMime,
            capturedBrowserText
          );

          if (!transcript) {
            setStatus('idle');
            onErrorRef.current(
              'Não consegui identificar fala nesse trecho. Tente falar novamente.'
            );
            return;
          }

          setStatus('idle');
          await onTranscriptReadyRef.current(transcript, {
            fromHandsFree: false,
          });
        } catch (err) {
          setStatus('idle');
          onErrorRef.current(
            err instanceof Error
              ? err.message
              : 'Erro ao transcrever sua fala.'
          );
        }
      };

      startBrowserRecognitionIfWanted();
      recorder.start(250);
      setStatus('recording');
      onListeningChangeRef.current?.(true);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSeconds(secs);
        if (secs >= 60 && recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
        }
      }, 250);
    } catch (err) {
      cleanupMedia();
      onListeningChangeRef.current?.(false);
      setStatus('idle');
      onErrorRef.current(mapMicErrorToPortuguese(err));
    }
  }, [
    cleanupMedia,
    ensureAudioAnalyser,
    isSupported,
    setStatus,
    startBrowserRecognitionIfWanted,
    stopHandsFree,
    transcribeRecordedBlob,
  ]);

  const stopAndTranscribe = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      cancelledRef.current = false;
      discardSegmentRef.current = false;
      recorderRef.current.stop();
    }
  }, []);

  const cancelListening = useCallback(() => {
    if (handsFreeActiveRef.current) {
      stopHandsFree();
      return;
    }
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    } else {
      cleanupMedia();
      onListeningChangeRef.current?.(false);
      setStatus('idle');
    }
  }, [cleanupMedia, setStatus, stopHandsFree]);

  return {
    voiceStatus,
    handsFreeActive,
    handsFreePhase,
    elapsedSeconds,
    audioLevel,
    isSupported,
    startListening,
    stopAndTranscribe,
    cancelListening,
    toggleHandsFree,
    stopHandsFree,
  };
}
