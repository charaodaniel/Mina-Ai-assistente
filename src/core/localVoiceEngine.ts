import type { ExpressionId, VoiceName } from '../types/mina';

type WorkerResponse = {
  type: 'progress' | 'generating' | 'processing' | 'ready' | 'complete' | 'error';
  requestId: number;
  percent?: number | null;
  wavBuffer?: ArrayBuffer;
  text?: string;
  error?: string;
  device?: string;
};

let ttsWorker: Worker | null = null;
let sttWorker: Worker | null = null;
let nextRequestId = 1;
let ttsQueue: Promise<unknown> = Promise.resolve();
let sttQueue: Promise<unknown> = Promise.resolve();

function getTtsWorker(): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers não são suportados neste navegador.');
  }
  if (!ttsWorker) {
    ttsWorker = new Worker(
      new URL('../workers/localTts.worker.ts', import.meta.url),
      { type: 'module' }
    );
  }
  return ttsWorker;
}

function getSttWorker(): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers não são suportados neste navegador.');
  }
  if (!sttWorker) {
    sttWorker = new Worker(
      new URL('../workers/localStt.worker.ts', import.meta.url),
      { type: 'module' }
    );
  }
  return sttWorker;
}

export function resolveLocalVoiceParams(
  voiceName?: VoiceName,
  expression?: ExpressionId
): {
  voiceKey: string;
  lang: 'pt' | 'en';
  speed: number;
} {
  let voiceKey = 'F1';
  let baseSpeed = 1.04;

  switch (voiceName) {
    case 'local:F2':
    case 'Despina':
    case 'Achernar':
    case 'nvidia:sofia':
    case 'groq:diana':
      voiceKey = 'F2';
      baseSpeed = 0.98;
      break;
    case 'local:F3':
    case 'Aoede':
    case 'Vindemiatrix':
    case 'nvidia:louise':
      voiceKey = 'F3';
      baseSpeed = 1.05;
      break;
    case 'local:F4':
    case 'Laomedeia':
    case 'Autonoe':
      voiceKey = 'F4';
      baseSpeed = 1.11;
      break;
    case 'local:F5':
    case 'Sulafat':
    case 'Zephyr':
    case 'groq:autumn':
      voiceKey = 'F5';
      baseSpeed = 0.94;
      break;
    case 'groq:troy':
      voiceKey = 'M1';
      baseSpeed = 1.0;
      break;
    case 'local:F1':
    default:
      voiceKey = 'F1';
      baseSpeed = 1.04;
      break;
  }

  let exprDelta = 0;
  switch (expression) {
    case 'excited':
      exprDelta = 0.08;
      break;
    case 'happy':
    case 'surprised':
      exprDelta = 0.05;
      break;
    case 'curious':
    case 'angry':
      exprDelta = 0.03;
      break;
    case 'shy':
    case 'affectionate':
      exprDelta = -0.04;
      break;
    case 'thoughtful':
    case 'sad':
      exprDelta = -0.07;
      break;
    case 'sleepy':
      exprDelta = -0.11;
      break;
    default:
      exprDelta = 0;
  }

  return {
    voiceKey,
    lang: 'pt',
    speed: Math.max(0.84, Math.min(1.22, Number((baseSpeed + exprDelta).toFixed(2)))),
  };
}

export function synthesizeSpeechLocally(
  text: string,
  options?: {
    voiceName?: VoiceName;
    expression?: ExpressionId;
    speed?: number;
    signal?: AbortSignal;
    onStatus?: (statusText: string) => void;
  }
): Promise<{ blob: Blob; objectUrl: string }> {
  const run = async (): Promise<{ blob: Blob; objectUrl: string }> => {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const worker = getTtsWorker();
    const requestId = nextRequestId++;
    const { voiceKey, lang, speed } = resolveLocalVoiceParams(
      options?.voiceName,
      options?.expression
    );

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        options?.signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };

      const onError = (err: ErrorEvent) => {
        cleanup();
        reject(new Error(err.message || 'Erro no motor de voz local.'));
      };

      const onMessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.requestId !== requestId) return;

        if (msg.type === 'progress') {
          const pct =
            typeof msg.percent === 'number' ? ` (${msg.percent}%)` : '';
          options?.onStatus?.(`Preparando voz neural local${pct}...`);
        } else if (msg.type === 'generating') {
          options?.onStatus?.('Gerando voz localmente...');
        } else if (msg.type === 'complete' && msg.wavBuffer) {
          cleanup();
          const blob = new Blob([msg.wavBuffer], { type: 'audio/wav' });
          const objectUrl = URL.createObjectURL(blob);
          resolve({ blob, objectUrl });
        } else if (msg.type === 'error') {
          cleanup();
          reject(
            new Error(msg.error || 'Falha ao gerar voz localmente.')
          );
        }
      };

      options?.signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({
        type: 'synthesize',
        requestId,
        text,
        voiceKey,
        lang,
        speed: options?.speed ?? speed,
      });
    });
  };

  const queued = ttsQueue.then(run, run);
  ttsQueue = queued.catch(() => {});
  return queued;
}

