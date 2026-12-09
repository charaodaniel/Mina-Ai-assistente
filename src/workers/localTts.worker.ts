const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm';

const MODEL_ID = 'onnx-community/Supertonic-TTS-2-ONNX';
const VOICE_BASE_URL =
  'https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX/resolve/main/voices';

interface TextToAudioOutput {
  audio: Float32Array | Float32Array[];
  sampling_rate?: number;
}

type TextToAudioSynthesizer = (
  text: string,
  options?: Record<string, unknown>
) => Promise<TextToAudioOutput>;

interface TransformersTtsModule {
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>
  ) => Promise<TextToAudioSynthesizer>;
  env: {
    allowLocalModels: boolean;
    [key: string]: unknown;
  };
}

let transformersModulePromise: Promise<TransformersTtsModule> | null = null;

async function getTransformers(): Promise<TransformersTtsModule> {
  if (!transformersModulePromise) {
    transformersModulePromise = (async () => {
      const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN)) as TransformersTtsModule;
      if (mod?.env) {
        mod.env.allowLocalModels = false;
      }
      return mod;
    })();
  }
  return transformersModulePromise;
}

let ttsPromise: Promise<TextToAudioSynthesizer> | null = null;
let loadedDevice: 'webgpu' | 'wasm' = 'wasm';
const voiceEmbeddingCache = new Map<string, Float32Array>();

async function detectPreferredDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (nav?.gpu?.requestAdapter) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        return 'webgpu';
      }
    }
  } catch {
    // Fallback para WASM se WebGPU não estiver disponível no worker
  }
  return 'wasm';
}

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

async function getSynthesizer(requestId: number): Promise<TextToAudioSynthesizer> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      const { pipeline } = await getTransformers();
      const preferred = await detectPreferredDevice();
      const emitProgress = (info: Record<string, unknown>) => {
        const percent = formatProgressMessage(info);
        self.postMessage({
          type: 'progress',
          requestId,
          percent,
          file: typeof info.file === 'string' ? info.file : undefined,
        });
      };

      try {
        loadedDevice = preferred;
        return (await pipeline('text-to-speech', MODEL_ID, {
          device: preferred,
          progress_callback: emitProgress as unknown as (data: unknown) => void,
        })) as TextToAudioSynthesizer;
      } catch (err) {
        if (preferred === 'webgpu') {
          loadedDevice = 'wasm';
          return (await pipeline('text-to-speech', MODEL_ID, {
            device: 'wasm',
            progress_callback: emitProgress as unknown as (data: unknown) => void,
          })) as TextToAudioSynthesizer;
        }
        throw err;
      }
    })();
  }

  try {
    return await ttsPromise;
  } catch (err) {
    ttsPromise = null;
    throw err;
  }
}

async function loadSpeakerEmbedding(voiceKey: string): Promise<Float32Array> {
  const normalized = /^F[1-5]$|^M[1-5]$/.test(voiceKey) ? voiceKey : 'F1';
  const cached = voiceEmbeddingCache.get(normalized);
  if (cached) return cached;

  const url = `${VOICE_BASE_URL}/${normalized}.bin`;
  let cacheStore: Cache | null = null;
  try {
    if ('caches' in self) {
      cacheStore = await self.caches.open('mina-local-voices-v1');
      const hit = await cacheStore.match(url);
      if (hit) {
        const arr = new Float32Array(await hit.arrayBuffer());
        voiceEmbeddingCache.set(normalized, arr);
        return arr;
      }
    }
  } catch {
    // Segue sem CacheStorage caso bloqueado
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Não foi possível baixar o perfil de voz local (${normalized}).`);
  }
  const buffer = await response.arrayBuffer();
  if (cacheStore) {
    try {
      await cacheStore.put(
        url,
        new Response(buffer.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // Ignora erro de quota no cache
    }
  }

  const floatArr = new Float32Array(buffer);
  voiceEmbeddingCache.set(normalized, floatArr);
  return floatArr;
}

function encodeFloat32MonoWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }

  return buffer;
}

function sanitizeForPtTag(text: string): string {
  return text
    .replace(/\[\[mood:[a-z]+\]\]/gi, '')
    .replace(/\[\[appearance:[^\]]*\]\]/gi, '')
    .replace(/[<>]/g, ' ')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
}

self.addEventListener(
  'message',
  async (
    event: MessageEvent<{
      type: 'synthesize' | 'warmup';
      requestId: number;
      text?: string;
      voiceKey?: string;
      lang?: 'pt' | 'en';
      speed?: number;
    }>
  ) => {
    const { type, requestId, text, voiceKey = 'F1', lang = 'pt', speed = 1.04 } =
      event.data;

    try {
      if (type === 'warmup') {
        await getSynthesizer(requestId);
        await loadSpeakerEmbedding(voiceKey);
        self.postMessage({
          type: 'ready',
          requestId,
          device: loadedDevice,
        });
        return;
      }

      if (type === 'synthesize') {
        const clean = sanitizeForPtTag(text ?? '');
        if (!clean) {
          throw new Error('Nenhum texto para sintetizar localmente.');
        }

        const [synthesizer, speakerEmbeddings] = await Promise.all([
          getSynthesizer(requestId),
          loadSpeakerEmbedding(voiceKey),
        ]);

        self.postMessage({ type: 'generating', requestId });

        const taggedText =
          lang === 'en' ? `<en>${clean}</en>` : `<pt>${clean}</pt>`;

        const output = await synthesizer(taggedText, {
          speaker_embeddings: speakerEmbeddings,
          num_inference_steps: 6,
          speed,
        });

        const rawAudio = Array.isArray(output.audio)
          ? output.audio[0]
          : output.audio;
        if (!rawAudio || rawAudio.length === 0) {
          throw new Error('Áudio local gerado veio vazio.');
        }

        const wavBuffer = encodeFloat32MonoWav(
          rawAudio,
          output.sampling_rate || 44100
        );

        self.postMessage(
          {
            type: 'complete',
            requestId,
            wavBuffer,
            device: loadedDevice,
          },
          { transfer: [wavBuffer] }
        );
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId,
        error:
          err instanceof Error
            ? err.message
            : 'Falha ao processar voz local no navegador.',
      });
    }
  }
);
