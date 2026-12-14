import type {
  AIProviderId,
  AppSettings,
  AppearanceSettings,
  CharacterQuality,
  NavigationSection,
  PersonalityConciseness,
  PersonalityFormality,
  PersonalityTemperament,
  PoseMode,
  SettingsCommand,
  SttMode,
  TimeLightingMode,
} from '../types/mina';
import {
  getBridgeModeLabel,
  isPhoneBridgeConfigured,
  loadPhoneBridgeConfig,
} from './deviceBridge';
import { getVoiceMeta } from './voiceCatalog';

export interface MinaFeatureEntry {
  id: string;
  version: string;
  title: string;
  status: 'active' | 'planned';
  summary: string;
}

/**
 * Catálogo cronológico real da Mina desde a primeira versão (v1.0) até a versão atual,
 * além de recursos planejados ainda não implementados.
 */
export const MINA_UPDATES_CATALOG: MinaFeatureEntry[] = [
  {
    id: 'v1-core-chat-and-hud',
    version: 'v1.0',
    title: 'Núcleo conversacional multi-provedor e HUD holográfico',
    status: 'active',
    summary:
      'Chat em streaming em tempo real com Gemini, NVIDIA NIM, Groq, OpenRouter e Free LLM com failover automático, interface transparente em PWA instalável e histórico local.',
  },
  {
    id: 'v1-classic-wardrobe-and-lipsync',
    version: 'v1.0',
    title: 'Guarda-roupa clássico inicial, 12 expressões e lip-sync',
    status: 'active',
    summary:
      'Visual inicial com vestido floral delicado, vestido longo de gala, traje futurista gamer e visor LED 64x48, remoção de fundo sólido, 12 expressões emocionais e sincronia labial por áudio.',
  },
  {
    id: 'v1-1-memory-personality-usage',
    version: 'v1.1',
    title: 'Memória persistente, Personalidade configurável e Consumo de API',
    status: 'active',
    summary:
      'Painéis de Personalidade, Memória de fatos do usuário, Expressões manuais/automáticas e monitoramento de tokens e requisições com alertas configuráveis (ex.: aviso em 75%).',
  },
  {
    id: 'v1-2-identity-universe-selfvision',
    version: 'v1.2',
    title: 'Identidade 2.0, 4 trajes oficiais, 6 ambientes e visão de tela',
    status: 'active',
    summary:
      'Identidade de programadora/designer (23 anos), trajes Trabalho/Dia a Dia/Noite/Dormir, 6 cômodos/cenários (quarto, escritório, sala, cozinha, varanda, cidade), iluminação por horário, auto-visão de tela, look diário automático e remoção da antiga cyber armadura.',
  },
  {
    id: 'v1-3-webgl-live-mesh',
    version: 'v1.3',
    title: 'Renderizador WebGL 2D com malha viva contínua',
    status: 'active',
    summary:
      'Movimento orgânico contínuo em cabelo, respiração, postura em pé e micro-gestos (sem ficar estática ou só subindo e descendo), com qualidade visual ajustável e modo de movimento reduzido.',
  },
  {
    id: 'v1-4-expressive-voice-and-wakeword',
    version: 'v1.4',
    title: 'Voz neural local/nuvem expressiva e chamada "Oi, Mina"',
    status: 'active',
    summary:
      'Alternância entre voz na nuvem (Gemini, NVIDIA, Groq) e voz neural 100% local no aparelho (Supertonic ONNX, 0 req) com entonação emocional, além de STT (navegador, Nuvem HD, Whisper offline) e wake word "Oi, Mina, você está aí?".',
  },
  {
    id: 'v1-5-touch-poses-and-led',
    version: 'v1.5',
    title: 'Interação por toque, poses padrão unificadas e visor LED elevado',
    status: 'active',
    summary:
      'Toques em cabelo, rosto, cabeça, ombros, corpo e área vazia geram animações e falas espontâneas; pose padrão frontal em todos os trajes com troca dinâmica por momento e visor LED posicionado acima do chat.',
  },
  {
    id: 'v1-6-chronological-recall-human-chat',
    version: 'v1.6',
    title: 'Memória cronológica real e conversação natural humana',
    status: 'active',
    summary:
      'Busca real de conversas por data (hoje, ontem, anteontem, dia da semana) no chat e no arquivo salvo, aliada a respostas proporcionais em 3 níveis (curto, moderado, detalhado) sem tom de relatório.',
  },
  {
    id: 'v1-7-catalog-and-voice-settings',
    version: 'v1.7',
    title: 'Histórico completo de versões e controle de configurações por voz/texto',
    status: 'active',
    summary:
      'Conhecimento de todas as versões desde a v1.0 até hoje, capacidade de consultar funções ativas/planejadas e ativar, desativar ou ajustar configurações falando ou digitando.',
  },
  {
    id: 'v1-8-fullbody-stance-and-mood-motion',
    version: 'v1.8',
    title: 'Movimentação da cintura aos pés, estados corporais ociosos e gestos por humor',
    status: 'active',
    summary:
      'Complementa a animação em pé com transferência natural de peso no quadril e joelhos, pés soltos do chão que ajustam o apoio e 7 variações corporais espontâneas enquanto ociosa (postura solta, olhar ao redor, ajuste de apoio, respiração funda/alongamento, inclinação atenta, ritmo leve no pé e descanso sereno) guiadas por expressão e personalidade.',
  },
  {
    id: 'v1-9-yesterday-activity-and-context-recall',
    version: 'v1.9',
    title: 'Memória precisa de atividades, acontecimentos e conversas de ontem',
    status: 'active',
    summary:
      'Registra cronologicamente ambientes visitados, trocas de visual/look diário, interações de toque, ajustes de configuração, atividades e lembranças datadas, além de amostrar início/meio/fim de conversas de ontem com continuidade entre perguntas de acompanhamento e separação clara entre Hoje e Ontem.',
  },
  {
    id: 'v1-10-code-monitor-and-live-web-render',
    version: 'v1.10',
    title: 'Monitor de código da Mina com renderização HTML/CSS/JS e voz sem leitura de código',
    status: 'active',
    summary:
      'Painel dedicado imitando o monitor do computador da Mina para exibir códigos escritos por ela sem lê-los em voz alta, com editor colorido (tags, classes, IDs e prévia de cores hex/RGB), gerenciador de projetos/arquivos para fechar, apagar itens anteriores e baixar em ZIP, papel de parede quando vazio e visualização ao vivo para HTML, CSS e JavaScript.',
  },
  {
    id: 'v1-11-listening-micro-expressions',
    version: 'v1.11',
    title: 'Micro-expressões de escuta atenta',
    status: 'active',
    summary:
      'Adiciona 6 micro-expressões naturais quando a Mina está ouvindo você falar ou escrever (olhar focado, inclinação curiosa, aceno compreensivo, aproximação empática, pausa reflexiva e escuta acolhedora), com reatividade ao ritmo da voz na malha 2D e no visor LED.',
  },
  {
    id: 'v1-12-local-touch-reaction-memory',
    version: 'v1.12',
    title: 'Reações locais espontâneas por toque e memória curta',
    status: 'active',
    summary:
      'Separa totalmente toques na tela, cabeça, rosto, avatar, área vazia e controles da interface do histórico de IA (0 requisições ao Gemini), com memória curta anti-repetição, progressão por toques repetidos (1º, 2º, 3º+) e balão espontâneo sincronizado com olhos, expressão e animação.',
  },
  {
    id: 'v1-13-gemini-google-search-weather-fx',
    version: 'v1.13',
    title: 'Previsão do tempo, cotações e busca do Google via Gemini',
    status: 'active',
    summary:
      'Conecta diretamente à busca do Google integrada no Gemini (sem APIs externas extras) para consultar previsão do tempo, cotação do dólar/euro/cripto, conversão de moedas e notícias em tempo real por voz, chat ou atalhos em Atividades, exibindo as fontes do Google clicáveis no balão.',
  },
  {
    id: 'v1-14-pwa-phone-control-and-media-links',
    version: 'v1.14',
    title: 'Controle de apps de mídia e ponte de automação no celular PWA',
    status: 'active',
    summary:
      'Abre e busca direto no Spotify, YouTube Music e YouTube por voz, chat ou painel Atividades, e conecta a ponte configurável (MacroDroid, Tasker, Webhook ou Atalhos do iOS) para controlar volume físico do aparelho e abrir/buscar apps como Morpheus / Morpheus YT.',
  },
  {
    id: 'planned-roleplay-mode',
    version: 'Planejado',
    title: 'Modo Roleplay isolado',
    status: 'planned',
    summary: 'Estrutura separada preparada, mas apenas o Daily Mode está ativo.',
  },
  {
    id: 'planned-activities-games-music',
    version: 'Planejado',
    title: 'Mini-jogos interativos e sessão musical compartilhada',
    status: 'planned',
    summary: 'Espaço reservado no painel de Atividades para versões futuras.',
  },
  {
    id: 'planned-live2d-3d-avatar',
    version: 'Planejado',
    title: 'Motores Live2D e 3D nativos',
    status: 'planned',
    summary:
      'Ainda não estão ativos; o renderizador ativo no momento é o WebGL 2D com malha animada.',
  },
];

