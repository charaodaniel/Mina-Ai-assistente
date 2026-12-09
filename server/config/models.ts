import type { AIProviderId, ProviderModelOption } from '../../src/types/mina.ts';

export type GeminiModelOption = ProviderModelOption;

export const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL_ID?.trim() || 'gemini-3.1-flash-lite';

export const TRANSCRIBE_GEMINI_MODEL =
  process.env.GEMINI_TRANSCRIBE_MODEL_ID?.trim() || 'gemini-3.1-flash-lite';

export const TTS_GEMINI_MODEL =
  process.env.GEMINI_TTS_MODEL_ID?.trim() || 'gemini-3.8-flash-lite-tts';

export const AVAILABLE_VOICE_NAMES = [
  'Leda',
  'Laomedeia',
  'Aoede',
  'Despina',
  'Achernar',
  'Autonoe',
  'Vindemiatrix',
  'Sulafat',
  'Zephyr',
  'Kore',
  'Puck',
] as const;
export type SupportedVoiceName = (typeof AVAILABLE_VOICE_NAMES)[number];

export function resolveVoiceName(requested?: string): SupportedVoiceName {
  if (
    requested &&
    (AVAILABLE_VOICE_NAMES as readonly string[]).includes(requested)
  ) {
    return requested as SupportedVoiceName;
  }
  return 'Leda';
}

export const AVAILABLE_GEMINI_MODELS: ProviderModelOption[] = [
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    description:
      'Recomendado para diálogo em tempo real: respostas rápidas com latência mínima.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description:
      'Raciocínio mais profundo para perguntas complexas (tempo de resposta maior).',
  },
];

export const NVIDIA_DEFAULT_MODEL =
  process.env.NVIDIA_MODEL_ID?.trim() || 'meta/llama-3.3-70b-instruct';

export const AVAILABLE_NVIDIA_MODELS: ProviderModelOption[] = [
  {
    id: 'meta/llama-3.3-70b-instruct',
    label: 'Llama 3.3 70B (NVIDIA NIM)',
    description: 'Modelo conversacional equilibrado e rápido hospedado pela NVIDIA.',
  },
  {
    id: 'nvidia/llama-3.1-nemotron-70b-instruct',
    label: 'Nemotron 70B Instruct',
    description: 'Modelo otimizado da NVIDIA com respostas naturais e detalhadas.',
  },
  {
    id: 'qwen/qwen2.5-72b-instruct',
    label: 'Qwen 2.5 72B Instruct',
    description: 'Excelente fluência multilíngue em português pela infraestrutura NVIDIA.',
  },
];

export const GROQ_DEFAULT_MODEL =
  process.env.GROQ_MODEL_ID?.trim() || 'llama-3.3-70b-versatile';

export const AVAILABLE_GROQ_MODELS: ProviderModelOption[] = [
  {
    id: 'llama-3.3-70b-versatile',
    label: 'Llama 3.3 70B Versatile',
    description: 'Inferência ultrarrápida no plano gratuito da Groq.',
  },
  {
    id: 'llama-3.1-8b-instant',
    label: 'Llama 3.1 8B Instant',
    description: 'Latência mínima para respostas curtas em tempo real.',
  },
];

export const OPENROUTER_DEFAULT_MODEL =
  process.env.OPENROUTER_MODEL_ID?.trim() ||
  'meta-llama/llama-3.3-70b-instruct:free';

export const AVAILABLE_OPENROUTER_MODELS: ProviderModelOption[] = [
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'Llama 3.3 70B (Free)',
    description: 'Rota gratuita comunitária via OpenRouter.',
  },
  {
    id: 'google/gemma-3-27b-it:free',
    label: 'Gemma 3 27B (Free)',
    description: 'Modelo aberto leve e expressivo via OpenRouter.',
  },
];

export const FREE_LLM_DEFAULT_MODEL =
  process.env.FREE_LLM_MODEL_ID?.trim() || 'openai';

export const AVAILABLE_FREE_LLM_MODELS: ProviderModelOption[] = [
  {
    id: 'openai',
    label: 'Free LLM Padrão',
    description:
      'Endpoint gratuito compatível com OpenAI pronto para uso e contingência.',
  },
  {
    id: 'mistral',
    label: 'Mistral (Free)',
    description: 'Alternativa aberta rápida para diálogo contínuo.',
  },
];

export function getModelsForProvider(
  providerId: AIProviderId
): ProviderModelOption[] {
  switch (providerId) {
    case 'nvidia':
      return AVAILABLE_NVIDIA_MODELS;
    case 'groq':
      return AVAILABLE_GROQ_MODELS;
    case 'openrouter':
      return AVAILABLE_OPENROUTER_MODELS;
    case 'free-llm':
      return AVAILABLE_FREE_LLM_MODELS;
    case 'gemini':
    default:
      return AVAILABLE_GEMINI_MODELS;
  }
}

export function getDefaultModelForProvider(providerId: AIProviderId): string {
  switch (providerId) {
    case 'nvidia':
      return NVIDIA_DEFAULT_MODEL;
    case 'groq':
      return GROQ_DEFAULT_MODEL;
    case 'openrouter':
      return OPENROUTER_DEFAULT_MODEL;
    case 'free-llm':
      return FREE_LLM_DEFAULT_MODEL;
    case 'gemini':
    default:
      return DEFAULT_GEMINI_MODEL;
  }
}

export function resolveGeminiModelId(requestedModelId?: string): string {
  const candidate = requestedModelId?.trim();
  if (!candidate) {
    return DEFAULT_GEMINI_MODEL;
  }
  const known = AVAILABLE_GEMINI_MODELS.find((model) => model.id === candidate);
  return known ? known.id : DEFAULT_GEMINI_MODEL;
}

export function resolveModelForProvider(
  providerId: AIProviderId,
  requestedModelId?: string
): string {
  const candidate = requestedModelId?.trim();
  const catalog = getModelsForProvider(providerId);
  if (candidate && catalog.some((m) => m.id === candidate)) {
    return candidate;
  }
  return getDefaultModelForProvider(providerId);
}
