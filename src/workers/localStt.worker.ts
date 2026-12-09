const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm';

const MODEL_ID = 'Xenova/whisper-tiny';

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
      return (await pipeline('automatic-speech-recognition', MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: emitProgress as unknown as (data: unknown) => void,
      })) as AsrTranscriber;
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
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(\[.*?\]|\(.*?\)|\.+)$/.test(trimmed)) {
    return '';
  }
  if (
    /legendas pela comunidade|amara\.org|obrigado por assistir/i.test(trimmed)
  ) {
    return '';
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

        const output = await transcriber(audio, {
          language: 'portuguese',
          task: 'transcribe',
          chunk_length_s: 30,
          stride_length_s: 5,
          return_timestamps: false,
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