export async function decodeAudioBlobTo16kMono(
  blob: Blob
): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext indisponível neste navegador.');
  }

  const decodeCtx = new AudioCtx();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetLength, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);

    // Remove DC offset e normaliza capturas baixas para evitar alucinações do Whisper
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) {
      sum += samples[i];
    }
    const mean = samples.length > 0 ? sum / samples.length : 0;

    let peak = 0;
    const normalized = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i += 1) {
      const centered = samples[i] - mean;
      normalized[i] = centered;
      const abs = Math.abs(centered);
      if (abs > peak) peak = abs;
    }

    if (peak > 0.004 && peak < 0.65) {
      const gain = Math.min(12, 0.72 / peak);
      for (let i = 0; i < normalized.length; i += 1) {
        normalized[i] = Math.max(-1, Math.min(1, normalized[i] * gain));
      }
    }

    return normalized;
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export function transcribeAudioLocally(
  blob: Blob,
  options?: {
    onStatus?: (statusText: string) => void;
  }
): Promise<string> {
  const run = async (): Promise<string> => {
    options?.onStatus?.('Preparando áudio local...');
    const audio16k = await decodeAudioBlobTo16kMono(blob);
    const worker = getSttWorker();
    const requestId = nextRequestId++;

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };

      const onError = (err: ErrorEvent) => {
        cleanup();
        reject(new Error(err.message || 'Erro no Whisper local.'));
      };

      const onMessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.requestId !== requestId) return;

        if (msg.type === 'progress') {
          const pct =
            typeof msg.percent === 'number' ? ` (${msg.percent}%)` : '';
          options?.onStatus?.(`Baixando Whisper local${pct}...`);
        } else if (msg.type === 'processing') {
          options?.onStatus?.('Transcrevendo localmente...');
        } else if (msg.type === 'complete') {
          cleanup();
          resolve((msg.text ?? '').trim());
        } else if (msg.type === 'error') {
          cleanup();
          reject(
            new Error(msg.error || 'Falha ao transcrever localmente.')
          );
        }
      };

      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage(
        {
          type: 'transcribe',
          requestId,
          audio: audio16k,
        },
        { transfer: [audio16k.buffer] }
      );
    });
  };

  const queued = sttQueue.then(run, run);
  sttQueue = queued.catch(() => {});
  return queued;
}

export function warmupLocalSpeechModels(options?: {
  tts?: boolean;
  stt?: boolean;
  voiceName?: VoiceName;
  onStatus?: (statusText: string) => void;
}): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (options?.tts) {
    tasks.push(
      new Promise<void>((resolve, reject) => {
        const worker = getTtsWorker();
        const requestId = nextRequestId++;
        const { voiceKey } = resolveLocalVoiceParams(options.voiceName);
        const onMessage = (event: MessageEvent<WorkerResponse>) => {
          const msg = event.data;
          if (msg.requestId !== requestId) return;
          if (msg.type === 'progress') {
            const pct =
              typeof msg.percent === 'number' ? ` (${msg.percent}%)` : '';
            options.onStatus?.(`Baixando voz local${pct}...`);
          } else if (msg.type === 'ready') {
            worker.removeEventListener('message', onMessage);
            resolve();
          } else if (msg.type === 'error') {
            worker.removeEventListener('message', onMessage);
            reject(new Error(msg.error || 'Erro ao preparar voz local.'));
          }
        };
        worker.addEventListener('message', onMessage);
        worker.postMessage({ type: 'warmup', requestId, voiceKey });
      })
    );
  }

  if (options?.stt) {
    tasks.push(
      new Promise<void>((resolve, reject) => {
        const worker = getSttWorker();
        const requestId = nextRequestId++;
        const onMessage = (event: MessageEvent<WorkerResponse>) => {
          const msg = event.data;
          if (msg.requestId !== requestId) return;
          if (msg.type === 'progress') {
            const pct =
              typeof msg.percent === 'number' ? ` (${msg.percent}%)` : '';
            options.onStatus?.(`Baixando Whisper local${pct}...`);
          } else if (msg.type === 'ready') {
            worker.removeEventListener('message', onMessage);
            resolve();
          } else if (msg.type === 'error') {
            worker.removeEventListener('message', onMessage);
            reject(new Error(msg.error || 'Erro ao preparar Whisper local.'));
          }
        };
        worker.addEventListener('message', onMessage);
        worker.postMessage({ type: 'warmup', requestId });
      })
    );
  }

  return Promise.all(tasks).then(() => undefined);
}