const PROVIDER_LABELS: Record<AIProviderId, string> = {
  gemini: 'Google Gemini',
  nvidia: 'NVIDIA NIM',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  'free-llm': 'Free LLM API',
};

const STT_LABELS: Record<SttMode, string> = {
  browser: 'Escrita por fala do navegador (0 req)',
  cloud: 'Nuvem HD (Gemini / Groq)',
  'local-whisper': 'Whisper Base offline (0 req)',
};

const QUALITY_LABELS: Record<CharacterQuality, string> = {
  auto: 'Automática',
  high: 'Alta',
  eco: 'Econômica',
};

const LIGHTING_LABELS: Record<TimeLightingMode, string> = {
  auto: 'Automática (horário)',
  morning: 'Manhã',
  afternoon: 'Tarde',
  night: 'Noite',
  'late-night': 'Madrugada',
};

const POSE_LABELS: Record<PoseMode, string> = {
  auto: 'Automático (padrão + momento)',
  standard: 'Sempre pose padrão',
  moment: 'Sempre pose dinâmica',
};

const TEMPERAMENT_LABELS: Record<PersonalityTemperament, string> = {
  warm: 'Acolhedora',
  playful: 'Brincalhona',
  calm: 'Serena',
  direct: 'Objetiva',
};

const FORMALITY_LABELS: Record<PersonalityFormality, string> = {
  casual: 'Informal',
  balanced: 'Equilibrada',
  formal: 'Mais formal',
};

