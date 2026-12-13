import { useCallback, useEffect, useRef, useState } from 'react';
import type { AIProviderId, SttMode } from '../types/mina';
import { getClientProvider } from './aiProviderClient';
import { transcribeAudioLocally } from './localVoiceEngine';
import { recordUsageEvent } from './usageTracker';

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
  onBeforeStartVoice?: () => void;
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
  liveTranscript: string;
  isSupported: boolean;
  recognitionSupported: boolean;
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
const BROWSER_MANUAL_SETTLE_MS = 1550;
const BROWSER_HANDSFREE_SETTLE_MS = 950;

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

interface BrowserSpeechAlternative {
  transcript: string;
  confidence?: number;
}

interface BrowserSpeechResult {
  isFinal?: boolean;
  length: number;
  [index: number]: BrowserSpeechAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex?: number;
  results: ArrayLike<BrowserSpeechResult>;
}

interface BrowserSpeechErrorEvent {
  error?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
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

/**
 * Une segmentos de fala do Chrome/Android SpeechRecognition removendo
 * duplicações cumulativas e sobreposições entre blocos consecutivos.
 */
function mergeSpeechSegments(segments: string[]): string {
  let acc = '';
  let lastRaw = '';

  for (const raw of segments) {
    const seg = raw.replace(/\s+/g, ' ').trim();
    if (!seg) continue;

    const segLower = seg.toLowerCase();
    const accLower = acc.toLowerCase();

    if (!acc) {
      acc = seg;
      lastRaw = seg;
      continue;
    }

    if (segLower === lastRaw.toLowerCase() || segLower === accLower) {
      continue;
    }

    // Bug comum no Chrome Android: o novo bloco já começa com tudo que foi dito antes
    if (segLower.startsWith(accLower)) {
      acc = seg;
      lastRaw = seg;
      continue;
    }

    // Já está contido no final do acumulado
    if (accLower.endsWith(segLower)) {
      lastRaw = seg;
      continue;
    }

    // Verifica sobreposição de até 5 palavras entre o final do acumulado e o início do novo bloco
    const accWords = acc.split(' ');
    const segWords = seg.split(' ');
    const maxOverlap = Math.min(5, accWords.length, segWords.length);
    let overlapCount = 0;

    for (let k = maxOverlap; k >= 1; k -= 1) {
      const tail = accWords.slice(-k).join(' ').toLowerCase();
      const head = segWords.slice(0, k).join(' ').toLowerCase();
      if (tail === head) {
        overlapCount = k;
        break;
      }
    }

    const appended =
      overlapCount > 0 ? segWords.slice(overlapCount).join(' ') : seg;
    if (appended) {
      acc = `${acc} ${appended}`.trim();
    }
    lastRaw = seg;
  }

  return acc.trim();
}

function extractRecognitionState(event: BrowserSpeechRecognitionEvent): {
  finalText: string;
  interimText: string;
  combinedText: string;
} {
  const finalSegments: string[] = [];
  const interimSegments: string[] = [];

  for (let i = 0; i < event.results.length; i += 1) {
    const result = event.results[i];
    const transcript = result?.[0]?.transcript?.trim();
    if (!transcript) continue;
    if (result.isFinal) {
      finalSegments.push(transcript);
    } else {
      interimSegments.push(transcript);
    }
  }

  const finalText = mergeSpeechSegments(finalSegments);
  const interimText = mergeSpeechSegments(interimSegments);
  const combinedText = mergeSpeechSegments(
    [finalText, interimText].filter(Boolean)
  );

  return { finalText, interimText, combinedText };
}

export function useVoiceInput({
  providerId,
  sttMode = 'browser',
  autoFallbackEnabled = true,
  isAssistantBusy = false,
  onBeforeStartVoice,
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
  const [liveTranscript, setLiveTranscript] = useState('');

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
  const browserModeSessionRef = useRef<'none' | 'manual' | 'handsfree'>('none');
  const browserEngineBlockedRef = useRef(false);
  const browserFinalizedTextRef = useRef('');
  const browserCombinedTextRef = useRef('');
  const browserSettleTimerRef = useRef<number | null>(null);
  const browserMeterIntervalRef = useRef<number | null>(null);
  const browserPulseTargetRef = useRef(0.18);

  const handsFreeActiveRef = useRef(false);
  const voiceStatusRef = useRef<VoiceStatus>('idle');
  const isAssistantBusyRef = useRef(isAssistantBusy);
  const providerIdRef = useRef(providerId);
  const sttModeRef = useRef<SttMode>(sttMode);
  const autoFallbackRef = useRef(autoFallbackEnabled);
  const onBeforeStartVoiceRef = useRef(onBeforeStartVoice);
  const onListeningChangeRef = useRef(onListeningChange);
  const onSttStatusRef = useRef(onSttStatus);
  const onTranscriptReadyRef = useRef(onTranscriptReady);
  const onErrorRef = useRef(onError);

  isAssistantBusyRef.current = isAssistantBusy;
  providerIdRef.current = providerId;
  if (sttModeRef.current !== sttMode && sttMode === 'browser') {
    // Permite tentar novamente escrita por fala caso usuário re-selecione
    browserEngineBlockedRef.current = false;
  }
  sttModeRef.current = sttMode;
  autoFallbackRef.current = autoFallbackEnabled;
  onBeforeStartVoiceRef.current = onBeforeStartVoice;
  onListeningChangeRef.current = onListeningChange;
  onSttStatusRef.current = onSttStatus;
  onTranscriptReadyRef.current = onTranscriptReady;
  onErrorRef.current = onError;

  const setStatus = useCallback((next: VoiceStatus) => {
    voiceStatusRef.current = next;
    setVoiceStatus(next);
  }, []);

  const recognitionSupported = Boolean(getSpeechRecognitionCtor());
  const mediaRecorderSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const isSupported = recognitionSupported || mediaRecorderSupported;

  const stopSegmentTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (browserSettleTimerRef.current !== null) {
      window.clearTimeout(browserSettleTimerRef.current);
      browserSettleTimerRef.current = null;
    }
    if (browserMeterIntervalRef.current !== null) {
      window.clearInterval(browserMeterIntervalRef.current);
      browserMeterIntervalRef.current = null;
    }
  }, []);

