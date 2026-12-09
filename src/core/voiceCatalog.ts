import type {
  VoiceName,
  VoiceOptionMeta,
  VoiceProviderId,
} from '../types/mina';

export const VOICE_CATALOG: VoiceOptionMeta[] = [
  // Motor Neural Local (Supertonic 2 ONNX · 0 requisições)
  {
    id: 'local:F1',
    provider: 'local',
    providerLabel: 'Local Neural',
    label: 'Mina Local F1 · Jovem PT-BR',
    badge: 'Local · 0 req',
    languageHint: 'PT-BR',
    description:
      'Processada 100% no seu dispositivo (Supertonic ONNX), sem gastar requisições nem usar narrador robótico.',
    samplePhrase:
      'Oii! Aqui é a Mina usando voz neural processada localmente no seu dispositivo, sem gastar nenhuma requisição!',
  },
  {
    id: 'local:F2',
    provider: 'local',
    providerLabel: 'Local Neural',
    label: 'Mina Local F2 · Doce PT-BR',
    badge: 'Local · 0 req',
    languageHint: 'PT-BR',
    description:
      'Timbre suave e delicado rodando offline no navegador após o primeiro carregamento.',
    samplePhrase:
      'Oi! Essa é a voz local F2, bem docinha e suave, rodando direto no seu aparelho.',
  },
  {
    id: 'local:F3',
    provider: 'local',
    providerLabel: 'Local Neural',
    label: 'Mina Local F3 · Clara PT-BR',
    badge: 'Local · 0 req',
    languageHint: 'PT-BR',
    description:
      'Pronúncia bem articulada e leve em português, processada localmente.',
    samplePhrase:
      'Olá! Estou falando com a voz local F3, bem clarinha e sem depender da internet ou de cotas!',
  },
  {
    id: 'local:F4',
    provider: 'local',
    providerLabel: 'Local Neural',
    label: 'Mina Local F4 · Expressiva PT-BR',
    badge: 'Local · 0 req',
    languageHint: 'PT-BR',
    description:
      'Tom jovem animado com processamento 100% local no navegador.',
    samplePhrase:
      'Oii! Essa é a voz local F4, bem animada e sem gastar cota nenhuma de API!',
  },
  {
    id: 'local:F5',
    provider: 'local',
    providerLabel: 'Local Neural',
    label: 'Mina Local F5 · Acolhedora PT-BR',
    badge: 'Local · 0 req',
    languageHint: 'PT-BR',
    description:
      'Voz serena e acolhedora processada localmente no dispositivo.',
    samplePhrase:
      'Oi... Essa é a voz local F5, bem calminha e natural direto do seu dispositivo.',
  },

  // Google Gemini (Vozes jovens em PT-BR)
  {
    id: 'Leda',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Leda · Jovem e delicada',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description:
      'Timbre juvenil leve, doce e natural para conversas do dia a dia.',
    samplePhrase:
      'Oii! Eu sou a Mina com a voz Leda. Bem leve e natural, o que achou?',
  },
  {
    id: 'Laomedeia',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Laomedeia · Jovem e animada',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description:
      'Voz jovem alegre, vibrante e espontânea com energia contagiante.',
    samplePhrase:
      'Oi! Aqui é a Mina usando a voz Laomedeia, toda animada para falar com você!',
  },
  {
    id: 'Aoede',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Aoede · Jovem e fluida',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description: 'Tom leve, arejado e descontraído com cadência natural.',
    samplePhrase:
      'Oii! Essa é a minha voz Aoede, bem leve e fluida para conversar.',
  },
  {
    id: 'Despina',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Despina · Doce e suave',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description:
      'Voz jovem macia, gentil e acolhedora para momentos tranquilos.',
    samplePhrase:
      'Oi... Essa é a voz Despina, bem docinha e suave. Gostou?',
  },
  {
    id: 'Achernar',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Achernar · Meiga e calma',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description: 'Timbre delicado e próximo com entonação suave.',
    samplePhrase:
      'Oii, aqui é a Mina com a voz Achernar, bem meiga e calminha.',
  },
  {
    id: 'Autonoe',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Autonoe · Brilhante e sorridente',
    badge: 'Jovem',
    languageHint: 'PT-BR',
    description: 'Voz jovem clara e positiva com tom expressivo.',
    samplePhrase:
      'Oi! Essa é a voz Autonoe, bem clarinha e sorridente para você!',
  },
  {
    id: 'Vindemiatrix',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Vindemiatrix · Terna e serena',
    languageHint: 'PT-BR',
    description: 'Tom feminino gentil, equilibrado e delicado.',
    samplePhrase:
      'Olá! Esta é a voz Vindemiatrix, serena e delicada para o dia a dia.',
  },
  {
    id: 'Sulafat',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Sulafat · Calorosa e amiga',
    languageHint: 'PT-BR',
    description: 'Voz jovem afetuosa e envolvente.',
    samplePhrase:
      'Oii! Com a voz Sulafat eu fico ainda mais calorosa e próxima de você.',
  },
  {
    id: 'Zephyr',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Zephyr · Expressiva',
    languageHint: 'PT-BR',
    description: 'Tom leve e arejado com entonação delicada.',
    samplePhrase:
      'Oi! Essa é a voz Zephyr, expressiva e cheia de nuances na fala.',
  },
  {
    id: 'Kore',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Kore · Equilibrada',
    languageHint: 'PT-BR',
    description: 'Timbre claro e firme clássico.',
    samplePhrase:
      'Olá! Aqui é a Mina usando a voz Kore, com um tom claro e equilibrado.',
  },
  {
    id: 'Puck',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    label: 'Puck · Brincalhona',
    languageHint: 'PT-BR',
    description: 'Voz espontânea e cheia de ritmo.',
    samplePhrase:
      'E aí! Essa é a voz Puck, bem espontânea e divertida!',
  },

  // NVIDIA NIM (Magpie-TTS Multilingual)
  {
    id: 'nvidia:aria',
    provider: 'nvidia',
    providerLabel: 'NVIDIA NIM',
    label: 'Aria · NVIDIA Magpie (Jovem)',
    badge: 'NVIDIA',
    languageHint: 'PT-BR',
    description:
      'Voz jovem e natural gerada pelo modelo NVIDIA Magpie-TTS Multilingual.',
    samplePhrase:
      'Oii! Aqui é a Mina usando a voz Aria da NVIDIA Magpie. O que achou?',
  },
  {
    id: 'nvidia:sofia',
    provider: 'nvidia',
    providerLabel: 'NVIDIA NIM',
    label: 'Sofia · NVIDIA Magpie (Suave)',
    badge: 'NVIDIA',
    languageHint: 'PT-BR',
    description:
      'Timbre macio e expressivo da NVIDIA NIM com suporte multilíngue em português.',
    samplePhrase:
      'Olá! Estou testando a voz Sofia da NVIDIA com você agora.',
  },
  {
    id: 'nvidia:louise',
    provider: 'nvidia',
    providerLabel: 'NVIDIA NIM',
    label: 'Louise · NVIDIA Magpie (Clara)',
    badge: 'NVIDIA',
    languageHint: 'PT-BR',
    description:
      'Pronúncia nítida e acolhedora pela infraestrutura de áudio NVIDIA NIM.',
    samplePhrase:
      'Oi! Essa é a voz Louise pela NVIDIA. Ficou boa para conversarmos?',
  },

  // Groq (Canopy Labs Orpheus TTS)
  {
    id: 'groq:hannah',
    provider: 'groq',
    providerLabel: 'Groq',
    label: 'Hannah · Groq Orpheus (Jovem)',
    badge: 'Groq · EN',
    languageHint: 'EN',
    description:
      'Voz jovem feminina ultrarrápida via Groq (modelo Orpheus em inglês).',
    samplePhrase:
      "Hi! I'm Mina speaking with Hannah on Groq Orpheus. How does it sound?",
  },
  {
    id: 'groq:diana',
    provider: 'groq',
    providerLabel: 'Groq',
    label: 'Diana · Groq Orpheus (Suave)',
    badge: 'Groq · EN',
    languageHint: 'EN',
    description:
      'Timbre feminino gentil e fluido pela API gratuita da Groq.',
    samplePhrase:
      'Hello! This is Mina using Diana on Groq. Nice and smooth, right?',
  },
  {
    id: 'groq:autumn',
    provider: 'groq',
    providerLabel: 'Groq',
    label: 'Autumn · Groq Orpheus (Calorosa)',
    badge: 'Groq · EN',
    languageHint: 'EN',
    description: 'Voz feminina calorosa e expressiva no plano gratuito da Groq.',
    samplePhrase:
      "Hey there! It's Mina with Autumn on Groq. Do you like this warm tone?",
  },
  {
    id: 'groq:troy',
    provider: 'groq',
    providerLabel: 'Groq',
    label: 'Troy · Groq Orpheus (Masculina)',
    badge: 'Groq · EN',
    languageHint: 'EN',
    description: 'Opção masculina nítida e direta via Groq Orpheus.',
    samplePhrase: 'Hi there! Testing the Troy voice on Groq Orpheus.',
  },

  // Endpoint externo OpenAI-compatível opcional (FREE_LLM_TTS_URL)
  {
    id: 'free-llm:nova',
    provider: 'free-llm',
    providerLabel: 'TTS Externo',
    label: 'Nova · Endpoint TTS Externo',
    badge: 'Custom',
    languageHint: 'Multi',
    description:
      'Voz jovem via endpoint compatível com OpenAI configurado em FREE_LLM_TTS_URL.',
    samplePhrase:
      'Oii! Essa é a voz Nova pelo endpoint de áudio externo conectado.',
  },
  {
    id: 'free-llm:shimmer',
    provider: 'free-llm',
    providerLabel: 'TTS Externo',
    label: 'Shimmer · Endpoint TTS Externo',
    badge: 'Custom',
    languageHint: 'Multi',
    description:
      'Voz suave via endpoint compatível com OpenAI configurado em FREE_LLM_TTS_URL.',
    samplePhrase:
      'Olá! Estou falando com a voz Shimmer pelo seu endpoint TTS externo.',
  },
];

export const VALID_VOICE_NAME_SET = new Set<VoiceName>(
  VOICE_CATALOG.map((v) => v.id)
);

const VOICE_PITCH_HINTS: Record<VoiceName, number> = {
  'local:F1': 1.14,
  'local:F2': 1.12,
  'local:F3': 1.13,
  'local:F4': 1.16,
  'local:F5': 1.09,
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
  'nvidia:aria': 1.15,
  'nvidia:sofia': 1.11,
  'nvidia:louise': 1.13,
  'groq:hannah': 1.14,
  'groq:diana': 1.1,
  'groq:autumn': 1.09,
  'groq:troy': 0.96,
  'free-llm:nova': 1.14,
  'free-llm:shimmer': 1.1,
  'free-llm:alloy': 1.04,
};

export function getVoiceMeta(voiceId: VoiceName): VoiceOptionMeta | undefined {
  return VOICE_CATALOG.find((v) => v.id === voiceId);
}

export function inferVoiceProvider(voiceId: VoiceName): VoiceProviderId {
  return getVoiceMeta(voiceId)?.provider ?? 'gemini';
}

export function getVoicePitchHint(voiceId: VoiceName): number {
  return VOICE_PITCH_HINTS[voiceId] ?? 1.12;
}