const CONCISENESS_LABELS: Record<PersonalityConciseness, string> = {
  short: 'Simples / Curtas',
  natural: 'Proporcionais',
  detailed: 'Detalhadas',
};

export function shouldAttachCapabilitiesContext(message: string): boolean {
  const lower = message.toLowerCase();
  return /atualiza|novidade|novo|nova|mudou|mudança|vers[aã]o|vers[oõ]es|v1|primeira|come[cç]o|in[ií]cio|evolu[cç][aã]o|funcionalidade|recurso|fun[cç][aã]o|fun[cç][oõ]es|o que (voc[eê]|vc) (faz|pode|consegue|tem|era)|configura|ajuste|op[cç][aã]o|ativa|ativar|desativa|desativar|liga|ligar|desliga|desligar|habilita|desabilita|alterna|muda|mudar|troca|trocar|abre|abrir|abra|toca|tocar|toque|procura|buscar|pesquisa|spotify|youtube|yt music|morpheus|m[uú]sica|v[ií]deo|celular|telefone|aparelho|aplicativo|\bapp\b|pwa|macrodroid|tasker|atalho|shortcut|webhook|mostra|mostrar|monitor|c[oó]digo|renderiza|voz local|voz na nuvem|volume|streaming|failover|mem[oó]ria|hist[oó]rico|persist[eê]ncia|vis[aã]o de tela|look di[aá]rio|movimento reduzido|qualidade|part[ií]cula|ilumina[cç][aã]o|pose|whisper|transcri[cç]|chamada por voz|oi mina|envio autom[aá]tico|roleplay|live2d|3d|temperamento|formalidade|prolix|curt|detalhad|simples|busca do google|google|tempo real|previs[aã]o|cota[cç][aã]o|moeda|d[oó]lar/.test(
    lower
  );
}