  const stopBrowserRecognition = useCallback((abortImmediately = true) => {
    browserModeSessionRef.current = 'none';
    if (browserSettleTimerRef.current !== null) {
      window.clearTimeout(browserSettleTimerRef.current);
      browserSettleTimerRef.current = null;
    }
    if (browserMeterIntervalRef.current !== null) {
      window.clearInterval(browserMeterIntervalRef.current);
      browserMeterIntervalRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (abortImmediately) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignorar erro ao encerrar SpeechRecognition
      }
    }
  }, []);

  const transcribeRecordedBlob = useCallback(
    async (
      blob: Blob,
      recordedMime: string,
      preferCloudFallback = false
    ): Promise<string> => {
      const mode = preferCloudFallback ? 'cloud' : sttModeRef.current;
      const cleanMime = recordedMime.split(';')[0] || 'audio/webm';

      if (mode === 'local-whisper') {
        try {
          const localText = await transcribeAudioLocally(blob, {
            onStatus: (status) => onSttStatusRef.current?.(status),
          });
          const trimmedLocal = localText.trim();
          if (trimmedLocal) {
            recordUsageEvent({
              category: 'transcription',
              provider: 'local',
              providerLabel: 'Whisper Local',
              model: 'whisper-base-q8',
              apiRequests: 0,
              detail: trimmedLocal.slice(0, 60),
            });
          }
          return trimmedLocal;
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
          const result = await provider.transcribeAudio(base64, cleanMime, {
            autoFallback: autoFallbackRef.current,
          });
          const usedProvider = result.provider ?? providerIdRef.current;
          const usedLabel =
            result.providerLabel ?? getClientProvider(usedProvider).label;
          const outText = (result.text ?? '').trim();
          const estComp = Math.max(0, Math.ceil(outText.length / 4));
          const estPrompt = Math.max(1, Math.round(blob.size / 2200));
          recordUsageEvent({
            category: 'transcription',
            provider: usedProvider,
            providerLabel: usedLabel,
            model: result.model,
            apiRequests: 1,
            usage: result.usage ?? {
              promptTokens: estPrompt,
              completionTokens: estComp,
              totalTokens: estPrompt + estComp,
              estimated: true,
            },
            detail: outText.slice(0, 60),
          });
          return outText;
        } finally {
          onSttStatusRef.current?.(null);
        }
      }

      // Modo 'cloud' ou fallback quando 'browser' foi bloqueado pelo navegador
      try {
        const provider = getClientProvider(providerIdRef.current);
        if (!provider.transcribeAudio) {
          throw new Error('O provedor selecionado não suporta entrada por voz.');
        }
        const base64 = await blobToBase64(blob);
        const result = await provider.transcribeAudio(base64, cleanMime, {
          autoFallback: autoFallbackRef.current,
        });
        const usedProvider = result.provider ?? providerIdRef.current;
        const usedLabel =
          result.providerLabel ?? getClientProvider(usedProvider).label;
        const outText = (result.text ?? '').trim();
        const estComp = Math.max(0, Math.ceil(outText.length / 4));
        const estPrompt = Math.max(1, Math.round(blob.size / 2200));
        recordUsageEvent({
          category: 'transcription',
          provider: usedProvider,
          providerLabel: usedLabel,
          model: result.model,
          apiRequests: 1,
          usage: result.usage ?? {
            promptTokens: estPrompt,
            completionTokens: estComp,
            totalTokens: estPrompt + estComp,
            estimated: true,
          },
          detail: outText.slice(0, 60),
        });
        return outText;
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
          const trimmedLocal = localText.trim();
          if (trimmedLocal) {
            recordUsageEvent({
              category: 'transcription',
              provider: 'local',
              providerLabel: 'Whisper Local',
              model: 'whisper-base-q8',
              apiRequests: 0,
              detail: trimmedLocal.slice(0, 60),
            });
          }
          return trimmedLocal;
        } finally {
          onSttStatusRef.current?.(null);
        }
      }
    },
    []
  );

  const cleanupMedia = useCallback(() => {
    stopSegmentTimers();
    stopBrowserRecognition(true);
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

  const shouldUseBrowserSpeech = useCallback((): boolean => {
    return (
      sttModeRef.current === 'browser' &&
      recognitionSupported &&
      !browserEngineBlockedRef.current
    );
  }, [recognitionSupported]);

  const startHandsFreeSegmentRef = useRef<() => void>(() => {});
  const startHandsFreeBrowserTurnRef = useRef<() => void>(() => {});
  const startMediaRecorderListeningRef = useRef<
    (preferCloudFallback?: boolean) => Promise<void>
  >(async () => {});

  /**
   * Captura via MediaRecorder para Hands-Free (usado nos modos Cloud / Whisper Local
   * ou se o navegador bloquear a escrita por fala).
   */
  const startHandsFreeMediaSegment = useCallback(() => {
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
    setLiveTranscript('');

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
        const transcript = await transcribeRecordedBlob(
          blob,
          recordedMime,
          sttModeRef.current === 'browser'
        );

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

  startHandsFreeSegmentRef.current = startHandsFreeMediaSegment;

  /**
   * Hands-Free usando Escrita por fala (Google / Gboard SpeechRecognition)
   * SEM MediaRecorder concorrente para evitar disputa de microfone no Android.
   */
  const startHandsFreeBrowserTurn = useCallback(() => {
    if (
      !handsFreeActiveRef.current ||
      isAssistantBusyRef.current ||
      recognitionRef.current ||
      voiceStatusRef.current === 'transcribing'
    ) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    onBeforeStartVoiceRef.current?.();
    browserFinalizedTextRef.current = '';
    browserCombinedTextRef.current = '';
    cancelledRef.current = false;
    discardSegmentRef.current = false;
    setLiveTranscript('');
    setElapsedSeconds(0);

    let rec: BrowserSpeechRecognition;
    try {
      rec = new Ctor();
    } catch {
      return;
    }

    rec.lang = 'pt-BR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    browserModeSessionRef.current = 'handsfree';
    recognitionRef.current = rec;
    const startedAt = Date.now();
    let submitted = false;
    let shouldFallbackToMedia = false;

    const flushSegment = async (rawText: string) => {
      if (submitted) return;
      const text = rawText.trim();
      submitted = true;
      stopBrowserRecognition(false);
      stopSegmentTimers();
      setAudioLevel(0);
      setLiveTranscript('');
      onListeningChangeRef.current?.(false);

      if (!handsFreeActiveRef.current) {
        setStatus('idle');
        setHandsFreePhase('off');
        return;
      }

      if (!text) {
        setStatus('idle');
        if (isAssistantBusyRef.current) {
          setHandsFreePhase('waiting_mina');
        } else {
          setHandsFreePhase('waiting_speech');
          resumeTimeoutRef.current = window.setTimeout(() => {
            resumeTimeoutRef.current = null;
            startHandsFreeBrowserTurnRef.current();
          }, 220);
        }
        return;
      }

      setStatus('idle');
      setHandsFreePhase('waiting_mina');
      recordUsageEvent({
        category: 'transcription',
        provider: 'browser',
        providerLabel: 'Escrita por fala',
        model: 'google-speech-services',
        apiRequests: 0,
        detail: text.slice(0, 60),
      });
      await onTranscriptReadyRef.current(text, { fromHandsFree: true });
    };

    const scheduleSettle = (delayMs = BROWSER_HANDSFREE_SETTLE_MS) => {
      if (browserSettleTimerRef.current !== null) {
        window.clearTimeout(browserSettleTimerRef.current);
      }
      browserSettleTimerRef.current = window.setTimeout(() => {
        browserSettleTimerRef.current = null;
        if (recognitionRef.current !== rec && submitted) return;
        const text = (
          browserFinalizedTextRef.current || browserCombinedTextRef.current
        ).trim();
        if (text) {
          void flushSegment(text);
        }
      }, delayMs);
    };

    rec.onstart = () => {
      if (recognitionRef.current !== rec) return;
      setStatus('recording');
      setHandsFreePhase('waiting_speech');
      onListeningChangeRef.current?.(true);
      browserPulseTargetRef.current = 0.22;
    };

    rec.onspeechstart = () => {
      if (recognitionRef.current !== rec) return;
      setHandsFreePhase('hearing_speech');
      browserPulseTargetRef.current = 0.72;
    };

    rec.onspeechend = () => {
      if (recognitionRef.current !== rec) return;
      browserPulseTargetRef.current = 0.16;
      const pending = (
        browserFinalizedTextRef.current || browserCombinedTextRef.current
      ).trim();
      if (pending) {
        setHandsFreePhase('pause_detected');
        scheduleSettle(650);
      }
    };

    rec.onresult = (event) => {
      if (recognitionRef.current !== rec) return;
      if (isAssistantBusyRef.current && !browserCombinedTextRef.current) {
        return;
      }

      const { finalText, interimText, combinedText } =
        extractRecognitionState(event);
      if (!combinedText) return;

      browserFinalizedTextRef.current = finalText;
      browserCombinedTextRef.current = combinedText;
      setLiveTranscript(combinedText);
      setHandsFreePhase('hearing_speech');
      browserPulseTargetRef.current = interimText ? 0.8 : 0.45;

      // Se já temos trecho final e não há palavra parcial em curso, envia após breve pausa
      scheduleSettle(interimText ? 1550 : BROWSER_HANDSFREE_SETTLE_MS);
    };

    rec.onerror = (event) => {
      const code = event.error || '';
      if (code === 'aborted' || code === 'no-speech') {
        return;
      }
      if (code === 'not-allowed') {
        handsFreeActiveRef.current = false;
        setHandsFreeActive(false);
        setHandsFreePhase('off');
        stopBrowserRecognition(true);
        stopSegmentTimers();
        setStatus('idle');
        onErrorRef.current(
          'Permissão de microfone negada. Autorize o microfone para conversar com a Mina.'
        );
        return;
      }
      if (
        code === 'network' ||
        code === 'service-not-allowed' ||
        code === 'language-not-supported'
      ) {
        browserEngineBlockedRef.current = true;
        shouldFallbackToMedia = true;
      }
    };

    rec.onend = async () => {
      const wasCurrent = recognitionRef.current === rec;
      if (wasCurrent) {
        recognitionRef.current = null;
      }
      stopSegmentTimers();
      setAudioLevel(0);

      if (submitted) return;

      if (shouldFallbackToMedia && handsFreeActiveRef.current) {
        onListeningChangeRef.current?.(false);
        setStatus('idle');
        if (autoFallbackRef.current && mediaRecorderSupported) {
          onSttStatusRef.current?.(
            'Escrita por fala bloqueada neste navegador — usando captura de áudio...'
          );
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
            startHandsFreeSegmentRef.current();
          } catch (err) {
            handsFreeActiveRef.current = false;
            setHandsFreeActive(false);
            setHandsFreePhase('off');
            onErrorRef.current(mapMicErrorToPortuguese(err));
          }
        } else {
          handsFreeActiveRef.current = false;
          setHandsFreeActive(false);
          setHandsFreePhase('off');
          onErrorRef.current(
            'A escrita por fala do navegador foi bloqueada. Selecione Nuvem ou Whisper Local nas Configurações.'
          );
        }
        return;
      }

      if (!handsFreeActiveRef.current || cancelledRef.current) {
        onListeningChangeRef.current?.(false);
        setLiveTranscript('');
        setStatus('idle');
        setHandsFreePhase('off');
        return;
      }

      const text = (
        browserFinalizedTextRef.current || browserCombinedTextRef.current
      ).trim();
      if (text && !discardSegmentRef.current) {
        await flushSegment(text);
        return;
      }

      setLiveTranscript('');
      onListeningChangeRef.current?.(false);
      setStatus('idle');
      if (isAssistantBusyRef.current) {
        setHandsFreePhase('waiting_mina');
      } else {
        setHandsFreePhase('waiting_speech');
        resumeTimeoutRef.current = window.setTimeout(() => {
          resumeTimeoutRef.current = null;
          startHandsFreeBrowserTurnRef.current();
        }, 250);
      }
    };

    timerRef.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 250);

    browserMeterIntervalRef.current = window.setInterval(() => {
      const target = browserPulseTargetRef.current;
      const jitter = (Math.random() - 0.5) * 0.14;
      setAudioLevel(Math.max(0.08, Math.min(1, target + jitter)));
      browserPulseTargetRef.current = Math.max(0.16, target * 0.92);
    }, 90);

    try {
      rec.start();
    } catch {
      recognitionRef.current = null;
      stopSegmentTimers();
      setStatus('idle');
    }
  }, [
    ensureAudioAnalyser,
    mediaRecorderSupported,
    setStatus,
    stopBrowserRecognition,
    stopSegmentTimers,
  ]);

  startHandsFreeBrowserTurnRef.current = startHandsFreeBrowserTurn;

  // Turn-taking automático: pausa enquanto a Mina pensa/fala e retoma escuta após ela terminar
  useEffect(() => {
    if (!handsFreeActive) return;

    if (isAssistantBusy) {
      if (resumeTimeoutRef.current !== null) {
        window.clearTimeout(resumeTimeoutRef.current);
        resumeTimeoutRef.current = null;
      }
      if (recognitionRef.current && browserModeSessionRef.current === 'handsfree') {
        discardSegmentRef.current = true;
        stopBrowserRecognition(true);
      }
      if (voiceStatus !== 'transcribing') {
        setHandsFreePhase('waiting_mina');
      }
      return;
    }

    if (
      voiceStatus === 'idle' &&
      !recorderRef.current &&
      !recognitionRef.current
    ) {
      setHandsFreePhase('waiting_speech');
      resumeTimeoutRef.current = window.setTimeout(() => {
        resumeTimeoutRef.current = null;
        if (shouldUseBrowserSpeech()) {
          startHandsFreeBrowserTurnRef.current();
        } else {
          startHandsFreeSegmentRef.current();
        }
      }, ECHO_COOLDOWN_MS);
    }

    return () => {
      if (resumeTimeoutRef.current !== null) {
        window.clearTimeout(resumeTimeoutRef.current);
        resumeTimeoutRef.current = null;
      }
    };
  }, [
    handsFreeActive,
    isAssistantBusy,
    shouldUseBrowserSpeech,
    stopBrowserRecognition,
    voiceStatus,
  ]);

  const stopHandsFree = useCallback(() => {
    handsFreeActiveRef.current = false;
    setHandsFreeActive(false);
    setHandsFreePhase('off');
    setLiveTranscript('');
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

    if (recorderRef.current && recorderRef.current.state === 'recording') {
      cancelledRef.current = true;
      recorderRef.current.stop();
    }
    if (recognitionRef.current) {
      stopBrowserRecognition(true);
    }

    onBeforeStartVoiceRef.current?.();

    if (shouldUseBrowserSpeech()) {
      handsFreeActiveRef.current = true;
      setHandsFreeActive(true);
      if (isAssistantBusyRef.current) {
        setHandsFreePhase('waiting_mina');
      } else {
        setHandsFreePhase('waiting_speech');
        window.setTimeout(() => {
          startHandsFreeBrowserTurnRef.current();
        }, 70);
      }
      return;
    }

    if (!mediaRecorderSupported) {
      onErrorRef.current(
        'Gravação de áudio não suportada neste navegador.'
      );
      return;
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
  }, [
    cleanupMedia,
    ensureAudioAnalyser,
    isSupported,
    mediaRecorderSupported,
    setStatus,
    shouldUseBrowserSpeech,
    stopBrowserRecognition,
  ]);

  const toggleHandsFree = useCallback(async () => {
    if (handsFreeActiveRef.current) {
      stopHandsFree();
    } else {
      await startHandsFree();
    }
  }, [startHandsFree, stopHandsFree]);

  /**
   * Gravação manual pontual usando MediaRecorder (Cloud / Whisper Local ou fallback)
   */
  const startMediaRecorderListening = useCallback(
    async (preferCloudFallback = false) => {
      if (!mediaRecorderSupported) {
        onErrorRef.current(
          'Seu navegador não oferece suporte à gravação de microfone.'
        );
        return;
      }

      cancelledRef.current = false;
      discardSegmentRef.current = false;
      chunksRef.current = [];
      peakLevelRef.current = 0;
      meterActiveRef.current = false;
      setElapsedSeconds(0);
      setLiveTranscript('');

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
          chunksRef.current = [];

          cleanupMedia();
          onListeningChangeRef.current?.(false);

          if (wasCancelled) {
            setStatus('idle');
            return;
          }

          const blob = new Blob(recordedChunks, { type: recordedMime });
          if (blob.size < 400) {
            setStatus('idle');
            onErrorRef.current(
              'A gravação ficou curta demais. Fale um pouco mais perto do microfone.'
            );
            return;
          }

          if (meterActiveRef.current && peakLevelRef.current < 0.015) {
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
              preferCloudFallback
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
    },
    [
      cleanupMedia,
      ensureAudioAnalyser,
      mediaRecorderSupported,
      setStatus,
      transcribeRecordedBlob,
    ]
  );

  startMediaRecorderListeningRef.current = startMediaRecorderListening;

  /**
   * Escrita por fala pontual via Web Speech API (Google / Gboard no Android/Chrome)
   * sem concorrência de MediaRecorder.
   */
  const startBrowserListening = useCallback(async () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      await startMediaRecorderListeningRef.current(true);
      return;
    }

    onBeforeStartVoiceRef.current?.();
    cancelledRef.current = false;
    discardSegmentRef.current = false;
    browserFinalizedTextRef.current = '';
    browserCombinedTextRef.current = '';
    setElapsedSeconds(0);
    setLiveTranscript('');
    setStatus('recording');
    onListeningChangeRef.current?.(true);

    // Pequeno respiro para a escuta de wake-word ("Oi, Mina") liberar o microfone
    await new Promise((resolve) => window.setTimeout(resolve, 75));
    if (cancelledRef.current || voiceStatusRef.current !== 'recording') {
      return;
    }

    let rec: BrowserSpeechRecognition;
    try {
      rec = new Ctor();
    } catch {
      await startMediaRecorderListeningRef.current(true);
      return;
    }

    rec.lang = 'pt-BR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    browserModeSessionRef.current = 'manual';
    recognitionRef.current = rec;
    const startedAt = Date.now();
    let handledEnd = false;
    let shouldFallbackToAudio = false;
    let fatalErrorMsg: string | null = null;

    const finalizeAndSubmit = async () => {
      if (handledEnd) return;
      handledEnd = true;
      stopBrowserRecognition(true);
      stopSegmentTimers();
      onListeningChangeRef.current?.(false);
      setAudioLevel(0);

      const finalTranscript = (
        browserFinalizedTextRef.current || browserCombinedTextRef.current
      ).trim();
      setLiveTranscript('');

      if (cancelledRef.current) {
        setStatus('idle');
        return;
      }

      if (shouldFallbackToAudio) {
        setStatus('idle');
        if (autoFallbackRef.current && mediaRecorderSupported) {
          onSttStatusRef.current?.(
            'Escrita por fala bloqueada neste navegador — gravando áudio...'
          );
          await startMediaRecorderListeningRef.current(true);
        } else {
          onErrorRef.current(
            'A escrita por fala foi bloqueada neste navegador. Use Nuvem, Whisper Local ou dite direto pelo Gboard no campo de texto.'
          );
        }
        return;
      }

      if (fatalErrorMsg) {
        setStatus('idle');
        onErrorRef.current(fatalErrorMsg);
        return;
      }

      if (!finalTranscript) {
        setStatus('idle');
        onErrorRef.current(
          'Não consegui identificar fala nesse trecho. Fale novamente ou use o microfone do Gboard no teclado.'
        );
        return;
      }

      setStatus('idle');
      recordUsageEvent({
        category: 'transcription',
        provider: 'browser',
        providerLabel: 'Escrita por fala',
        model: 'google-speech-services',
        apiRequests: 0,
        detail: finalTranscript.slice(0, 60),
      });
      await onTranscriptReadyRef.current(finalTranscript, {
        fromHandsFree: false,
      });
    };

    const scheduleAutoStop = (delayMs: number) => {
      if (browserSettleTimerRef.current !== null) {
        window.clearTimeout(browserSettleTimerRef.current);
      }
      browserSettleTimerRef.current = window.setTimeout(() => {
        browserSettleTimerRef.current = null;
        if (recognitionRef.current === rec) {
          try {
            rec.stop();
          } catch {
            void finalizeAndSubmit();
          }
        }
      }, delayMs);
    };

    rec.onstart = () => {
      browserPulseTargetRef.current = 0.28;
    };

    rec.onspeechstart = () => {
      browserPulseTargetRef.current = 0.72;
    };

    rec.onspeechend = () => {
      browserPulseTargetRef.current = 0.16;
      if (browserCombinedTextRef.current.trim()) {
        scheduleAutoStop(650);
      }
    };

    rec.onresult = (event) => {
      const { finalText, interimText, combinedText } =
        extractRecognitionState(event);
      if (!combinedText) return;

      browserFinalizedTextRef.current = finalText;
      browserCombinedTextRef.current = combinedText;
      setLiveTranscript(combinedText);
      browserPulseTargetRef.current = interimText ? 0.85 : 0.45;

      // Encerra automaticamente após pausa natural quando já há texto falado
      scheduleAutoStop(interimText ? 2100 : BROWSER_MANUAL_SETTLE_MS);
    };

    rec.onerror = (event) => {
      const code = event.error || '';
      if (code === 'aborted') return;
      if (code === 'no-speech') {
        if (!browserCombinedTextRef.current.trim()) {
          fatalErrorMsg =
            'Não detectei fala nesse momento. Tente falar mais perto do microfone ou use o Gboard.';
        }
        return;
      }
      if (code === 'not-allowed') {
        fatalErrorMsg =
          'Permissão de microfone negada. Autorize o acesso ao microfone no navegador para falar com a Mina.';
        return;
      }
      if (code === 'audio-capture') {
        fatalErrorMsg =
          'Não foi possível capturar áudio do microfone. Verifique se outro aplicativo está usando o microfone.';
        return;
      }
      if (
        code === 'network' ||
        code === 'service-not-allowed' ||
        code === 'language-not-supported'
      ) {
        browserEngineBlockedRef.current = true;
        shouldFallbackToAudio = true;
      }
    };

    rec.onend = () => {
      void finalizeAndSubmit();
    };

    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(secs);
      if (secs >= 60 && recognitionRef.current === rec) {
        try {
          rec.stop();
        } catch {
          void finalizeAndSubmit();
        }
      }
    }, 250);

    browserMeterIntervalRef.current = window.setInterval(() => {
      const target = browserPulseTargetRef.current;
      const jitter = (Math.random() - 0.5) * 0.14;
      setAudioLevel(Math.max(0.08, Math.min(1, target + jitter)));
      browserPulseTargetRef.current = Math.max(0.18, target * 0.92);
    }, 90);

    try {
      rec.start();
    } catch {
      stopBrowserRecognition(true);
      stopSegmentTimers();
      setStatus('idle');
      await startMediaRecorderListeningRef.current(true);
    }
  }, [
    mediaRecorderSupported,
    setStatus,
    stopBrowserRecognition,
    stopSegmentTimers,
  ]);

  // Gravação manual pontual (clique único no microfone)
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

    onBeforeStartVoiceRef.current?.();

    if (shouldUseBrowserSpeech()) {
      await startBrowserListening();
      return;
    }

    await startMediaRecorderListening(false);
  }, [
    isSupported,
    shouldUseBrowserSpeech,
    startBrowserListening,
    startMediaRecorderListening,
    stopHandsFree,
  ]);

  const stopAndTranscribe = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      cancelledRef.current = false;
      discardSegmentRef.current = false;
      recorderRef.current.stop();
      return;
    }

    if (recognitionRef.current && browserModeSessionRef.current !== 'none') {
      cancelledRef.current = false;
      discardSegmentRef.current = false;
      try {
        recognitionRef.current.stop();
      } catch {
        // Caso stop() falhe, onend ou timeout encerrará
      }
    }
  }, []);

  const cancelListening = useCallback(() => {
    if (handsFreeActiveRef.current) {
      stopHandsFree();
      return;
    }
    cancelledRef.current = true;
    setLiveTranscript('');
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
    liveTranscript,
    isSupported,
    recognitionSupported,
    startListening,
    stopAndTranscribe,
    cancelListening,
    toggleHandsFree,
    stopHandsFree,
  };
}
