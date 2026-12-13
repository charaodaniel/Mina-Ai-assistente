const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm';

const PRIMARY_MODEL_ID = 'Xenova/whisper-base';
const FALLBACK_MODEL_ID = 'Xenova/whisper-tiny';

interface AsrOutputItem {
  text?: string;
}

type AsrTranscriber = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<AsrOutputItem | AsrOutputItem[]>;

interface TransformersAsrModule {
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>
  ) => Promise<AsrTranscriber>;
  env: {
    allowLocalModels: boolean;
    [key: string]: unknown;
  };
}

let transformersModulePromise: Promise<TransformersAsrModule> | null = null;

async function getTransformers(): Promise<TransformersAsrModule> {
  if (!transformersModulePromise) {
    transformersModulePromise = (async () => {
      const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN)) as TransformersAsrModule;
      if (mod?.env) {
        mod.env.allowLocalModels = false;
      }
      return mod;
    })();
  }
  return transformersModulePromise;
}

let sttPromise: Promise<AsrTranscriber> | null = null;
let loadedDevice: 'webgpu' | 'wasm' = 'wasm';

function formatProgressMessage(info: Record<string, unknown>): number | null {
  if (typeof info.progress === 'number' && Number.isFinite(info.progress)) {
    return Math.max(0, Math.min(100, Math.round(info.progress)));
  }
  if (
    typeof info.loaded === 'number' &&
    typeof info.total === 'number' &&
    info.total > 0
  ) {
    return Math.max(
      0,
      Math.min(100, Math.round((info.loaded / info.total) * 100))
    );
  }
  return null;
}

async function getTranscriber(
  requestId: number
): Promise<AsrTranscriber> {
  if (!sttPromise) {
    sttPromise = (async () => {
      const { pipeline } = await getTransformers();
      const emitProgress = (info: Record<string, unknown>) => {
        const percent = formatProgressMessage(info);
        self.postMessage({
          type: 'progress',
          requestId,
          percent,
          file: typeof info.file === 'string' ? info.file : undefined,
        });
      };

      loadedDevice = 'wasm';
      try {
        return (await pipeline(
          'automatic-speech-recognition',
          PRIMARY_MODEL_ID,
          {
            dtype: 'q8',
            device: 'wasm',
            progress_callback: emitProgress as unknown as (data: unknown) => void,
          }
        )) as AsrTranscriber;
      } catch {
        return (await pipeline(
          'automatic-speech-recognition',
          FALLBACK_MODEL_ID,
          {
            dtype: 'q8',
            device: 'wasm',
            progress_callback: emitProgress as unknown as (data: unknown) => void,
          }
        )) as AsrTranscriber;
      }
    })();
  }

  try {
    return await sttPromise;
  } catch (err) {
    sttPromise = null;
    throw err;
  }
}

function cleanWhisperTranscript(raw: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (/^(\[.*?\]|\(.*?\)|\.+|_+|\*+)$/.test(trimmed)) {
    return '';
  }
  if (
    /legendas pela comunidade|amara\.org|obrigado por assistir|inscreva-?se no canal|subtitles by|thanks for watching|música de fundo|aplausos/i.test(
      trimmed
    )
  ) {
    return '';
  }

  // Remove repetições patológicas de uma mesma frase curta no final/início
  const words = trimmed.split(' ');
  if (words.length >= 6) {
    const uniqueWords = new Set(words.map((w) => w.toLowerCase()));
    if (uniqueWords.size <= 2) {
      return uniqueWords.has('oi') || uniqueWords.has('olá')
        ? words[0]
        : '';
    }
  }

  return trimmed;
}

self.addEventListener(
  'message',
  async (
    event: MessageEvent<{
      type: 'transcribe' | 'warmup';
      requestId: number;
      audio?: Float32Array;
    }>
  ) => {
    const { type, requestId, audio } = event.data;

    try {
      if (type === 'warmup') {
        await getTranscriber(requestId);
        self.postMessage({
          type: 'ready',
          requestId,
          device: loadedDevice,
        });
        return;
      }

      if (type === 'transcribe') {
        if (!audio || audio.length === 0) {
          throw new Error('Áudio vazio para transcrição local.');
        }

        const transcriber = await getTranscriber(requestId);
        self.postMessage({ type: 'processing', requestId });

        // Evita chunking/stride em áudios curtos (<28s) para não cortar ou misturar palavras
        const isLongClip = audio.length > 16000 * 28;
        const output = await transcriber(audio, {
          language: 'portuguese',
          task: 'transcribe',
          return_timestamps: false,
          ...(isLongClip ? { chunk_length_s: 30, stride_length_s: 5 } : {}),
        });

        const rawText = Array.isArray(output)
          ? output.map((item) => item.text).join(' ')
          : output.text;

        self.postMessage({
          type: 'complete',
          requestId,
          text: cleanWhisperTranscript(rawText ?? ''),
          device: loadedDevice,
        });
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId,
        error:
          err instanceof Error
            ? err.message
            : 'Falha ao transcrever fala localmente.',
      });
    }
  }
);