export function buildCapabilitiesAndSettingsContext(params: {
  settings: AppSettings;
  appearance: AppearanceSettings;
  includeUpdates?: boolean;
}): string {
  const { settings, appearance } = params;
  const voiceMeta = getVoiceMeta(settings.voiceName);
  const isLocalVoice =
    settings.voiceProvider === 'local' ||
    settings.voiceName.startsWith('local:');
  const bridgeConfig = loadPhoneBridgeConfig();
  const bridgeConfigured = isPhoneBridgeConfigured(bridgeConfig);

  const activeFeatures = MINA_UPDATES_CATALOG.filter((f) => f.status === 'active')
    .map((f) => `[${f.version}] ${f.title}: ${f.summary}`)
    .join('\n  * ');

  const plannedFeatures = MINA_UPDATES_CATALOG.filter(
    (f) => f.status === 'planned'
  )
    .map((f) => `[${f.version}] ${f.title}: ${f.summary}`)
    .join('\n  * ');

  const lightingMode = appearance.lightingMode ?? 'auto';
  const poseMode = appearance.poseMode ?? 'auto';

  const settingsLines = [
    `Provedor de IA ativo: ${PROVIDER_LABELS[settings.activeProvider]} (modelo: ${settings.modelId}) | Failover automático: ${settings.autoFallbackEnabled ? 'ATIVADO' : 'DESATIVADO'}`,
    `Streaming progressivo de respostas: ${settings.streamingEnabled ? 'ATIVADO' : 'DESATIVADO'}`,
    `Voz da Mina (áudio): ${settings.voiceReplyEnabled ? 'ATIVADA' : 'DESATIVADA'} | Modo: ${isLocalVoice ? 'Processamento local (0 req)' : `Nuvem (${settings.voiceProvider})`} | Voz atual: ${voiceMeta?.label ?? settings.voiceName} | Volume: ${Math.round(settings.voiceVolume * 100)}%`,
    `Reserva de voz local se nuvem falhar: ${settings.localVoiceFallbackEnabled ? 'ATIVADA' : 'DESATIVADA'} | Bloquear narrador robótico do navegador: ${settings.avoidBrowserNarrator ? 'ATIVADO' : 'DESATIVADO'}`,
    `Ouvido (entrada por voz / STT): ${STT_LABELS[settings.sttMode]} | Envio automático após falar: ${settings.autoSendVoice ? 'ATIVADO' : 'DESATIVADO'} | Chamada "Oi, Mina, você está aí?": ${settings.wakeWordEnabled ? 'ATIVADA' : 'DESATIVADA'}`,
    `Memória contextual entre conversas: ${settings.memoryEnabled ? 'ATIVADA' : 'DESATIVADA'} | Salvar histórico neste navegador: ${settings.persistenceEnabled ? 'ATIVADO' : 'DESATIVADO'}`,
    `Visão de tela (auto-percepção): ${settings.selfVisionEnabled ? 'ATIVADA' : 'DESATIVADA'} | Troca diária automática de visual: ${settings.dailyAutoLook ? 'ATIVADA' : 'DESATIVADA'}`,
    `Busca do Google no Gemini (clima, cotações e web): ${settings.webSearchEnabled ? 'ATIVADA' : 'DESATIVADA'}`,
    `Controle do celular e ponte PWA: Modo ${getBridgeModeLabel(bridgeConfig.mode)} | Ponte de automação (volume físico / Morpheus): ${bridgeConfigured ? 'CONFIGURADA E ATIVA' : 'AINDA NÃO CONFIGURADA'}${bridgeConfig.morpheusUriOrPackage ? ` | Pacote/URI Morpheus: ${bridgeConfig.morpheusUriOrPackage}` : ''}`,
    `Qualidade visual: ${QUALITY_LABELS[settings.characterQuality]} | Movimento reduzido: ${settings.reducedMotion ? 'ATIVADO' : 'DESATIVADO'} | Partículas/movimento ambiente: ${appearance.ambientMotion ? 'ATIVADO' : 'DESATIVADO'} | Caminhada/passeio pelo quarto: ${appearance.walkAnimationEnabled !== false ? 'ATIVADO' : 'DESATIVADO'}`,
    `Iluminação: ${LIGHTING_LABELS[lightingMode]} | Modo de pose: ${POSE_LABELS[poseMode]} | Enquadramento: ${appearance.framing === 'portrait' ? 'Foco no rosto' : 'Corpo inteiro'}`,
    `Estilo de fala: Temperamento ${TEMPERAMENT_LABELS[settings.personality.temperament]}, Proximidade ${FORMALITY_LABELS[settings.personality.formality]}, Extensão ${CONCISENESS_LABELS[settings.personality.conciseness]}`,
  ];

  const blocks = [
    `Estado REAL atual das suas configurações:\n  - ${settingsLines.join('\n  - ')}`,
  ];

  if (params.includeUpdates !== false) {
    blocks.push(
      `Linha do tempo real de versões e recursos implementados desde a v1.0 até a v1.14:\n  * ${activeFeatures}`,
      `Recursos ainda NÃO disponíveis (em planejamento):\n  * ${plannedFeatures}`
    );
  }

  return blocks.join('\n\n');
}

