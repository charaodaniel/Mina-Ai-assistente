import { useCallback, useEffect, useRef, useState } from 'react';

export type WakeWordStatus =
  | 'off'
  | 'needs_permission'
  | 'listening'
  | 'paused'
  | 'unsupported';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function normalizeSpokenPortuguese(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchMinaWakePhrase(rawTranscript: string): boolean {
  const norm = normalizeSpokenPortuguese(rawTranscript);
  if (!norm) return false;

  // Padrões diretos e variações naturais de "Oi, Mina, você está aí?"
  const wakePatterns: RegExp[] = [
    /\boi+\s+mina\b/,
    /\bola+\s+mina\b/,
    /\bei+\s+mina\b/,
    /\be\s+ai\s+mina\b/,
    /\bmina\s+(?:voce\s+)?(?:es)?ta\s+ai\b/,
    /\bmina\s+ce\s+ta\s+ai\b/,
    /\bacorda\s+mina\b/,
  ];

  return wakePatterns.some((pattern) => pattern.test(norm));
}

export interface UseWakeWordOptions {
  enabled: boolean;
  paused: boolean;
  onWakeDetected: (spokenText: string) => void | Promise<void>;
  onError?: (message: string) => void;
}

export interface UseWakeWordResult {
  isSupported: boolean;
  wakeStatus: WakeWordStatus;
  lastHeardPhrase: string | null;
  activateWithUserGesture: (forceEnable?: boolean) => Promise<boolean>;
  pauseNow: () => void;
}

const TRIGGER_COOLDOWN_MS = 2800;
const INTERIM_SETTLE_MS = 850;
const RESUME_DELAY_MS = 650;

export function useWakeWord({
  enabled,
  paused,
  onWakeDetected,
  onError,
}: UseWakeWordOptions): UseWakeWordResult {
  const isSupported = Boolean(getSpeechRecognitionCtor());
  const [wakeStatus, setWakeStatus] = useState<WakeWordStatus>(() =>
    !isSupported ? 'unsupported' : enabled ? 'needs_permission' : 'off'
  );
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [lastHeardPhrase, setLastHeardPhrase] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const runningRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const pendingTranscriptRef = useRef<string>('');
  const lastTriggeredAtRef = useRef<number>(0);

  const enabledRef = useRef(enabled);
  const pausedRef = useRef(paused);
  const permissionGrantedRef = useRef(permissionGranted);
  const onWakeDetectedRef = useRef(onWakeDetected);
  const onErrorRef = useRef(onError);

  enabledRef.current = enabled;
  pausedRef.current = paused;
  permissionGrantedRef.current = permissionGranted;
  onWakeDetectedRef.current = onWakeDetected;
  onErrorRef.current = onError;

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(() => {
    clearTimers();
    pendingTranscriptRef.current = '';
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    runningRef.current = false;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try {
        rec.abort();
      } catch {
        // Ignorar abort quando já parado
      }
    }
  }, [clearTimers]);

  const flushWakeTranscript = useCallback(
    (transcript: string) => {
      const cleaned = transcript.trim();
      pendingTranscriptRef.current = '';
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }

      if (!cleaned) return;
      const now = Date.now();
      if (now - lastTriggeredAtRef.current < TRIGGER_COOLDOWN_MS) {
        return;
      }
      lastTriggeredAtRef.current = now;
      setLastHeardPhrase(cleaned);
      stopRecognition();
      setWakeStatus('paused');
      void onWakeDetectedRef.current(cleaned);
    },
    [stopRecognition]
  );

  const startRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setWakeStatus('unsupported');
      return;
    }

    if (
      !enabledRef.current ||
      pausedRef.current ||
      !permissionGrantedRef.current ||
      runningRef.current
    ) {
      return;
    }

    clearTimers();

    try {
      const rec = new Ctor();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 2;

      rec.onstart = () => {
        runningRef.current = true;
        setWakeStatus('listening');
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        if (!enabledRef.current || pausedRef.current) return;

        let latestSlice = '';
        let hasFinal = false;

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result || result.length === 0) continue;
          // Verifica alternativas caso a primeira tenha pequena variação
          let chosen = result[0]?.transcript ?? '';
          for (let alt = 0; alt < result.length; alt += 1) {
            const candidate = result[alt]?.transcript ?? '';
            if (matchMinaWakePhrase(candidate)) {
              chosen = candidate;
              break;
            }
          }
          latestSlice = `${latestSlice} ${chosen}`.trim();
          if (result.isFinal) {
            hasFinal = true;
          }
        }

        if (!latestSlice || !matchMinaWakePhrase(latestSlice)) {
          return;
        }

        pendingTranscriptRef.current = latestSlice;

        if (hasFinal) {
          flushWakeTranscript(latestSlice);
          return;
        }

        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
        }
        settleTimerRef.current = window.setTimeout(() => {
          if (pendingTranscriptRef.current) {
            flushWakeTranscript(pendingTranscriptRef.current);
          }
        }, INTERIM_SETTLE_MS);
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const errCode = event.error;
        if (errCode === 'aborted' || errCode === 'no-speech') {
          return;
        }
        if (
          errCode === 'not-allowed' ||
          errCode === 'service-not-allowed'
        ) {
          runningRef.current = false;
          permissionGrantedRef.current = false;
          setPermissionGranted(false);
          setWakeStatus('needs_permission');
          onErrorRef.current?.(
            'Permissão de microfone necessária para ouvir "Oi, Mina, você está aí?".'
          );
        }
      };

      rec.onend = () => {
        runningRef.current = false;
        recognitionRef.current = null;
        if (
          enabledRef.current &&
          !pausedRef.current &&
          permissionGrantedRef.current
        ) {
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            startRecognition();
          }, 350);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      runningRef.current = false;
      recognitionRef.current = null;
    }
  }, [clearTimers, flushWakeTranscript]);

  // Verifica se o navegador já possui permissão de microfone concedida
  useEffect(() => {
    if (!isSupported) {
      setWakeStatus('unsupported');
      return;
    }

    let cancelled = false;
    const checkMicPermission = async () => {
      try {
        if (!navigator.permissions?.query) return;
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        if (cancelled) return;
        if (status.state === 'granted') {
          setPermissionGranted(true);
        }
        status.onchange = () => {
          if (cancelled) return;
          setPermissionGranted(status.state === 'granted');
        };
      } catch {
        // Safari/alguns navegadores não suportam query('microphone')
      }
    };

    void checkMicPermission();
    return () => {
      cancelled = true;
    };
  }, [isSupported]);

  // Gerencia ciclo de vida conforme enabled / paused / permissionGranted
  useEffect(() => {
    if (!isSupported) {
      setWakeStatus('unsupported');
      return;
    }

    if (!enabled) {
      stopRecognition();
      setWakeStatus('off');
      return;
    }

    if (!permissionGranted) {
      stopRecognition();
      setWakeStatus('needs_permission');
      return;
    }

    if (paused) {
      stopRecognition();
      setWakeStatus('paused');
      return;
    }

    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      startRecognition();
    }, RESUME_DELAY_MS);

    return () => {
      stopRecognition();
    };
  }, [enabled, isSupported, paused, permissionGranted, startRecognition, stopRecognition]);

  const activateWithUserGesture = useCallback(
    async (forceEnable = false): Promise<boolean> => {
      if (!isSupported) {
        onErrorRef.current?.(
          'Seu navegador não suporta reconhecimento contínuo de frase de ativação. Use o botão Conversar.'
        );
        return false;
      }

      if (forceEnable) {
        enabledRef.current = true;
      }

      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          for (const track of stream.getTracks()) {
            track.stop();
          }
        }
        permissionGrantedRef.current = true;
        setPermissionGranted(true);
        if (enabledRef.current && !pausedRef.current) {
          startRecognition();
        }
        return true;
      } catch {
        permissionGrantedRef.current = false;
        setPermissionGranted(false);
        setWakeStatus('needs_permission');
        onErrorRef.current?.(
          'Autorize o microfone para que a Mina responda quando você disser "Oi, Mina, você está aí?".'
        );
        return false;
      }
    },
    [isSupported, startRecognition]
  );

  const pauseNow = useCallback(() => {
    stopRecognition();
    if (enabledRef.current && permissionGrantedRef.current) {
      setWakeStatus('paused');
    }
  }, [stopRecognition]);

  return {
    isSupported,
    wakeStatus,
    lastHeardPhrase,
    activateWithUserGesture,
    pauseNow,
  };
}