export function formatSettingsChangeSummary(cmd: SettingsCommand): string[] {
  const changes: string[] = [];
  if (typeof cmd.voiceReplyEnabled === 'boolean') {
    changes.push(
      cmd.voiceReplyEnabled ? 'Voz da Mina ativada' : 'Voz da Mina desativada'
    );
  }
  if (cmd.voiceMode === 'local') {
    changes.push('Voz local ativada (0 req)');
  } else if (cmd.voiceMode === 'cloud') {
    changes.push('Voz na nuvem ativada');
  }
  if (cmd.voiceName) {
    const meta = getVoiceMeta(cmd.voiceName);
    changes.push(`Voz alterada para ${meta?.label ?? cmd.voiceName}`);
  }
  if (typeof cmd.voiceVolume === 'number') {
    changes.push(`Volume da voz em ${Math.round(cmd.voiceVolume * 100)}%`);
  }
  if (typeof cmd.localVoiceFallbackEnabled === 'boolean') {
    changes.push(
      cmd.localVoiceFallbackEnabled
        ? 'Reserva de voz local ativada'
        : 'Reserva de voz local desativada'
    );
  }
  if (typeof cmd.avoidBrowserNarrator === 'boolean') {
    changes.push(
      cmd.avoidBrowserNarrator
        ? 'Bloqueio do narrador robótico ativado'
        : 'Narrador padrão permitido em último caso'
    );
  }
  if (cmd.sttMode) {
    changes.push(`Transcrição alterada para ${STT_LABELS[cmd.sttMode]}`);
  }
  if (typeof cmd.autoSendVoice === 'boolean') {
    changes.push(
      cmd.autoSendVoice
        ? 'Envio automático de voz ativado'
        : 'Envio automático de voz desativado'
    );
  }
  if (typeof cmd.wakeWordEnabled === 'boolean') {
    changes.push(
      cmd.wakeWordEnabled
        ? 'Chamada "Oi, Mina" ativada'
        : 'Chamada "Oi, Mina" desativada'
    );
  }
  if (typeof cmd.memoryEnabled === 'boolean') {
    changes.push(
      cmd.memoryEnabled
        ? 'Memória contextual ativada'
        : 'Memória contextual desativada'
    );
  }
  if (typeof cmd.persistenceEnabled === 'boolean') {
    changes.push(
      cmd.persistenceEnabled
        ? 'Salvamento de histórico ativado'
        : 'Salvamento de histórico desativado'
    );
  }
  if (typeof cmd.selfVisionEnabled === 'boolean') {
    changes.push(
      cmd.selfVisionEnabled
        ? 'Visão de tela ativada'
        : 'Visão de tela desativada'
    );
  }
  if (typeof cmd.dailyAutoLook === 'boolean') {
    changes.push(
      cmd.dailyAutoLook
        ? 'Look diário automático ativado'
        : 'Look diário automático desativado'
    );
  }
  if (typeof cmd.webSearchEnabled === 'boolean') {
    changes.push(
      cmd.webSearchEnabled
        ? 'Busca do Google no Gemini ativada'
        : 'Busca do Google no Gemini desativada'
    );
  }
  if (typeof cmd.streamingEnabled === 'boolean') {
    changes.push(
      cmd.streamingEnabled
        ? 'Streaming de respostas ativado'
        : 'Streaming de respostas desativado'
    );
  }
  if (typeof cmd.autoFallbackEnabled === 'boolean') {
    changes.push(
      cmd.autoFallbackEnabled
        ? 'Failover automático ativado'
        : 'Failover automático desativado'
    );
  }
  if (cmd.activeProvider) {
    changes.push(
      `Provedor alterado para ${PROVIDER_LABELS[cmd.activeProvider]}`
    );
  }
  if (cmd.characterQuality) {
    changes.push(`Qualidade visual: ${QUALITY_LABELS[cmd.characterQuality]}`);
  }
  if (typeof cmd.reducedMotion === 'boolean') {
    changes.push(
      cmd.reducedMotion
        ? 'Movimento reduzido ativado'
        : 'Movimento reduzido desativado'
    );
  }
  if (typeof cmd.ambientMotion === 'boolean') {
    changes.push(
      cmd.ambientMotion
        ? 'Movimento ambiente ativado'
        : 'Movimento ambiente desativado'
    );
  }
  if (typeof cmd.walkAnimationEnabled === 'boolean') {
    changes.push(
      cmd.walkAnimationEnabled
        ? 'Caminhada/passeio pelo quarto ativado'
        : 'Caminhada/passeio pelo quarto desativado'
    );
  }
  if (cmd.lightingMode) {
    changes.push(`Iluminação: ${LIGHTING_LABELS[cmd.lightingMode]}`);
  }
  if (cmd.poseMode) {
    changes.push(`Pose: ${POSE_LABELS[cmd.poseMode]}`);
  }
  if (cmd.temperament) {
    changes.push(`Temperamento: ${TEMPERAMENT_LABELS[cmd.temperament]}`);
  }
  if (cmd.formality) {
    changes.push(`Proximidade: ${FORMALITY_LABELS[cmd.formality]}`);
  }
  if (cmd.conciseness) {
    changes.push(`Extensão das falas: ${CONCISENESS_LABELS[cmd.conciseness]}`);
  }
  if (cmd.openSection) {
    const sectionNames: Record<NavigationSection, string> = {
      home: 'Tela inicial',
      chat: 'Conversa',
      code: 'Monitor de código',
      appearance: 'Guarda-roupa e aparências',
      expressions: 'Expressões',
      personality: 'Personalidade',
      memory: 'Memória',
      activities: 'Atividades',
      history: 'Histórico',
      usage: 'Consumo de API',
      settings: 'Configurações',
    };
    changes.push(`Tela aberta: ${sectionNames[cmd.openSection]}`);
  }
  return changes;
}

/**
 * Garante execução confiável de comandos imperativos claros de configuração
 * caso o provedor LLM (principalmente modelos de contingência) omita a tag [[settings:...]].
 */
export function detectClientSideSettingsFallback(
  userMessage: string
): SettingsCommand | undefined {
  const norm = userMessage
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  // Não dispara para perguntas puramente informativas sem verbo de ação
  const hasActionVerb =
    /\b(ativa|ativar|ligue|liga|ligar|habilita|habilitar|desativa|desativar|desliga|desligar|desabilita|desabilitar|muda|mudar|altera|alterar|troca|trocar|coloca|colocar|deixa|deixar|usa|usar|para de|abre|abrir|mostra|mostrar|fecha|fechar|aumenta|aumentar|abaixa|abaixar|diminui|diminuir|ajusta|ajustar|poe|por|volta)\b/.test(
      norm
    );
  if (!hasActionVerb) return undefined;

  const isQuestionOnly =
    /\b(esta ativ|esta ligad|como funciona|o que foi|o que mudou|quais|voce tem)\b/.test(
      norm
    ) && !/\b(ativa|liga|desativa|desliga|muda|troca|abre|coloca|usa)\b/.test(norm);
  if (isQuestionOnly) return undefined;

  const cmd: SettingsCommand = {};
  const wantsEnable =
    /\b(ativa|ativar|liga|ligar|habilita|habilitar|coloca|usar|usa)\b/.test(norm) &&
    !/\b(desativa|desativar|desliga|desligar|desabilita|desabilitar|para de|nao)\b/.test(
      norm
    );
  const wantsDisable =
    /\b(desativa|desativar|desliga|desligar|desabilita|desabilitar|para de|tira|tirar)\b/.test(
      norm
    );

  if (/\bvoz local\b|\bprocessamento local\b|\btts local\b/.test(norm)) {
    if (wantsDisable) cmd.voiceMode = 'cloud';
    else cmd.voiceMode = 'local';
  } else if (/\bvoz na nuvem\b|\bvoz da nuvem\b|\bvoz online\b/.test(norm)) {
    cmd.voiceMode = 'cloud';
  } else if (
    /\b(sua voz|a voz|voz da mina|falar em voz|responder em voz|audio da voz|leitura em voz)\b/.test(
      norm
    )
  ) {
    if (wantsDisable) cmd.voiceReplyEnabled = false;
    else if (wantsEnable) cmd.voiceReplyEnabled = true;
  }

  if (/\b(oi mina|chamada por voz|wake word|palavra de ativacao)\b/.test(norm)) {
    if (wantsDisable) cmd.wakeWordEnabled = false;
    else if (wantsEnable) cmd.wakeWordEnabled = true;
  }

  if (/\b(envio automatico|enviar automaticamente|mandar sozinho)\b/.test(norm)) {
    if (wantsDisable) cmd.autoSendVoice = false;
    else if (wantsEnable) cmd.autoSendVoice = true;
  }

  if (/\b(visao de tela|auto percepcao|se enxergar)\b/.test(norm)) {
    if (wantsDisable) cmd.selfVisionEnabled = false;
    else if (wantsEnable) cmd.selfVisionEnabled = true;
  }

  if (/\b(look diario|visual diario|troca diaria)\b/.test(norm)) {
    if (wantsDisable) cmd.dailyAutoLook = false;
    else if (wantsEnable) cmd.dailyAutoLook = true;
  }

  if (/\b(busca do google|pesquisa no google|busca na web|google search|busca em tempo real)\b/.test(norm)) {
    if (wantsDisable) cmd.webSearchEnabled = false;
    else if (wantsEnable) cmd.webSearchEnabled = true;
  }

  if (/\b(memoria contextual|sua memoria|lembrar conversas)\b/.test(norm)) {
    if (wantsDisable) cmd.memoryEnabled = false;
    else if (wantsEnable) cmd.memoryEnabled = true;
  }

  if (/\b(historico|salvar conversa|salvar mensagens|persistencia)\b/.test(norm)) {
    if (wantsDisable) cmd.persistenceEnabled = false;
    else if (wantsEnable) cmd.persistenceEnabled = true;
  }

  if (/\b(streaming|transmissao progressiva|palavra por palavra)\b/.test(norm)) {
    if (wantsDisable) cmd.streamingEnabled = false;
    else if (wantsEnable) cmd.streamingEnabled = true;
  }

  if (/\b(failover|alternancia automatica|troca automatica de provedor)\b/.test(norm)) {
    if (wantsDisable) cmd.autoFallbackEnabled = false;
    else if (wantsEnable) cmd.autoFallbackEnabled = true;
  }

  if (/\b(movimento reduzido|reduzir animacoes|menos movimento)\b/.test(norm)) {
    if (wantsDisable) cmd.reducedMotion = false;
    else if (wantsEnable) cmd.reducedMotion = true;
  }

  if (/\b(particulas|movimento ambiente|animacao ambiente)\b/.test(norm)) {
    if (wantsDisable) cmd.ambientMotion = false;
    else if (wantsEnable) cmd.ambientMotion = true;
  }

  if (/\b(caminhar|passear|dar uma volta|andar pelo quarto|caminhada|passeio pela tela|modelo que caminhe)\b/.test(norm)) {
    if (wantsDisable || /\b(fica parada|nao ande|para de andar|quietinha)\b/.test(norm)) {
      cmd.walkAnimationEnabled = false;
    } else if (wantsEnable || /\b(caminha|passeia|da uma volta|anda um pouco|comeca a andar|pode andar)\b/.test(norm)) {
      cmd.walkAnimationEnabled = true;
    }
  }

  if (/\bwhisper\b/.test(norm)) {
    cmd.sttMode = 'local-whisper';
  } else if (/\b(transcricao na nuvem|ouvido na nuvem|stt na nuvem)\b/.test(norm)) {
    cmd.sttMode = 'cloud';
  } else if (/\b(escrita por fala|gboard|transcricao do navegador)\b/.test(norm)) {
    cmd.sttMode = 'browser';
  }

  const isPhoneVolumeRequest =
    /\b(celular|telefone|aparelho|sistema|dispositivo|midia)\b/.test(norm);
  const volMatch = !isPhoneVolumeRequest
    ? norm.match(/\bvolume(?:\s+da\s+voz)?(?:\s+em|\s+para|\s+a)?\s*(\d{1,3})\s*%?/)
    : null;
  if (volMatch?.[1]) {
    const pct = Math.max(0, Math.min(100, Number(volMatch[1])));
    cmd.voiceVolume = Number((pct / 100).toFixed(2));
  }

  if (/\b(abre|abrir|mostra|mostrar|vai para|ir para)\b/.test(norm)) {
    if (/\b(monitor|painel de codigo)\b/.test(norm)) cmd.openSection = 'code';
    else if (/\bconfigurac/.test(norm)) cmd.openSection = 'settings';
    else if (/\bhistorico\b/.test(norm)) cmd.openSection = 'history';
    else if (/\b(consumo|tokens|gasto)\b/.test(norm)) cmd.openSection = 'usage';
    else if (/\b(guarda-roupa|apar[eê]ncia|roupas)\b/.test(norm)) cmd.openSection = 'appearance';
    else if (/\bpersonalidade\b/.test(norm)) cmd.openSection = 'personality';
    else if (/\bmemoria\b/.test(norm)) cmd.openSection = 'memory';
    else if (/\batividades\b/.test(norm)) cmd.openSection = 'activities';
    else if (/\bexpressoes\b/.test(norm)) cmd.openSection = 'expressions';
  }

  if (
    /\b(modo simples|modo curto|respostas? simples|respostas? curtas?|sempre simples|sempre curt[oa])\b/.test(
      norm
    )
  ) {
    cmd.conciseness = 'short';
  } else if (
    /\b(modo detalhado|respostas? detalhadas?|sempre detalhad[oa])\b/.test(
      norm
    )
  ) {
    cmd.conciseness = 'detailed';
  } else if (
    /\b(modo proporcional|modo natural|respostas? proporcionais?|respostas? normais?)\b/.test(
      norm
    )
  ) {
    cmd.conciseness = 'natural';
  }

  return Object.keys(cmd).length > 0 ? cmd : undefined;
}
